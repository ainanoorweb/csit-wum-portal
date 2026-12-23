// NSCT preparation area: syllabus, question bank, adaptive practice, mock tests, progress, Part B.
// Checked like real API requests (row level security applies).
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import type pg from 'pg';
import { setupDb, as, IDS } from './helpers.ts';

let c: pg.Client;
const fails = async (p: Promise<unknown>) => { try { await p; return false; } catch (e) { return (e as Error).message; } };
// the same, inside a test that goes on afterwards: a savepoint keeps the transaction usable
type Q = (sql: string, v?: unknown[]) => Promise<any[]>;
const refused = async (q: Q, sql: string, v?: unknown[]) => {
  await q('savepoint t');
  try { await q(sql, v); await q('release savepoint t'); return false; }
  catch (e) { await q('rollback to savepoint t'); return (e as Error).message; }
};

// a test bank: every core course and the BSCS/BSIT domain courses get 6 questions in their first
// topic (2 easy, 2 moderate, 2 hard); the right answer is always B. DB01 gets 12 for the adaptive test.
beforeAll(async () => {
  c = await setupDb();
  await c.query(`
    insert into public.nsct_items (id, topic_id, difficulty, skill, stem, option_a, option_b, option_c, option_d, answer, explanation)
    select t.id || '-' || n, t.id, ((n - 1) % 3) + 1, 'apply', 'Question ' || n || ' on ' || t.title, 'wrong', 'right', 'wrong', 'wrong', 'B', 'Because B.'
      from public.nsct_topics t cross join generate_series(1, 6) n where t.sort = 1;
    insert into public.nsct_items (id, topic_id, difficulty, skill, stem, option_a, option_b, option_c, option_d, answer, explanation)
    select 'DB01-x' || n, 'DB01', ((n - 1) % 3) + 1, 'understand', 'Extra ' || n, 'w', 'r', 'w', 'w', 'B', 'Because B.'
      from generate_series(1, 6) n;
  `);
}, 120000);
afterAll(async () => { await c?.end(); });

describe('syllabus', () => {
  it('has the 10 core courses, 3 BSCS and 3 BSIT domain courses, and 170 topics', async () => {
    await as(c, IDS.student, async (q) => {
      const rows = await q(`select section, program, count(*)::int n from nsct_courses group by 1, 2 order by 1, 2`);
      expect(rows).toEqual([{ section: 'core', program: null, n: 10 }, { section: 'domain', program: 'BSCS', n: 3 }, { section: 'domain', program: 'BSIT', n: 3 }]);
      expect((await q(`select count(*)::int n from nsct_topics`))[0].n).toBe(170);
    });
  });
});

describe('question bank', () => {
  it('students cannot read questions or answers directly; teachers and the HOD can', async () => {
    expect(await as(c, IDS.student, (q) => q('select * from nsct_items'))).toEqual([]);
    expect((await as(c, IDS.teacher1, (q) => q(`select answer from nsct_items where id = 'DB01-1'`)))[0].answer).toBe('B');
    expect((await as(c, IDS.admin, (q) => q(`select count(*)::int n from nsct_items`)))[0].n).toBeGreaterThan(90);
  });
  it('teachers can add and correct questions and notes; students cannot', async () => {
    await as(c, IDS.teacher1, async (q) => {
      const [row] = await q(`insert into nsct_items (topic_id, difficulty, skill, stem, option_a, option_b, option_c, option_d, answer, explanation)
                             values ('DB02', 2, 'apply', 'A new question?', 'a', 'b', 'c', 'd', 'C', 'Because C.') returning id, updated_by`);
      expect(row.id).toMatch(/^Q\d{5}$/);
      expect(row.updated_by).toBe('T-01');
      await q(`insert into nsct_notes (topic_id, content) values ('DB02', '{"oneLine": "x"}')`);
    });
    expect(await as(c, IDS.student, (q) => fails(q(`insert into nsct_items (topic_id, difficulty, skill, stem, option_a, option_b, option_c, option_d, answer, explanation)
      values ('DB02', 2, 'apply', 'Mine?', 'a', 'b', 'c', 'd', 'A', 'Because A.')`)))).toMatch(/row-level security/);
    expect(await as(c, IDS.student, (q) => fails(q(`insert into nsct_notes (topic_id, content) values ('DB03', '{}')`)))).toMatch(/row-level security/);
  });
});

