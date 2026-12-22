// Phase 7: NSCT practice, project hub, anonymous evaluation and alerts, checked like real API requests.
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import type pg from 'pg';
import { setupDb, as, IDS } from './helpers.ts';
import { weekOf, isTestAddress } from '../lib/alerts/collect.ts';

let c: pg.Client;
beforeAll(async () => { c = await setupDb(); }, 120000);
afterAll(async () => { await c?.end(); });
const fails = async (p: Promise<unknown>) => { try { await p; return false; } catch (e) { return (e as Error).message; } };

describe('NSCT practice', () => {
  it('students can read questions but not the answers', async () => {
    await as(c, IDS.student, async (q) => {
      expect((await q('select id, question, option_a from nsct_questions')).length).toBe(18);
    });
    expect(await as(c, IDS.student, (q) => fails(q('select answer from nsct_questions')))).toMatch(/permission/);
    expect(await as(c, IDS.student, (q) => fails(q('select * from nsct_questions')))).toMatch(/permission/);
  });
  it('an answer is checked on the server and saved for the student', async () => {
    await as(c, IDS.student, async (q) => {
      const [right] = await q(`select * from nsct_answer('Q-01', 'A')`);
      expect(right).toMatchObject({ correct: true, answer: 'A' });
      expect(right.explanation).toMatch(/remainder/);
      const [wrong] = await q(`select * from nsct_answer('Q-02', 'A')`);
      expect(wrong).toMatchObject({ correct: false, answer: 'B' });
      expect(await q('select question_id, correct from nsct_answers order by id')).toEqual([
        { question_id: 'Q-01', correct: true }, { question_id: 'Q-02', correct: false }]);
    });
  });
  it('teachers cannot use it, and nobody can write answers directly', async () => {
    expect(await as(c, IDS.teacher1, (q) => fails(q(`select * from nsct_answer('Q-01', 'A')`)))).toMatch(/Only students/);
    expect(await as(c, IDS.student, (q) => fails(q(`insert into nsct_answers (reg_no, question_id, choice, correct) values ('BSCS-F24-001', 'Q-01', 'B', true)`)))).toMatch(/permission/);
  });
});

