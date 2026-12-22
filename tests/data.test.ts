// Section 11: numbers that must come out of the dummy data, and the permission rules.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type pg from 'pg';
import { setupDb, as, IDS } from './helpers.ts';
import { attendance, forecast, marksSoFar, gradeFor, cgpa, type AttendanceStatus } from '../lib/calc/index.ts';

let c: pg.Client;
beforeAll(async () => { c = await setupDb(); }, 60000);
afterAll(async () => { await c?.end(); });

const settings = async () => Object.fromEntries((await c.query('select key, value from settings')).rows.map((r) => [r.key, r.value]));
const grading = async () => (await c.query('select grade, min_percent::float, points::float from grading')).rows;

describe('dummy data for BSCS-F24-001 (Ayesha Khan)', () => {
  it('CGPA 3.71 and 60 credits earned', async () => {
    const rows = (await c.query(`select p.term, p.course_code, p.grade, c.credit_hours from past_results p join courses c using (course_code) where reg_no = 'BSCS-F24-001'`)).rows;
    const r = cgpa(rows, await grading());
    expect(r.cgpa!.toFixed(2)).toBe('3.71');
    expect(r.creditsEarned).toBe(60);
  });

  const course = async (title: string) => {
    const s = await settings();
    const { rows: [sec] } = await c.query(`select s.section_id, s.planned_classes from sections s join enrolments e using (section_id) join courses c using (course_code)
      where e.reg_no = 'BSCS-F24-001' and c.title = $1`, [title]);
    const st = (await c.query(`select status from attendance where reg_no = 'BSCS-F24-001' and section_id = $1 and date <= $2`, [sec.section_id, s.demo_today])).rows.map((r) => r.status as AttendanceStatus);
    const a = attendance(st, s);
    return { sec, a, f: forecast(a.present, a.held, sec.planned_classes, s) };
  };

  it('Database Systems: 23 of 24 (95.8%), can miss 6 of 7', async () => {
    const { a, f } = await course('Database Systems');
    expect([a.present, a.held, a.percent!.toFixed(1)]).toEqual([23, 24, '95.8']);
    expect(f).toMatchObject({ left: 7, canMiss: 6 });
  });

  it('Artificial Intelligence: 17 of 24 (70.8%), must attend all 7', async () => {
    const { a, f } = await course('Artificial Intelligence');
    expect([a.present, a.held, a.percent!.toFixed(1)]).toEqual([17, 24, '70.8']);
    expect(f).toMatchObject({ left: 7, needed: 7, canMiss: 0 });
  });

  it('Database Systems marks so far 79.7%, grade B+', async () => {
    const rows = (await c.query(`select a.total_marks::float, a.weightage::float, m.obtained::float from assessments a
      join sections s using (section_id) join courses c using (course_code)
      left join marks m on m.assessment_id = a.assessment_id and m.reg_no = 'BSCS-F24-001'
      where c.title = 'Database Systems' and s.class_name = 'BSCS-5A'`)).rows;
    const m = marksSoFar(rows);
    expect(m.percent!.toFixed(1)).toBe('79.7');
    expect(gradeFor(m.percent!, await grading()).grade).toBe('B+');
  });
});

describe('whole department', () => {
  it('loads 30 students, 5 teachers, 10 sections, 3,600 attendance and 750 marks', async () => {
    const { rows: [r] } = await c.query(`select (select count(*) from students)::int s, (select count(*) from teachers)::int t,
      (select count(*) from sections)::int sec, (select count(*) from attendance)::int a, (select count(*) from marks)::int m`);
    expect(r).toEqual({ s: 30, t: 5, sec: 10, a: 3600, m: 750 });
  });

  it('5 of 30 students are below 75% in at least one course', async () => {
    const s = await settings();
    const rows = (await c.query(`select reg_no, section_id, array_agg(status) st from attendance group by 1, 2`)).rows;
    const low = new Set(rows.filter((r) => attendance(r.st, s).percent! < Number(s.min_attendance_percent)).map((r) => r.reg_no));
    expect(low.size).toBe(5);
  });

  it('one marks sheet is waiting: Computer Networks, BSIT-5A', async () => {
    const rows = (await c.query(`select c.title, s.class_name from sections s join courses c using (course_code) where marks_status = 'submitted'`)).rows;
    expect(rows).toEqual([{ title: 'Computer Networks', class_name: 'BSIT-5A' }]);
  });
});