describe('practice', () => {
  it('shows one question at a time without the answer, and checks the answer on the server', async () => {
    await as(c, IDS.student, async (q) => {
      const [{ s }] = await q(`select nsct_practice_start('DB', 5) s`);
      const [{ item }] = await q(`select nsct_practice_next($1) item`, [s]);
      expect(item).toMatchObject({ pos: 1, difficulty: 2 });            // starts at moderate
      expect(item.answer).toBeUndefined();
      expect(item.explanation).toBeUndefined();
      // asking again gives the same open question
      expect((await q(`select nsct_practice_next($1) item`, [s]))[0].item.id).toBe(item.id);
      const [{ r }] = await q(`select nsct_practice_answer($1, $2, 'B') r`, [s, item.id]);
      expect(r).toMatchObject({ correct: true, answer: 'B', explanation: 'Because B.' });
      expect(await refused(q, `select nsct_practice_answer($1, $2, 'A')`, [s, item.id])).toMatch(/already answered/);
    });
  });
  it('2 right in a row make it harder, 2 wrong in a row make it easier', async () => {
    await as(c, IDS.student, async (q) => {
      const [{ s }] = await q(`select nsct_practice_start('DB01', 10) s`);
      const step = async (choice: string) => {
        const [{ item }] = await q(`select nsct_practice_next($1) item`, [s]);
        const [{ r }] = await q(`select nsct_practice_answer($1, $2, $3) r`, [s, item.id, choice]);
        return { d: item.difficulty, level: r.level };
      };
      expect((await step('B')).d).toBe(2);
      expect((await step('B')).level).toBe(3);   // 2 right: harder
      expect((await step('A')).d).toBe(3);
      expect((await step('A')).level).toBe(2);   // 2 wrong: easier
      expect((await step('A')).d).toBe(2);
      expect((await step('A')).level).toBe(1);
      expect((await step('B')).d).toBe(1);
    });
  });
  it('a set ends after its size, never repeats a question, and stays private', async () => {
    const s = await as(c, IDS.student, async (q) => {
      const [{ s }] = await q(`select nsct_practice_start('PF01', 5) s`);
      const seen = new Set<string>();
      for (let i = 0; i < 5; i++) {
        const [{ item }] = await q(`select nsct_practice_next($1) item`, [s]);
        seen.add(item.id);
        await q(`select nsct_practice_answer($1, $2, 'B')`, [s, item.id]);
      }
      expect(seen.size).toBe(5);
      expect((await q(`select nsct_practice_next($1) item`, [s]))[0].item).toBeNull();
      expect((await q(`select finished_at is not null f from nsct_sessions where id = $1`, [s]))[0].f).toBe(true);
      // another student or a teacher can't use or see it
      return s;
    });
    expect(await as(c, IDS.teacher1, (q) => fails(q(`select nsct_practice_start('DB', 5)`)))).toMatch(/Only students/);
    expect(await as(c, IDS.teacher1, (q) => q(`select * from nsct_sessions`))).toEqual([]);
    expect(s).toBeTruthy();
  });
  it('sessions and answers cannot be written directly', async () => {
    expect(await as(c, IDS.student, (q) => fails(q(`insert into nsct_sessions (reg_no, kind, size) values ('BSCS-F24-001', 'practice', 5)`)))).toMatch(/permission/);
  });
});

