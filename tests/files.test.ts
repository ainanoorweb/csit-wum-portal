// Phase 6: private file storage rules, checked in the database like a real request.
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { readFileSync } from 'node:fs';
import type pg from 'pg';
import { setupDb, as, IDS } from './helpers.ts';
import { readWorkbook, toImportPayload } from '../lib/import/workbook.ts';
import { fileProblem, looksLike, cleanName, extOf } from '../lib/files/rules.ts';

let c: pg.Client;
beforeAll(async () => { c = await setupDb(); }, 120000);
afterAll(async () => { await c?.end(); });

// Ayesha (BSCS-F24-001) is in CS311-CS5A (T-01) and CS312-CS5A (T-02). AS-006 is open until 28 Dec.
const OWN = 'sub/CS311-CS5A/AS-006/BSCS-F24-001/a.pdf';
const addObj = (q: Parameters<Parameters<typeof as>[2]>[0], name: string) =>
  q(`insert into storage.objects (bucket_id, name) values ('portal-files', $1) returning name`, [name]);
const fails = async (p: Promise<unknown>) => { try { await p; return false; } catch { return true; } };

describe('storage bucket', () => {
  it('is private, 10 MB, only the allowed types', async () => {
    const { rows: [b] } = await c.query(`select public, file_size_limit, allowed_mime_types from storage.buckets where id = 'portal-files'`);
    expect(b.public).toBe(false);
    expect(Number(b.file_size_limit)).toBe(10 * 1024 * 1024);
    expect(b.allowed_mime_types).toHaveLength(7);
  });
});

describe('assignment uploads', () => {
  it('a student can upload to her own folder for an open assignment', async () => {
    await as(c, IDS.student, async (q) => { expect(await addObj(q, OWN)).toHaveLength(1); });
  });
  it("is refused in another student's folder, for a closed assignment, or for a class she isn't in", async () => {
    for (const name of [
      'sub/CS311-CS5A/AS-006/BSCS-F24-002/a.pdf', // someone else
      'sub/CS311-CS5A/AS-005/BSCS-F24-001/a.pdf', // already graded
      'sub/CS311-IT5A/AS-046/BSCS-F24-001/a.pdf', // not her class
      'sub/CS311-CS5A/AS-046/BSCS-F24-001/a.pdf', // assessment of another class
      'sub/CS311-CS5A/AS-006/BSCS-F24-001/x/a.pdf', // extra folder
    ]) {
      expect(await as(c, IDS.student, (q) => fails(addObj(q, name))), name).toBe(true);
    }
  });
  it('is refused after the deadline', async () => {
    await c.query(`update settings set value = '2026-12-29' where key = 'demo_today'`);
    try { expect(await as(c, IDS.student, (q) => fails(addObj(q, OWN)))).toBe(true); }
    finally { await c.query(`update settings set value = '2026-12-22' where key = 'demo_today'`); }
  });
  it('teachers and signed-out visitors cannot upload a student file', async () => {
    expect(await as(c, IDS.teacher1, (q) => fails(addObj(q, OWN)))).toBe(true);
    expect(await as(c, null, (q) => fails(addObj(q, OWN)))).toBe(true);
  });
  it('the submission row must point at her own folder', async () => {
    await as(c, IDS.student, async (q) => {
      const ok = await q(`insert into submissions (assessment_id, reg_no, file_path, file_name, file_size) values ('AS-006', 'BSCS-F24-001', $1, 'a.pdf', 100) returning id`, [OWN]);
      expect(ok).toHaveLength(1);
    });
    for (const path of ['sub/CS311-CS5A/AS-006/BSCS-F24-002/b.pdf', 'mat/CS311-CS5A/b.pdf', 'sub/CS311-CS5A/AS-005/BSCS-F24-001/b.pdf']) {
      expect(await as(c, IDS.student, (q) => fails(q(`insert into submissions (assessment_id, reg_no, file_path, file_name, file_size) values ('AS-006', 'BSCS-F24-001', $1, 'a.pdf', 100)`, [path]))), path).toBe(true);
    }
  });
});

