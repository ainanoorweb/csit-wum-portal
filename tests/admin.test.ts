// Phase 5: HOD rules. The import must be all or nothing and must keep login accounts.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import type pg from 'pg';
import { setupDb, as, IDS } from './helpers.ts';
import { readWorkbook, toImportPayload } from '../lib/import/workbook.ts';

let c: pg.Client;
let data: Record<string, Record<string, unknown>[]>;
const clone = () => JSON.parse(JSON.stringify(data)) as typeof data;

const fingerprint = async () => (await c.query(`select
  (select count(*) from students) st, (select count(*) from teachers) te, (select count(*) from sections) se,
  (select count(*) from attendance) att, (select count(*) from marks) mk, (select count(*) from profiles) pr,
  (select md5(string_agg(section_id||date||reg_no||status, ',' order by section_id, date, reg_no)) from attendance) att_md5,
  (select md5(string_agg(assessment_id||reg_no||obtained, ',' order by assessment_id, reg_no)) from marks) mk_md5,
  (select string_agg(section_id||marks_status, ',' order by section_id) from sections) sheets`)).rows[0];

beforeAll(async () => {
  c = await setupDb();
  const parsed = await readWorkbook(readFileSync('data/Portal_Dummy_Data.xlsx'));
  expect(parsed.problems).toEqual([]);
  data = toImportPayload(parsed.data) as typeof data;
}, 60000);
afterAll(async () => { await c?.end(); });

const importAs = (user: string, d: unknown) => as(c, user, async (q) => {
  const [r] = await q('select import_workbook($1::jsonb) counts', [JSON.stringify(d)]);
  return { counts: r.counts, after: await q('select count(*)::int n from profiles') };
});

describe('workbook import', () => {
  it('importing the same workbook again changes nothing and keeps login accounts', async () => {
    const before = await fingerprint();
    await c.query('begin');
    try {
      await c.query(`set local role authenticated`);
      await c.query(`select set_config('request.jwt.claims', $1, true)`, [JSON.stringify({ sub: IDS.admin })]);
      const [r] = (await c.query('select import_workbook($1::jsonb) counts', [JSON.stringify(data)])).rows;
      expect(r.counts).toMatchObject({ students: 30, teachers: 5, sections: 10, attendance: 3600, marks: 750 });
      await c.query('reset role');
      expect(await fingerprint()).toEqual(before);
      const log = (await c.query(`select count(*)::int n from audit_log where table_name = 'import'`)).rows[0];
      expect(log.n).toBe(1);
      const other = (await c.query(`select count(*)::int n from audit_log where table_name <> 'import'`)).rows[0];
      expect(other.n).toBe(0); // the import itself is one log line, not 4,000
    } finally { await c.query('rollback'); }
  });

  it('changes in the file are saved: changed mark, removed notice, new student', async () => {
    const d = clone();
    d.marks[0].obtained = Number(d.marks[0].obtained) === 0 ? 1 : 0;
    d.announcements = d.announcements.slice(1);
    d.students.push({ ...d.students[0], reg_no: 'BSCS-F24-099', name: 'New Student', email: 'new.student@example.edu' });
    await c.query('begin');
    try {
      await c.query(`set local role authenticated`);
      await c.query(`select set_config('request.jwt.claims', $1, true)`, [JSON.stringify({ sub: IDS.admin })]);
      await c.query('select import_workbook($1::jsonb)', [JSON.stringify(d)]);
      await c.query('reset role');
      const m = (await c.query('select obtained::float o from marks where assessment_id = $1 and reg_no = $2', [d.marks[0].assessment_id, d.marks[0].reg_no])).rows[0];
      expect(m.o).toBe(d.marks[0].obtained);
      expect((await c.query('select count(*)::int n from announcements')).rows[0].n).toBe(data.announcements.length - 1);
      expect((await c.query(`select name from students where reg_no = 'BSCS-F24-099'`)).rows[0].name).toBe('New Student');
    } finally { await c.query('rollback'); }
  });

  it('a file that would remove a student who has a login is refused, and nothing is saved', async () => {
    const before = await fingerprint();
    const d = clone();
    d.students = d.students.filter((s) => s.reg_no !== 'BSCS-F24-001');
    for (const t of ['enrolments', 'attendance', 'marks', 'past_results', 'fees']) d[t] = d[t].filter((r) => r.reg_no !== 'BSCS-F24-001');
    d.marks[0].obtained = 0; // another change in the same file must not be saved either
    await expect(importAs(IDS.admin, d)).rejects.toThrow(/login account for student BSCS-F24-001/);
    expect(await fingerprint()).toEqual(before);
  });

  it('one row the database refuses stops the whole import', async () => {
    const before = await fingerprint();
    const d = clone();
    d.students[3].email = 'changed@example.edu';
    const a = d.assessments.find((x) => d.marks.some((m) => m.assessment_id === x.assessment_id))!;
    const mk = d.marks.find((m) => m.assessment_id === a.assessment_id)!;
    mk.obtained = Number(a.total_marks) + 5; // the database rule still checks this during an import
    await expect(importAs(IDS.admin, d)).rejects.toThrow(/more than total marks/);
    expect(await fingerprint()).toEqual(before);
  });

  it('teachers and students cannot import', async () => {
    await expect(importAs(IDS.teacher1, data)).rejects.toThrow(/Only the HOD/);
    await expect(importAs(IDS.student, data)).rejects.toThrow(/Only the HOD/);
  });
});

