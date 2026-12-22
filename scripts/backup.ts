// Backup: saves every table of the portal (schema "public") as JSON, and, if the secret key is set,
// every uploaded file. Writes to backups/<date-time>/ (git-ignored: it holds real data once in use).
//
//   npm run backup                  (needs DATABASE_URL in .env.local; files need SUPABASE_SERVICE_ROLE_KEY too)
//
// Restore with `npm run restore -- backups/<folder>` (see scripts/restore.ts).
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import pg from 'pg';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';

export async function backupTables(url: string, folder: string) {
  const c = new pg.Client({ connectionString: url });
  await c.connect();
  try {
    await c.query('begin isolation level repeatable read read only'); // one consistent moment for all tables
    const { rows: tables } = await c.query<{ name: string }>(
      `select c.relname as name from pg_class c join pg_namespace n on n.oid = c.relnamespace
        where n.nspname = 'public' and c.relkind = 'r' order by 1`);
    const counts: Record<string, number> = {};
    mkdirSync(join(folder, 'tables'), { recursive: true });
    for (const { name } of tables) {
      const { rows } = await c.query(`select coalesce(json_agg(t), '[]'::json) as data from public.${pg.escapeIdentifier(name)} t`);
      writeFileSync(join(folder, 'tables', `${name}.json`), JSON.stringify(rows[0].data));
      counts[name] = rows[0].data.length;
    }
    await c.query('commit');
    return counts;
  } finally {
    await c.end();
  }
}

// Walks the private bucket and downloads every file, keeping its path.
export async function backupFiles(sb: SupabaseClient, bucket: string, folder: string) {
  let n = 0;
  async function walk(prefix: string) {
    for (let offset = 0; ; offset += 1000) {
      const { data, error } = await sb.storage.from(bucket).list(prefix, { limit: 1000, offset });
      if (error) throw new Error(`Listing ${prefix || '/'}: ${error.message}`);
      for (const item of data) {
        const path = prefix ? `${prefix}/${item.name}` : item.name;
        if (item.id === null) { await walk(path); continue; } // a folder
        const file = await sb.storage.from(bucket).download(path);
        if (file.error) throw new Error(`Downloading ${path}: ${file.error.message}`);
        const target = join(folder, 'files', path);
        mkdirSync(dirname(target), { recursive: true });
        writeFileSync(target, Buffer.from(await file.data.arrayBuffer()));
        n++;
      }
      if (data.length < 1000) break;
    }
  }
  await walk('');
  return n;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const { config } = await import('dotenv');
  config({ path: '.env.local', quiet: true });
  const url = process.env.DATABASE_URL;
  if (!url) {
    console.error('Set DATABASE_URL in .env.local first (Supabase dashboard -> Connect -> connection string, with your database password).');
    process.exit(1);
  }
  const stamp = new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-');
  const folder = join('backups', stamp);
  const counts = await backupTables(url, folder);
  let files: number | string = 'skipped (SUPABASE_SERVICE_ROLE_KEY not set)';
  if (process.env.SUPABASE_SERVICE_ROLE_KEY && process.env.NEXT_PUBLIC_SUPABASE_URL) {
    const sb = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
    files = await backupFiles(sb, 'portal-files', folder);
  }
  writeFileSync(join(folder, 'about.json'), JSON.stringify({ made: new Date().toISOString(), counts, files }, null, 2));
  console.log(`Backup saved in ${folder}: ${Object.keys(counts).length} tables, files: ${files}`);
}