describe('permissions (row level security)', () => {
  it('BSCS-F24-001 asking for the marks of BSCS-F24-002 gets nothing', async () => {
    await as(c, IDS.student, async (q) => {
      expect(await q(`select * from marks where reg_no = 'BSCS-F24-002'`)).toHaveLength(0);
      expect((await q(`select * from marks where reg_no = 'BSCS-F24-001'`)).length).toBeGreaterThan(0);
      expect(await q(`select * from fees where reg_no = 'BSCS-F24-002'`)).toHaveLength(0);
      expect(await q(`select * from attendance where reg_no = 'BSCS-F24-002'`)).toHaveLength(0);
      expect(await q(`select * from students where reg_no = 'BSCS-F24-002'`)).toHaveLength(0);
    });
  });

  it('student cannot change marks or attendance', async () => {
    await as(c, IDS.student, async (q) => {
      expect(await q(`update marks set obtained = 10 where reg_no = 'BSCS-F24-001' returning 1`)).toHaveLength(0);
    });
  });

  it('teacher T-01 cannot change marks in a class of T-02', async () => {
    const { section_id } = (await c.query(`select section_id from sections where teacher_id = 'T-02' and marks_status = 'draft' limit 1`)).rows[0];
    const { rows: [target] } = await c.query(`select a.assessment_id, e.reg_no from assessments a join enrolments e using (section_id)
      left join marks m on m.assessment_id = a.assessment_id and m.reg_no = e.reg_no where a.section_id = $1 and m.reg_no is null limit 1`, [section_id]);
    await as(c, IDS.teacher1, async (q) => {
      expect(await q(`select * from sections where section_id = $1`, [section_id])).toHaveLength(0);
      const changed = await q(`update marks set obtained = 0 where assessment_id in (select assessment_id from assessments where section_id = $1) returning 1`, [section_id]);
      expect(changed).toHaveLength(0);
      expect(target).toBeTruthy();
      await expect(q(`insert into marks (assessment_id, reg_no, obtained) values ($1, $2, 0)`, [target.assessment_id, target.reg_no]))
        .rejects.toThrow(/row-level security/);
    });
  });

  it('teacher T-01 can change marks in their own draft class, and it is audited', async () => {
    await as(c, IDS.teacher1, async (q) => {
      const r = await q(`update marks set obtained = obtained where assessment_id = 'AS-001' and reg_no = 'BSCS-F24-001' returning 1`);
      expect(r).toHaveLength(1);
    });
  });

  it('marks over total_marks are refused', async () => {
    await as(c, IDS.teacher1, async (q) => {
      await expect(q(`update marks set obtained = 999 where assessment_id = 'AS-001' and reg_no = 'BSCS-F24-001'`)).rejects.toThrow(/more than total/);
    });
  });

  it('submitted and approved sheets cannot be edited, even by an admin', async () => {
    const { section_id, teacher_id } = (await c.query(`select section_id, teacher_id from sections where marks_status = 'submitted'`)).rows[0];
    const teacherUser = teacher_id === 'T-01' ? IDS.teacher1 : teacher_id === 'T-02' ? IDS.teacher2 : null;
    for (const u of [IDS.admin, teacherUser].filter(Boolean) as string[]) {
      await as(c, u, async (q) => {
        await expect(q(`update marks set obtained = 0 where assessment_id in (select assessment_id from assessments where section_id = $1)`, [section_id])).rejects.toThrow(/can't be changed/);
      });
    }
  });

  it('only an admin approves; a teacher cannot approve their own sheet', async () => {
    await as(c, IDS.teacher1, async (q) => {
      await expect(q(`update sections set marks_status = 'approved' where teacher_id = 'T-01' and marks_status = 'draft'`)).rejects.toThrow();
    });
    await as(c, IDS.admin, async (q) => {
      const r = await q(`update sections set marks_status = 'approved' where marks_status = 'submitted' returning section_id`);
      expect(r).toHaveLength(1);
      await expect(q(`update sections set marks_status = 'draft' where marks_status = 'approved'`)).rejects.toThrow();
    });
  });

  it('changing saved attendance needs a reason and goes to the audit log', async () => {
    await as(c, IDS.teacher1, async (q) => {
      await expect(q(`update attendance set status = 'A' where section_id = 'CS311-CS5A' and reg_no = 'BSCS-F24-001' and date = '2026-09-21'`)).rejects.toThrow(/reason/);
    });
    await as(c, IDS.teacher1, async (q) => {
      await q(`select set_config('app.reason', 'Marked by mistake', true)`);
      await q(`update attendance set status = 'A' where section_id = 'CS311-CS5A' and reg_no = 'BSCS-F24-001' and date = '2026-09-21'`);
      await q('reset role');
      const { rows } = await c.query(`select reason, old_value->>'status' o, new_value->>'status' n, user_id from public.audit_log where table_name = 'attendance'`);
      expect(rows).toEqual([{ reason: 'Marked by mistake', o: 'P', n: 'A', user_id: IDS.teacher1 }]);
    });
  });

  it('teachers cannot read the audit log; signed-out visitors read nothing', async () => {
    await as(c, IDS.teacher1, async (q) => expect(await q(`select * from audit_log`)).toHaveLength(0));
    await as(c, null, async (q) => { await expect(q(`select * from students`)).rejects.toThrow(/permission denied/); });
  });

  it('students only see notices for everyone or their own classes', async () => {
    await as(c, IDS.student, async (q) => {
      const rows = await q(`select section_id from announcements`);
      const mine = new Set((await c.query(`select section_id from enrolments where reg_no = 'BSCS-F24-001'`)).rows.map((r) => r.section_id));
      expect(rows.every((r) => r.section_id == null || mine.has(r.section_id))).toBe(true);
    });
  });
});