describe('mock test', () => {
  it('has 45 core and 15 domain questions from the student\'s own degree, and a 2-hour limit', async () => {
    await as(c, IDS.student, async (q) => {
      const [{ s }] = await q(`select nsct_mock_start() s`);
      const [{ p }] = await q(`select nsct_mock_paper($1) p`, [s]);
      expect(p.items).toHaveLength(60);
      expect(p.items[0].answer).toBeUndefined();
      expect(new Date(p.ends_at).getTime() - new Date(p.now).getTime()).toBeGreaterThan(119 * 60 * 1000);
      const ids: string[] = p.items.map((i: { id: string }) => i.id);
      const courses = await q(`select co.section, co.program, count(*)::int n from nsct_topics t join nsct_courses co on co.code = t.course_code
                                where t.id = any (select split_part(x, '-', 1) from unnest($1::text[]) x) group by 1, 2`, [ids]);
      // topics, not questions, are grouped above; count questions per section instead
      const per = ids.reduce<Record<string, number>>((m, id) => { const code = id.replace(/\d.*$/, ''); m[code] = (m[code] ?? 0) + 1; return m; }, {});
      const domain = ['TA', 'CA', 'PDC'].reduce((n, k) => n + (per[k] ?? 0), 0);
      expect(domain).toBe(15);
      expect(['WT', 'DBA', 'SNA'].some((k) => per[k])).toBe(false);   // not BSIT courses
      expect(courses.length).toBeGreaterThan(0);
      // starting again while it runs carries on with the same mock
      expect((await q(`select nsct_mock_start() s`))[0].s).toBe(s);
    });
  });
  it('saves choices without feedback, hides answers until the end, then marks it', async () => {
    await as(c, IDS.student, async (q) => {
      const [{ s }] = await q(`select nsct_mock_start() s`);
      const [{ p }] = await q(`select nsct_mock_paper($1) p`, [s]);
      await q(`select nsct_mock_save($1, $2, 'B')`, [s, p.items[0].id]);
      await q(`select nsct_mock_save($1, $2, 'A')`, [s, p.items[1].id]);
      expect(await refused(q, `select * from nsct_mock_result($1)`, [s])).toMatch(/Finish the mock/);
      expect((await q(`select correct from nsct_session_items where session_id = $1 and correct is not null`, [s]))).toEqual([]);
      await q(`select nsct_mock_finish($1)`, [s]);
      const res = await q(`select * from nsct_mock_result($1)`, [s]);
      expect(res).toHaveLength(60);
      expect(res.filter((r) => r.correct).length).toBe(1);
      expect(res[0]).toMatchObject({ choice: 'B', answer: 'B', correct: true, explanation: 'Because B.' });
      expect(await refused(q, `select nsct_mock_save($1, $2, 'C')`, [s, p.items[2].id])).toMatch(/ended/);
    });
  });
  it('refuses answers after the time is up and marks the mock by itself', async () => {
    await as(c, IDS.student, async (q) => {
      const [{ s }] = await q(`select nsct_mock_start() s`);
      const [{ p }] = await q(`select nsct_mock_paper($1) p`, [s]);
      await q(`select nsct_mock_save($1, $2, 'B')`, [s, p.items[0].id]);
      // time runs out (simulated by moving the deadline as the database owner)
      await q(`reset role`);
      await q(`update nsct_sessions set ends_at = now() - interval '1 second' where id = $1`, [s]);
      await q(`set local role authenticated`);
      expect(await refused(q, `select nsct_mock_save($1, $2, 'B')`, [s, p.items[1].id])).toMatch(/ended/);
      const [{ p: after }] = await q(`select nsct_mock_paper($1) p`, [s]);
      expect(after.finished).toBe(true);
      expect((await q(`select * from nsct_mock_result($1)`, [s])).filter((r) => r.correct)).toHaveLength(1);
    });
  });
});