describe('project hub', () => {
  let g: number;
  beforeAll(async () => {
    // a group of Ayesha and BSCS-F24-002, supervised by T-01 (kept for the tests below)
    g = (await c.query(`insert into fyp_groups (title, supervisor_id, term) values ('Smart attendance', 'T-01', 'Fall 2026') returning id`)).rows[0].id;
    await c.query(`insert into fyp_members (group_id, reg_no) values ($1, 'BSCS-F24-001'), ($1, 'BSCS-F24-002')`, [g]);
  });

  it('the HOD forms groups; teachers and students cannot', async () => {
    await as(c, IDS.admin, async (q) => {
      const [{ id }] = await q(`insert into fyp_groups (title, supervisor_id, term) values ('Library app', 'T-02', 'Fall 2026') returning id`);
      expect(await q(`insert into fyp_members (group_id, reg_no) values ($1, 'BSCS-F24-003') returning reg_no`, [id])).toHaveLength(1);
    });
    for (const id of [IDS.teacher1, IDS.student]) {
      expect(await as(c, id, (q) => fails(q(`insert into fyp_groups (title, term) values ('X project', 'Fall 2026')`))), id).toBeTruthy();
    }
  });
  it('members and the supervisor see the group; other teachers do not', async () => {
    expect(await as(c, IDS.student, (q) => q('select title from fyp_groups'))).toHaveLength(1);
    expect(await as(c, IDS.teacher1, (q) => q('select title from fyp_groups'))).toHaveLength(1);
    expect(await as(c, IDS.teacher2, (q) => q('select title from fyp_groups'))).toHaveLength(0);
    expect(await as(c, IDS.student, (q) => q('select reg_no from fyp_members order by 1'))).toHaveLength(2);
    expect((await as(c, IDS.student, (q) => q('select * from fyp_people($1)', [g]))).map((r) => r.name)).toContain('Ayesha Khan');
    expect(await as(c, IDS.teacher2, (q) => q('select * from fyp_people($1)', [g]))).toHaveLength(0);
  });
  it('students cannot change the group directly or join another group', async () => {
    expect(await as(c, IDS.student, (q) => q(`update fyp_groups set proposal_status = 'approved' returning id`))).toHaveLength(0);
    expect(await as(c, IDS.student, (q) => fails(q(`insert into fyp_members (group_id, reg_no) values ($1, 'BSCS-F24-003')`, [g])))).toBeTruthy();
  });
  it('proposal: a member sends it, the supervisor returns it with a note, then approves it', async () => {
    await c.query('begin');
    try {
      const run = async (id: string, sql: string, v: unknown[]) => {
        await c.query(`set local role authenticated`);
        await c.query(`select set_config('request.jwt.claims', $1, true)`, [JSON.stringify({ sub: id })]);
        await c.query(sql, v); await c.query('reset role');
      };
      expect(await fails(run(IDS.student, `select fyp_submit_proposal($1, 'Smart attendance', 'short', null, null)`, [g]))).toMatch(/at least 20/);
      await c.query('rollback'); await c.query('begin');
      expect(await fails(run(IDS.student, `select fyp_submit_proposal($1, 'Title', 'A long enough abstract for the test.', 'fyp/999/x.pdf', 'x.pdf')`, [g]))).toMatch(/folder/);
      await c.query('rollback'); await c.query('begin');
      await run(IDS.student, `select fyp_submit_proposal($1, 'Smart attendance', 'Face recognition for marking class attendance.', $2, 'p.pdf')`, [g, `fyp/${g}/a.pdf`]);
      expect(await fails(run(IDS.teacher2, `select fyp_decide_proposal($1, 'approved', null)`, [g]))).toMatch(/Only the supervisor/);
      await c.query('rollback'); await c.query('begin');
      await run(IDS.student, `select fyp_submit_proposal($1, 'Smart attendance', 'Face recognition for marking class attendance.', null, null)`, [g]);
      expect(await fails(run(IDS.teacher1, `select fyp_decide_proposal($1, 'returned', '')`, [g]))).toMatch(/note/);
      await c.query('rollback'); await c.query('begin');
      await run(IDS.student, `select fyp_submit_proposal($1, 'Smart attendance', 'Face recognition for marking class attendance.', null, null)`, [g]);
      await run(IDS.teacher1, `select fyp_decide_proposal($1, 'returned', 'Add a test plan')`, [g]);
      await run(IDS.student, `select fyp_submit_proposal($1, 'Smart attendance', 'Face recognition for marking class attendance, with a test plan.', null, null)`, [g]);
      await run(IDS.teacher1, `select fyp_decide_proposal($1, 'approved', null)`, [g]);
      expect(await fails(run(IDS.student, `select fyp_submit_proposal($1, 'Changed', 'Trying to change it after approval.', null, null)`, [g]))).toMatch(/already approved/);
    } finally { await c.query('rollback'); }
  });
  it('milestones: the supervisor adds one, a member submits a file, the supervisor reviews', async () => {
    const m = await as(c, IDS.teacher1, async (q) => (await q(`select fyp_add_milestone($1, 'Literature review', '2027-01-10') id`, [g]))[0].id);
    expect(m).toBeTruthy();
    expect(await as(c, IDS.student, (q) => fails(q(`select fyp_add_milestone($1, 'x', '2027-01-10')`, [g])))).toMatch(/Only the supervisor/);
    const id = (await c.query(`insert into fyp_milestones (group_id, title, due_date) values ($1, 'Design', '2027-01-12') returning id`, [g])).rows[0].id;
    await as(c, IDS.student, async (q) => {
      await q(`select fyp_submit_milestone($1, $2, 'd.pdf')`, [id, `fyp/${g}/d.pdf`]);
      expect((await q(`select status from fyp_milestones where id = $1`, [id]))[0].status).toBe('submitted');
    });
    expect(await as(c, IDS.teacher2, (q) => fails(q(`select fyp_review_milestone($1, 'approved', null)`, [id])))).toMatch(/Only the supervisor/);
  });
  it('group files: members upload; the supervisor reads; others cannot', async () => {
    const name = `fyp/${g}/f.pdf`;
    await as(c, IDS.student, async (q) => { expect(await q(`insert into storage.objects (bucket_id, name) values ('portal-files', $1) returning name`, [name])).toHaveLength(1); });
    expect(await as(c, IDS.teacher2, (q) => fails(q(`insert into storage.objects (bucket_id, name) values ('portal-files', $1)`, [name])))).toBeTruthy();
    await c.query(`insert into storage.objects (bucket_id, name) values ('portal-files', $1)`, [name]);
    try {
      expect(await as(c, IDS.teacher1, (q) => q(`select name from storage.objects where name like 'fyp/%'`))).toHaveLength(1);
      expect(await as(c, IDS.teacher2, (q) => q(`select name from storage.objects where name like 'fyp/%'`))).toHaveLength(0);
    } finally { await c.query(`delete from storage.objects where name = $1`, [name]); }
  });
  it('the archive lists only completed projects, with names but no registration numbers', async () => {
    expect(await as(c, IDS.teacher2, (q) => q('select * from fyp_archive()'))).toHaveLength(0);
    await c.query(`update fyp_groups set status = 'completed', proposal_abstract = 'Done.' where id = $1`, [g]);
    try {
      const rows = await as(c, IDS.teacher2, (q) => q('select * from fyp_archive()'));
      expect(rows).toHaveLength(1);
      expect(rows[0].members).toMatch(/Ayesha Khan/);
      expect(JSON.stringify(rows)).not.toMatch(/BSCS-F24/);
      expect(await as(c, null, (q) => fails(q('select * from fyp_archive()')))).toBeTruthy();
    } finally { await c.query(`update fyp_groups set status = 'active' where id = $1`, [g]); }
  });
  it('the workbook import refuses to remove a student who is in a project group', async () => {
    const { readFileSync } = await import('node:fs');
    const { readWorkbook, toImportPayload } = await import('../lib/import/workbook.ts');
    const d = toImportPayload((await readWorkbook(readFileSync('data/Portal_Dummy_Data.xlsx'))).data) as Record<string, Record<string, unknown>[]>;
    d.students = d.students.filter((s) => s.reg_no !== 'BSCS-F24-002');
    for (const t of ['enrolments', 'attendance', 'marks', 'past_results', 'fees']) d[t] = d[t].filter((r) => r.reg_no !== 'BSCS-F24-002');
    expect(await as(c, IDS.admin, (q) => fails(q('select import_workbook($1::jsonb)', [JSON.stringify(d)])))).toMatch(/project group member BSCS-F24-002/);
  });
});

