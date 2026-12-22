// Restore: puts every table back exactly as it was in a backup made by scripts/backup.ts.
// All or nothing: one transaction; if anything fails, the database is left as it was.
//
//   npm run restore -- backups/<folder>            (asks you to type RESTORE first)
//
// Use it on the same Supabase project (for example after a wrong import or a mistaken delete).
// Login accounts live in Supabase Auth, not in these tables, so they are not touched.
// Uploaded files are not put back by this script: upload backups/<folder>/files/ in the dashboard
// (Storage -> portal-files) only if files were lost.
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { createInterface } from 'node:readline/promises';
import pg from 'pg';

type Fk = { child: string; parent: string; cols: string[]; parentCols: string[] };

export async function restoreTables(url: string, folder: string) {
  const dir = join(folder, 'tables');
  if (!existsSync(dir)) throw new Error(`${dir} not found`);
  const saved = new Map(readdirSync(dir).filter((f) => f.endsWith('.json')).map((f) => [f.slice(0, -5), JSON.parse(readFileSync(join(dir, f), 'utf8')) as Record<string, unknown>[]]));

  const c = new pg.Client({ connectionString: url });
  await c.connect();
  try {
    await c.query('begin');
    const { rows: tables } = await c.query<{ name: string }>(
      `select c.relname as name from pg_class c join pg_namespace n on n.oid = c.relnamespace
        where n.nspname = 'public' and c.relkind = 'r' order by 1`);
    const names = tables.map((t) => t.name);
    const missing = [...saved.keys()].filter((t) => !names.includes(t));
    if (missing.length) throw new Error(`The backup has tables this database doesn't: ${missing.join(', ')}`);

    const { rows: fks } = await c.query<Fk>(
      `select cl.relname as child, pl.relname as parent,
              array(select attname from unnest(k.conkey) with ordinality u(n, i) join pg_attribute a on a.attrelid = k.conrelid and a.attnum = u.n order by i)::text[] as cols,
              array(select attname from unnest(k.confkey) with ordinality u(n, i) join pg_attribute a on a.attrelid = k.confrelid and a.attnum = u.n order by i)::text[] as "parentCols"
         from pg_constraint k join pg_class cl on cl.oid = k.conrelid join pg_class pl on pl.oid = k.confrelid
         join pg_namespace n on n.oid = cl.relnamespace
        where k.contype = 'f' and n.nspname = 'public' and pl.relnamespace = n.oid`);

    // parents before children
    const order: string[] = [];
    const visit = (t: string, seen = new Set<string>()) => {
      if (order.includes(t) || seen.has(t)) return;
      seen.add(t);
      for (const f of fks) if (f.child === t && f.parent !== t) visit(f.parent, seen);
      order.push(t);
    };
    names.forEach((t) => visit(t));

    for (const t of names) await c.query(`alter table public.${pg.escapeIdentifier(t)} disable trigger user`);
    await c.query(`truncate ${names.map((t) => `public.${pg.escapeIdentifier(t)}`).join(', ')} restart identity`);

    const counts: Record<string, number> = {};
    for (const t of order) {
      let rows = saved.get(t) ?? [];
      // a table that points to itself (a course's prerequisite): put referenced rows first
      const self = fks.find((f) => f.child === t && f.parent === t && f.cols.length === 1);
      if (self) rows = sortSelf(rows, self.cols[0], self.parentCols[0]);
      const { rows: cols } = await c.query<{ name: string; identity: string }>(
        `select attname as name, attidentity as identity from pg_attribute
          where attrelid = $1::regclass and attnum > 0 and not attisdropped and attgenerated = '' order by attnum`, [`public.${t}`]);
      const list = cols.map((x) => pg.escapeIdentifier(x.name)).join(', ');
      const always = cols.some((x) => x.identity === 'a') ? 'overriding system value' : '';
      for (let i = 0; i < rows.length; i += 2000) {
        await c.query(`insert into public.${pg.escapeIdentifier(t)} (${list}) ${always}
                       select ${list} from json_populate_recordset(null::public.${pg.escapeIdentifier(t)}, $1::json)`, [JSON.stringify(rows.slice(i, i + 2000))]);
      }
      for (const x of cols.filter((x) => x.identity)) {
        await c.query(`select setval(pg_get_serial_sequence($1, $2), coalesce((select max(${pg.escapeIdentifier(x.name)}) from public.${pg.escapeIdentifier(t)}), 0) + 1, false)`, [`public.${t}`, x.name]);
      }
      counts[t] = rows.length;
    }
    for (const t of names) await c.query(`alter table public.${pg.escapeIdentifier(t)} enable trigger user`);
    await c.query('commit');
    return counts;
  } catch (e) {
    await c.query('rollback').catch(() => {});
    throw e;
  } finally {
    await c.end();
  }
}

function sortSelf(rows: Record<string, unknown>[], col: string, parentCol: string) {
  const out: Record<string, unknown>[] = [];
  const placed = new Set<unknown>();
  let left = rows;
  while (left.length) {
    const ready = left.filter((r) => r[col] == null || placed.has(r[col]) || !rows.some((p) => p[parentCol] === r[col]));
    if (!ready.length) { out.push(...left); break; } // a loop: let the database report it
    ready.forEach((r) => { out.push(r); placed.add(r[parentCol]); });
    left = left.filter((r) => !ready.includes(r));
  }
  return out;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const { config } = await import('dotenv');
  config({ path: '.env.local', quiet: true });
  const folder = process.argv[2];
  const url = process.env.DATABASE_URL;
  if (!folder || !url) {
    console.error('Usage: npm run restore -- backups/<folder>   (needs DATABASE_URL in .env.local)');
    process.exit(1);
  }
  const about = existsSync(join(folder, 'about.json')) ? JSON.parse(readFileSync(join(folder, 'about.json'), 'utf8')) : {};
  console.log(`This replaces ALL portal data with the backup made ${about.made ?? '(unknown time)'}. Anything entered since then is lost.`);
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  const answer = await rl.question('Type RESTORE to go on: ');
  rl.close();
  if (answer.trim() !== 'RESTORE') { console.log('Stopped. Nothing changed.'); process.exit(0); }
  const counts = await restoreTables(url, folder);
  console.log(`Restored ${Object.keys(counts).length} tables.`);
}