describe('reading and removing files', () => {
  beforeAll(async () => {
    await c.query(`insert into storage.objects (bucket_id, name) values ('portal-files', $1), ('portal-files', 'mat/CS311-CS5A/m.pdf'), ('portal-files', 'mat/CS311-IT5A/m.pdf'), ('portal-files', 'sub/CS312-CS5A/AS-014/BSCS-F24-002/z.pdf')`, [OWN]);
  });
  const visible = (id: string | null) => as(c, id, async (q) => (await q(`select name from storage.objects order by name`)).map((r) => r.name));

  it('a student sees her own work and her classes\' materials only', async () => {
    expect(await visible(IDS.student)).toEqual(['mat/CS311-CS5A/m.pdf', OWN]);
  });
  it('a teacher sees files of her own classes only', async () => {
    expect(await visible(IDS.teacher1)).toEqual(['mat/CS311-CS5A/m.pdf', 'mat/CS311-IT5A/m.pdf', OWN]);
    expect(await visible(IDS.teacher2)).toEqual(['sub/CS312-CS5A/AS-014/BSCS-F24-002/z.pdf']);
  });
  it('signed-out visitors see nothing', async () => {
    expect(await visible(null)).toEqual([]);
  });
  it('a file still used by a submission cannot be removed; an unused one can', async () => {
    await as(c, IDS.student, async (q) => {
      await q(`insert into submissions (assessment_id, reg_no, file_path, file_name, file_size) values ('AS-006', 'BSCS-F24-001', $1, 'a.pdf', 100)`, [OWN]);
      expect(await q(`delete from storage.objects where name = $1 returning name`, [OWN])).toHaveLength(0);
    });
    await as(c, IDS.student, async (q) => {
      expect(await q(`delete from storage.objects where name = $1 returning name`, [OWN])).toHaveLength(1);
    });
  });
  it("a teacher cannot remove another teacher's material file", async () => {
    await as(c, IDS.teacher2, async (q) => {
      expect(await q(`delete from storage.objects where name = 'mat/CS311-CS5A/m.pdf' returning name`)).toHaveLength(0);
    });
  });
});

describe('material files', () => {
  it("a teacher uploads to her own class's folder only", async () => {
    await as(c, IDS.teacher1, async (q) => { expect(await addObj(q, 'mat/CS311-CS5A/new.pdf')).toHaveLength(1); });
    expect(await as(c, IDS.teacher1, (q) => fails(addObj(q, 'mat/CS312-CS5A/new.pdf')))).toBe(true);
    expect(await as(c, IDS.student, (q) => fails(addObj(q, 'mat/CS311-CS5A/new.pdf')))).toBe(true);
  });
  it("a material row must point at its own class's folder", async () => {
    await as(c, IDS.teacher1, async (q) => {
      expect(await q(`insert into materials (section_id, week, title, type, file_path) values ('CS311-CS5A', 3, 'Notes', 'PDF', 'mat/CS311-CS5A/n.pdf') returning id`)).toHaveLength(1);
    });
    expect(await as(c, IDS.teacher1, (q) => fails(q(`insert into materials (section_id, week, title, type, file_path) values ('CS311-CS5A', 3, 'Notes', 'PDF', 'mat/CS311-IT5A/n.pdf')`)))).toBe(true);
  });
  it('the workbook import keeps uploaded materials', async () => {
    const parsed = await readWorkbook(readFileSync('data/Portal_Dummy_Data.xlsx'));
    await c.query(`insert into materials (section_id, week, title, type, file_path) values ('CS311-CS5A', 4, 'Uploaded notes', 'File', 'mat/CS311-CS5A/u.zip')`);
    try {
      await as(c, IDS.admin, async (q) => {
        await q('select import_workbook($1::jsonb)', [JSON.stringify(toImportPayload(parsed.data))]);
        expect(await q(`select title from materials where file_path is not null`)).toEqual([{ title: 'Uploaded notes' }]);
        expect((await q(`select count(*)::int n from materials`))[0].n).toBe(61);
      });
    } finally { await c.query(`delete from materials where file_path = 'mat/CS311-CS5A/u.zip'`); }
  });
});

describe('file checks in the app', () => {
  it('allows only the listed types up to 10 MB', () => {
    expect(fileProblem('report.PDF', 2_000_000)).toBeNull();
    expect(fileProblem('photo.jpeg', 1)).toBeNull();
    expect(fileProblem('virus.exe', 100)).toMatch(/not allowed/);
    expect(fileProblem('notes', 100)).toMatch(/not allowed/);
    expect(fileProblem('big.zip', 10 * 1024 * 1024 + 1)).toMatch(/limit is 10 MB/);
    expect(fileProblem('empty.pdf', 0)).toMatch(/empty/);
  });
  it('checks the first bytes, so a renamed file is refused', () => {
    expect(looksLike('pdf', new TextEncoder().encode('%PDF-1.7'))).toBe(true);
    expect(looksLike('pdf', new TextEncoder().encode('MZ\x90\x00'))).toBe(false);
    expect(looksLike('docx', new Uint8Array([0x50, 0x4b, 0x03, 0x04, 0x14]))).toBe(true);
    expect(looksLike('png', new Uint8Array([0xff, 0xd8, 0xff, 0xe0]))).toBe(false);
  });
  it('cleans file names', () => {
    expect(cleanName('C:\\Users\\me\\My "Report".PDF')).toBe('My Report.pdf');
    expect(cleanName('../../etc/passwd')).toBe('passwd');
    expect(extOf('a.b.DOCX')).toBe('docx');
  });
});