describe('anonymous teacher evaluation', () => {
  const scores = '{5,4,4,5,3}';
  it('a student rates each of her classes once', async () => {
    await as(c, IDS.student, async (q) => {
      await q(`select submit_evaluation('CS311-CS5A', $1, 'Clear lectures')`, [scores]);
      expect(await q('select section_id from evaluation_done')).toEqual([{ section_id: 'CS311-CS5A' }]);
      expect(await fails(q(`select submit_evaluation('CS311-CS5A', $1, null)`, [scores]))).toMatch(/already rated/);
    });
  });
  it("can't rate a class she isn't in, or give a bad score", async () => {
    expect(await as(c, IDS.student, (q) => fails(q(`select submit_evaluation('CS311-IT5A', $1, null)`, [scores])))).toMatch(/own classes/);
    expect(await as(c, IDS.student, (q) => fails(q(`select submit_evaluation('CS311-CS5A', '{5,4,9,5,3}', null)`)))).toMatch(/1 to 5/);
  });
  it('nobody can read single answers, not even the HOD', async () => {
    for (const id of [IDS.student, IDS.teacher1, IDS.admin]) {
      expect(await as(c, id, (q) => fails(q('select * from evaluation_answers'))), id).toMatch(/permission/);
    }
    expect(await as(c, IDS.admin, (q) => q('select * from evaluation_done'))).toHaveLength(0); // the HOD can't see who answered
  });
  it('results show only with 5 or more answers, and only to the class teacher and the HOD', async () => {
    await c.query(`insert into evaluation_answers (section_id, q1, q2, q3, q4, q5, comment) select 'CS311-CS5A', 4, 4, 4, 4, 4, 'Good' from generate_series(1, 4)`);
    await c.query(`insert into evaluation_answers (section_id, q1, q2, q3, q4, q5) values ('CS311-IT5A', 5, 5, 5, 5, 5)`);
    try {
      const t1 = await as(c, IDS.teacher1, (q) => q('select * from evaluation_results() order by section_id'));
      expect(t1.map((r) => [r.section_id, r.responses, r.q1])).toEqual([['CS311-CS5A', 4, null], ['CS311-IT5A', 1, null]]);
      await c.query(`insert into evaluation_answers (section_id, q1, q2, q3, q4, q5) values ('CS311-CS5A', 2, 2, 2, 2, 2)`);
      const [r] = await as(c, IDS.teacher1, (q) => q(`select * from evaluation_results() where section_id = 'CS311-CS5A'`));
      expect([r.responses, Number(r.q1), r.comments.length]).toEqual([5, 3.6, 4]);
      expect(await as(c, IDS.teacher2, (q) => q('select * from evaluation_results()'))).toHaveLength(0);
      expect(await as(c, IDS.admin, (q) => q('select * from evaluation_results()'))).toHaveLength(2);
      expect(await as(c, IDS.student, (q) => q('select * from evaluation_results()'))).toHaveLength(0);
    } finally { await c.query('delete from evaluation_answers'); }
  });
});

describe('alert log', () => {
  it('only the HOD writes it, and the same alert is saved once', async () => {
    await as(c, IDS.admin, async (q) => {
      await q(`insert into alert_log (kind, reg_no, ref) values ('deadline', 'BSCS-F24-001', 'AS-006')`);
      expect(await fails(q(`insert into alert_log (kind, reg_no, ref) values ('deadline', 'BSCS-F24-001', 'AS-006')`))).toBeTruthy();
    });
    expect(await as(c, IDS.teacher1, (q) => fails(q(`insert into alert_log (kind, reg_no, ref) values ('deadline', 'BSCS-F24-001', 'x')`)))).toBeTruthy();
  });
});

describe('alert rules', () => {
  it('groups low-attendance alerts by week (Monday)', () => {
    expect(weekOf('2026-12-22')).toBe('2026-12-21'); // Tuesday
    expect(weekOf('2026-12-21')).toBe('2026-12-21');
    expect(weekOf('2026-12-27')).toBe('2026-12-21'); // Sunday
  });
  it('never emails test addresses like the dummy data', () => {
    expect(isTestAddress('bscs-f24-001@example.edu')).toBe(true);
    expect(isTestAddress('a@mail.example.com')).toBe(true);
    expect(isTestAddress('someone@wum.edu.pk')).toBe(false);
  });
});
