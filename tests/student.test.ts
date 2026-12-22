// Phase 3: the student pages' logic, fed with exactly what Ayesha (BSCS-F24-001) can read
// through row level security. Expected numbers come from section 11 of the prompt.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type pg from 'pg';
import { setupDb, as, IDS } from './helpers.ts';
import { summariseCourse, resultsByTerm, overall, plan, type SectionRow, type PastRow } from '../lib/student/summary.ts';

let c: pg.Client;
let data: Awaited<ReturnType<typeof loadAsAyesha>>;

async function loadAsAyesha() {
  return as(c, IDS.student, async (q) => {
    const settings = Object.fromEntries((await q('select key, value from settings')).map((r) => [r.key, r.value]));
    const grading = (await q('select grade, min_percent::float, max_percent::float, points::float from grading'));
    const sections = (await q(`select s.section_id, s.course_code, s.class_name, s.term, s.planned_classes, s.marks_status,
        json_build_object('title', co.title, 'credit_hours', co.credit_hours) course,
        json_build_object('employee_id', t.employee_id, 'name', t.name, 'email', t.email, 'designation', t.designation, 'office', t.office, 'office_hours', t.office_hours) teacher
      from sections s join courses co using (course_code) join teachers t on t.employee_id = s.teacher_id
      where s.term = $1 order by s.section_id`, [settings.current_term])) as SectionRow[];
    const ids = sections.map((s) => s.section_id);
    const assessments = await q('select assessment_id, section_id, type, title, total_marks::float, weightage::float, due_date::text, status from assessments where section_id = any($1)', [ids]);
    const marks = await q(`select assessment_id, obtained::float, remarks from marks where reg_no = 'BSCS-F24-001'`);
    const allMarks = await q('select count(*)::int n from marks');
    const att = await q(`select section_id, date::text, status from attendance where reg_no = 'BSCS-F24-001'`);
    const averages = (await Promise.all(ids.map((id) => q('select assessment_id, average::float, marked from class_averages($1)', [id])))).flat();
    const past = (await q(`select p.term, p.course_code, p.grade, json_build_object('title', co.title, 'credit_hours', co.credit_hours) course
      from past_results p join courses co using (course_code) where p.reg_no = 'BSCS-F24-001'`)) as PastRow[];
    return { settings, grading, sections, assessments, marks, allMarks: allMarks[0].n, att, averages, past };
  });
}

const course = (title: string) => {
  const d = data;
  const s = d.sections.find((x) => x.course.title === title)!;
  return summariseCourse(s, d.assessments, new Map(d.marks.map((m) => [m.assessment_id, m])), d.att,
    new Map(d.averages.map((a) => [a.assessment_id, a])), d.settings, d.grading, d.settings.demo_today);
};

beforeAll(async () => { c = await setupDb(); data = await loadAsAyesha(); }, 60000);
afterAll(async () => { await c?.end(); });

describe('what Ayesha can read', () => {
  it('only her own marks come back, and only her 5 classes this term', () => {
    expect(data.allMarks).toBe(25);
    expect(data.sections).toHaveLength(5);
  });
  it('class averages exist for marked work but reveal no single mark', () => {
    expect(data.averages.length).toBeGreaterThan(0);
    for (const a of data.averages) expect(a.marked).toBeGreaterThanOrEqual(3);
    expect(Object.keys(data.averages[0]).sort()).toEqual(['assessment_id', 'average', 'marked']);
  });
});