describe('progress, readiness and Part B', () => {
  it('progress counts answers per topic for the student only', async () => {
    await as(c, IDS.student, async (q) => {
      const [{ s }] = await q(`select nsct_practice_start('OS01', 5) s`);
      const [{ item }] = await q(`select nsct_practice_next($1) item`, [s]);
      await q(`select nsct_practice_answer($1, $2, 'B')`, [s, item.id]);
      const [row] = await q(`select * from nsct_my_progress() where topic_id = 'OS01'`);
      expect(row).toMatchObject({ answered: 1, right_answers: 1, distinct_right: 1, bank: 6 });
    });
    const [t] = await as(c, IDS.teacher1, (q) => q(`select * from nsct_my_progress() where topic_id = 'OS01'`));
    expect(t.answered).toBe(0);
  });
  it('readiness gives teachers and the HOD course totals, not students', async () => {
    await as(c, IDS.student, async (q) => {
      const [{ s }] = await q(`select nsct_practice_start('CN01', 5) s`);
      const [{ item }] = await q(`select nsct_practice_next($1) item`, [s]);
      await q(`select nsct_practice_answer($1, $2, 'B')`, [s, item.id]);
      await q(`reset role`); await q(`set local role authenticated`);
      await q(`select set_config('request.jwt.claims', $1, true)`, [JSON.stringify({ sub: IDS.admin })]);
      const rows = await q(`select * from nsct_readiness() where course_code = 'CN'`);
      expect(rows).toEqual([{ program: 'BSCS', course_code: 'CN', students: 1, answered: 1, right_answers: 1 }]);
      await q(`select set_config('request.jwt.claims', $1, true)`, [JSON.stringify({ sub: IDS.student })]);
      expect(await q(`select * from nsct_readiness()`)).toEqual([]);
    });
  });
  it('Part B attempts are saved for the student and private', async () => {
    await c.query(`insert into public.nsct_scenarios (id, area, title, teaser, problem) values ('S1', 'Health', 'Test', 'A test.', 'A problem.') on conflict do nothing`);
    await as(c, IDS.student, async (q) => {
      await q(`insert into nsct_partb (reg_no, scenario_id, prompt, checks, self_score) values ('BSCS-F24-001', 'S1', 'My prompt', '[true,false]', 60)`);
      expect(await refused(q, `insert into nsct_partb (reg_no, scenario_id, prompt) values ('BSCS-F24-002', 'S1', 'Not mine')`)).toMatch(/row-level security/);
      expect(await q(`select count(*)::int n from nsct_partb`)).toEqual([{ n: 1 }]);
    });
  });
});

describe('content files', () => {
  it('every note and question in content/nsct is valid', async () => {
    const { readContent, checkContent } = await import('../lib/nsct/content.ts');
    const content = readContent();
    expect(checkContent(content)).toEqual([]);
    expect(content.scenarios.length).toBeGreaterThanOrEqual(12);
  });
  it('the loader adds content but never overwrites a teacher\'s correction', async () => {
    const { loadLocal } = await import('../scripts/nsct-load.ts');
    await loadLocal(process.env.TEST_DATABASE_URL ?? 'postgres://postgres@localhost:54329/portal_test');
    const [{ n }] = (await c.query(`select count(*)::int n from nsct_items where id ~ '^DB[0-9]+-0[0-9]$'`)).rows;
    expect(n).toBeGreaterThanOrEqual(100);
    // a teacher corrects a question, then the loader runs again
    await as(c, IDS.teacher1, async (q) => { await q(`update nsct_items set explanation = 'Teacher wording.' where id = 'DB01-01'`); });
    await c.query(`update nsct_items set explanation = 'Teacher wording.', updated_by = 'T-01' where id = 'DB01-01'`); // keep it (the as() block rolls back)
    await loadLocal(process.env.TEST_DATABASE_URL ?? 'postgres://postgres@localhost:54329/portal_test');
    expect((await c.query(`select explanation from nsct_items where id = 'DB01-01'`)).rows[0].explanation).toBe('Teacher wording.');
    expect((await c.query(`select count(*)::int n from nsct_notes where topic_id ~ '^DB[0-9]+$'`)).rows[0].n).toBe(13);
  });
});

describe('loading content through the HOD account', () => {
  it('students and teachers cannot load content; the HOD can, without marking it as an edit', async () => {
    const p = JSON.stringify({ questions: [{ id: 'LOAD-1', topic: 'DB02', d: 1, skill: 'apply', q: 'Loaded question?', o: ['a', 'b', 'c', 'd'], a: 'A', why: 'Because A.' }] });
    expect(await as(c, IDS.student, (q) => fails(q(`select nsct_load($1::jsonb)`, [p])))).toMatch(/Only the HOD/);
    expect(await as(c, IDS.teacher1, (q) => fails(q(`select nsct_load($1::jsonb)`, [p])))).toMatch(/Only the HOD/);
    await as(c, IDS.admin, async (q) => {
      await q(`select nsct_load($1::jsonb)`, [p]);
      expect(await q(`select updated_by from nsct_items where id = 'LOAD-1'`)).toEqual([{ updated_by: null }]);
      // a normal HOD edit is still stamped
      await q(`update nsct_items set stem = 'Edited question?' where id = 'LOAD-1'`);
      expect(await q(`select updated_by from nsct_items where id = 'LOAD-1'`)).toEqual([{ updated_by: 'HOD' }]);
    });
  });
});