describe('approvals', () => {
  it('section 11: one sheet waits for approval, Computer Networks BSIT-5A', async () => {
    const r = await as(c, IDS.admin, (q) => q(`select s.section_id, s.class_name, co.title from sections s join courses co using (course_code) where marks_status = 'submitted'`));
    expect(r).toEqual([{ section_id: 'CS313-IT5A', class_name: 'BSIT-5A', title: 'Computer Networks' }]);
  });
  it('returning needs a note, which is saved in the change log; then the teacher can edit again', async () => {
    await as(c, IDS.admin, async (q) => {
      await expect(q(`select decide_sheet('CS313-IT5A', 'returned')`)).rejects.toThrow(/what the teacher should fix/);
    });
    await as(c, IDS.admin, async (q) => {
      await q(`select decide_sheet('CS313-IT5A', 'returned', 'Quiz 3 marks look too high, please check')`);
      const [s] = await q(`select marks_status from sections where section_id = 'CS313-IT5A'`);
      expect(s.marks_status).toBe('returned');
      const [log] = await q(`select reason, old_value->>'marks_status' o, new_value->>'marks_status' n from audit_log where table_name = 'sections'`);
      expect(log).toEqual({ reason: 'Quiz 3 marks look too high, please check', o: 'submitted', n: 'returned' });
    });
  });
  it('approving locks the sheet for good', async () => {
    await as(c, IDS.admin, async (q) => {
      await q(`select decide_sheet('CS313-IT5A', 'approved')`);
      await expect(q(`select decide_sheet('CS313-IT5A', 'returned', 'too late')`)).rejects.toThrow(/not waiting/);
    });
    await as(c, IDS.admin, async (q) => {
      await q(`select decide_sheet('CS313-IT5A', 'approved')`);
      await expect(q(`update sections set marks_status = 'draft' where section_id = 'CS313-IT5A'`)).rejects.toThrow(/can't move/);
    });
  });
  it('a teacher cannot approve', async () => {
    await expect(as(c, IDS.teacher1, (q) => q(`select decide_sheet('CS313-IT5A', 'approved')`))).rejects.toThrow(/Only the HOD/);
  });
});

describe('requests and people', () => {
  it('HOD decides a request with a reply; the student sees it', async () => {
    const [r] = (await c.query(`insert into requests (reg_no, type, details) values ('BSCS-F24-001', 'certificate', 'Enrolment certificate') returning id`)).rows;
    try {
      await as(c, IDS.admin, async (q) => {
        await q(`update requests set status = 'approved', reply = 'Collect it from the office on Monday.', decided_by = auth.uid(), decided_at = now() where id = $1`, [r.id]);
        await q(`select set_config('request.jwt.claims', $1, true)`, [JSON.stringify({ sub: IDS.student })]);
        const [seen] = await q('select status, reply from requests where id = $1', [r.id]);
        expect(seen).toEqual({ status: 'approved', reply: 'Collect it from the office on Monday.' });
      });
    } finally { await c.query('delete from requests where id = $1', [r.id]); }
  });
  it('a deactivated login loses access at once', async () => {
    await as(c, IDS.admin, async (q) => {
      await q(`update profiles set active = false where user_id = $1`, [IDS.student]);
      await q(`select set_config('request.jwt.claims', $1, true)`, [JSON.stringify({ sub: IDS.student })]);
      expect(await q('select * from marks')).toHaveLength(0);
      expect(await q('select * from fees')).toHaveLength(0);
    });
  });
  it('only the HOD can add students or change a teacher', async () => {
    await as(c, IDS.teacher1, async (q) => {
      await expect(q(`insert into students (reg_no, name, email, program, batch, semester, section, advisor_id) values ('X-1', 'X', 'x@example.edu', 'BSCS', 'F24', 1, 'A', 'T-01')`)).rejects.toThrow(/row-level security/);
    });
    await as(c, IDS.teacher1, async (q) => {
      expect(await q(`update teachers set office = 'C-999' where employee_id = 'T-01' returning employee_id`)).toHaveLength(0);
    });
  });
});

import { checkRow } from '../lib/import/workbook.ts';
describe('HOD forms use the import rules', () => {
  it('reports each problem in plain words', () => {
    const r = checkRow('students', { reg_no: 'BSCS-F24-050', name: 'Test', email: 't@example.edu', program: 'BBA', batch: 'F24', semester: '2.5', section: 'A', advisor_id: 'T-01', status: 'Active' });
    expect(r.problems).toEqual(['program "BBA" must be one of BSCS, BSIT', 'semester "2.5" must be a whole number']);
    const ok = checkRow('teachers', { employee_id: 'T-09', name: 'X', email: 'x@example.edu', designation: 'Lecturer', office: '', office_hours: '' });
    expect(ok).toEqual({ problems: [], values: { employee_id: 'T-09', name: 'X', email: 'x@example.edu', designation: 'Lecturer', office_hours: null, office: null } });
  });
});