describe('section 11 numbers on the student pages', () => {
  it('dashboard / results: CGPA 3.71, 60 credits earned', () => {
    const o = overall(data.past, data.grading);
    expect(o.cgpa!.toFixed(2)).toBe('3.71');
    expect(o.creditsEarned).toBe(60);
    const terms = resultsByTerm(data.past, data.grading);
    expect(terms.at(-1)!.cgpa!.toFixed(2)).toBe('3.71');
    expect(terms.at(-1)!.creditsEarned).toBe(60);
  });
  it('attendance page: Database Systems 23/24 (95.8%), can miss 6 of 7', () => {
    const a = course('Database Systems').attendance;
    expect([a.present, a.held]).toEqual([23, 24]);
    expect(a.percent!.toFixed(1)).toBe('95.8');
    expect(a.forecast.kind).toBe('can-miss');
    expect(a.forecast.left).toBe(7);
    expect(a.forecast.kind === 'can-miss' && a.forecast.canMiss).toBe(6);
  });
  it('attendance page: Artificial Intelligence 17/24 (70.8%), must attend all 7', () => {
    const a = course('Artificial Intelligence').attendance;
    expect([a.present, a.held]).toEqual([17, 24]);
    expect(a.percent!.toFixed(1)).toBe('70.8');
    expect(a.forecast.left).toBe(7);
    expect(a.forecast.message).toMatch(/all 7/i);
  });
  it('course page: Database Systems marks so far 79.7%, grade B+', () => {
    const m = course('Database Systems').marks;
    expect(m.percent!.toFixed(1)).toBe('79.7');
    expect(m.grade!.grade).toBe('B+');
  });
  it('planner: keeping each course at its current % gives back the current grades', () => {
    const t = data.settings.current_term;
    const courses = data.sections.map((s) => {
      const c2 = course(s.course.title);
      return { sectionId: s.section_id, courseCode: s.course_code, title: s.course.title, creditHours: Number(s.course.credit_hours), items: c2.items, pct: c2.marks.percent ?? 0, grade: c2.marks.grade };
    });
    const r = plan(courses, Object.fromEntries(courses.map((x) => [x.sectionId, x.pct])), data.past, data.grading, t);
    for (const row of r.rows) {
      const want = courses.find((x) => x.sectionId === row.sectionId)!;
      expect(row.predictedPercent).toBeCloseTo(want.pct, 6);
      expect(row.grade.grade).toBe(want.grade!.grade);
    }
    expect(r.semesterGpa).not.toBeNull();
    // 100% on everything left can never give a lower grade than 0%
    const hi = plan(courses, Object.fromEntries(courses.map((x) => [x.sectionId, 100])), data.past, data.grading, t);
    const lo = plan(courses, Object.fromEntries(courses.map((x) => [x.sectionId, 0])), data.past, data.grading, t);
    expect(hi.semesterGpa!).toBeGreaterThanOrEqual(lo.semesterGpa!);
    expect(hi.cgpa!).toBeGreaterThanOrEqual(lo.cgpa!);
  });
});

describe('student permissions used by the pages', () => {
  it('class averages are refused for a class she is not in', async () => {
    const rows = await as(c, IDS.student, (q) => q(`select * from class_averages('CS313-IT5A')`));
    expect(rows).toHaveLength(0);
  });
  it('signed-out visitors cannot call class averages', async () => {
    await expect(as(c, null, (q) => q(`select * from class_averages('CS311-CS5A')`))).rejects.toThrow(/permission denied/);
  });
  it('she can send a request for herself but not for another student', async () => {
    await as(c, IDS.student, async (q) => {
      await q(`insert into requests (reg_no, type, details) values ('BSCS-F24-001', 'certificate', 'Enrolment certificate please')`);
      await expect(q(`insert into requests (reg_no, type, details) values ('BSCS-F24-002', 'certificate', 'Pretending to be someone else')`)).rejects.toThrow(/row-level security/);
    });
  });
  it('she cannot approve her own request', async () => {
    await as(c, IDS.student, async (q) => {
      const [r] = await q(`insert into requests (reg_no, type, details) values ('BSCS-F24-001', 'leave', 'Leave for two days') returning id`);
      const changed = await q(`update requests set status = 'approved' where id = $1 returning id`, [r.id]);
      expect(changed).toHaveLength(0); // row level security: no update allowed, so nothing changes
      const [after] = await q('select status from requests where id = $1', [r.id]);
      expect(after.status).toBe('pending');
    });
  });
});
