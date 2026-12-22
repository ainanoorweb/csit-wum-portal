// Backup and restore round trip on the local test database: back up, damage the data, restore,
// and check every table is exactly as before.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import pg from 'pg';
import { backupTables } from '../scripts/backup.ts';
import { restoreTables } from '../scripts/restore.ts';
import { resetLocal } from '../scripts/reset-local.ts';

const URL = (process.env.TEST_DATABASE_URL ?? 'postgres://postgres@localhost:54329/portal_test').replace(/\/[^/]+$/, '/portal_backup_test');
const folder = mkdtempSync(join(tmpdir(), 'portal-backup-'));
let c: pg.Client;
let ok = true;

async function fingerprint() {
  const { rows } = await c.query<{ name: string }>(`select relname as name from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'public' and relkind = 'r' order by 1`);
  const out: Record<string, string> = {};
  for (const { name } of rows) {
    const r = await c.query(`select count(*)::int || ':' || coalesce(md5(string_agg(t::text, ',' order by t::text)), '') as f from public.${pg.escapeIdentifier(name)} t`);
    out[name] = r.rows[0].f;
  }
  return out;
}

beforeAll(async () => {
  try { await resetLocal(URL); } catch (e) { ok = false; console.warn("backup test skipped:", (e as Error).message); return; }
  c = new pg.Client({ connectionString: URL });
  await c.connect();
}, 120000);
afterAll(async () => { await c?.end(); rmSync(folder, { recursive: true, force: true }); });

describe('backup and restore', () => {
  it('puts every table back exactly, and new rows get fresh ids', async () => {
    if (!ok) return;
    const before = await fingerprint();
    const counts = await backupTables(URL, folder);
    expect(counts.attendance).toBe(3600);
    expect(counts.marks).toBe(750);
    expect(counts.students).toBe(30);

    // damage: delete and change data
    await c.query(`set app.bulk_import = 'on'`);
    await c.query(`delete from public.attendance where reg_no = 'BSCS-F24-001'`);
    await c.query(`update public.students set name = 'Changed' where reg_no = 'BSCS-F24-002'`);
    expect((await fingerprint()).attendance).not.toBe(before.attendance);

    await restoreTables(URL, folder);
    expect(await fingerprint()).toEqual(before);

    // the rules are switched back on after the restore
    const { rows } = await c.query(`select count(*)::int n from pg_trigger t join pg_class c on c.oid = t.tgrelid join pg_namespace n on n.oid = c.relnamespace
                                     where n.nspname = 'public' and not t.tgisinternal and t.tgenabled = 'D'`);
    expect(rows[0].n).toBe(0);

    // numbering goes on after the highest restored id
    const max = (await c.query(`select coalesce(max(id), 0)::int m from public.materials`)).rows[0].m;
    const added = await c.query(`insert into public.materials (section_id, week, title, type, link) select section_id, week, 'Backup test', type, link from public.materials limit 1 returning id`);
    expect(Number(added.rows[0].id)).toBeGreaterThan(max);
    await c.query(`delete from public.materials where id = $1`, [added.rows[0].id]);
  }, 120000);

  it('a backup that does not fit leaves the database unchanged', async () => {
    if (!ok) return;
    const before = await fingerprint();
    const { writeFileSync } = await import('node:fs');
    writeFileSync(join(folder, 'tables', 'marks.json'), JSON.stringify([{ assessment_id: 'NO-SUCH', reg_no: 'NOBODY', obtained: 1 }]));
    await expect(restoreTables(URL, folder)).rejects.toThrow();
    expect(await fingerprint()).toEqual(before);
  }, 120000);
});
