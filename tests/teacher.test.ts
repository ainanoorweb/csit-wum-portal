// Phase 4: database rules behind the teacher pages, run as T-01 (Dr. Sana Mahmood) and T-02.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type pg from 'pg';
import { setupDb, as, IDS } from './helpers.ts';

let c: pg.Client;
beforeAll(async () => { c = await setupDb(); }, 60000);
afterAll(async () => { await c?.end(); });

const roster = async (sec: string) => (await c.query('select reg_no from enrolments where section_id = $1 order by reg_no', [sec])).rows.map((r) => r.reg_no as string);
const rows = (regs: string[], absent: string[] = [], leave: string[] = []) =>
  JSON.stringify(regs.map((r) => ({ reg_no: r, status: absent.includes(r) ? 'A' : leave.includes(r) ? 'L' : 'P' })));

describe('marking attendance', () => {
  it('T-01 saves a new date for her class in one go, and it is logged', async () => {
    const regs = await roster('CS311-CS5A');
    await as(c, IDS.teacher1, async (q) => {
      const [r] = await q(`select save_attendance('CS311-CS5A', '2026-12-22', $1) n`, [rows(regs, [regs[0]], [regs[1]])]);
      expect(r.n).toBe(regs.length);
      const saved = await q(`select status, count(*)::int n from attendance where section_id = 'CS311-CS5A' and date = '2026-12-22' group by 1 order by 1`);
      expect(saved).toEqual([{ status: 'A', n: 1 }, { status: 'L', n: 1 }, { status: 'P', n: regs.length - 2 }]);
      const log = await q(`select count(*)::int n from audit_log where table_name = 'attendance' and record->>'date' = '2026-12-22'`);
      expect(log[0].n).toBe(regs.length);
    });
  });
  it('changing a saved date needs a reason, and the reason is logged', async () => {
    const regs = await roster('CS311-CS5A');
    await as(c, IDS.teacher1, async (q) => {
      await expect(q(`select save_attendance('CS311-CS5A', '2026-12-21', $1)`, [rows(regs)])).rejects.toThrow(/needs a reason/);
    });
    await as(c, IDS.teacher1, async (q) => {
      const before = await q(`select reg_no, status from attendance where section_id = 'CS311-CS5A' and date = '2026-12-21' order by reg_no`);
      const absent = before.filter((b) => b.status === 'A').map((b) => b.reg_no);
      const flip = before.find((b) => b.status === 'P')!.reg_no;
      const [r] = await q(`select save_attendance('CS311-CS5A', '2026-12-21', $1, 'Marked absent by mistake') n`,
        [rows(regs, [...absent, flip], before.filter((b) => b.status === 'L').map((b) => b.reg_no))]);
      expect(r.n).toBe(1); // only the one changed record is written
      const [log] = await q(`select reason, old_value->>'status' o, new_value->>'status' nw from audit_log where table_name = 'attendance' and record->>'reg_no' = $1 and record->>'date' = '2026-12-21'`, [flip]);
      expect(log).toEqual({ reason: 'Marked absent by mistake', o: 'P', nw: 'A' });
    });
  });
  it('the whole class must be in the list', async () => {
    const regs = await roster('CS311-CS5A');
    await as(c, IDS.teacher1, async (q) => {
      await expect(q(`select save_attendance('CS311-CS5A', '2026-12-22', $1)`, [rows(regs.slice(1))])).rejects.toThrow(/doesn't match/);
    });
    await as(c, IDS.teacher1, async (q) => {
      await expect(q(`select save_attendance('CS311-CS5A', '2026-12-22', $1)`, [rows([...regs, 'BSIT-F24-001'])])).rejects.toThrow(/doesn't match/);
    });
  });
  it('no future dates, and not in another teacher\'s class', async () => {
    const regs = await roster('CS311-CS5A');
    await as(c, IDS.teacher1, async (q) => {
      await expect(q(`select save_attendance('CS311-CS5A', '2026-12-23', $1)`, [rows(regs)])).rejects.toThrow(/future/);
    });
    await as(c, IDS.teacher1, async (q) => {
      await expect(q(`select save_attendance('CS312-CS5A', '2026-12-22', $1)`, [rows(await roster('CS312-CS5A'))])).rejects.toThrow(/own classes/);
    });
    await as(c, IDS.teacher1, async (q) => {
      await expect(q(`insert into attendance (section_id, date, reg_no, status) values ('CS311-CS5A', '2027-01-05', $1, 'P')`, [regs[0]])).rejects.toThrow(/future/);
    });
  });
});

describe('entering marks', () => {
  it('T-01 enters marks for an open assessment; one bad mark and nothing is saved', async () => {
    await as(c, IDS.teacher1, async (q) => {
      const [a] = await q(`select assessment_id, total_marks::float t from assessments where section_id = 'CS311-CS5A' and status <> 'graded' order by due_date limit 1`);
      const regs = await q(`select reg_no from enrolments where section_id = 'CS311-CS5A' order by reg_no`);
      const good = regs.map((r, i) => ({ reg_no: r.reg_no, obtained: i % 3 === 0 ? null : Math.min(a.t, 5 + i) }));
      await expect(q(`select save_marks($1, $2)`, [a.assessment_id, JSON.stringify([...good.slice(1), { reg_no: regs[0].reg_no, obtained: a.t + 1 }])])).rejects.toThrow(/more than|total/i);
    });
    // nothing was saved (checked as the database owner, outside any test transaction)
    const [chk] = (await c.query(`select count(*)::int n from marks m join assessments a using (assessment_id) where a.section_id = 'CS311-CS5A' and a.status <> 'graded'`)).rows;
    expect(chk.n).toBe(0);
    await as(c, IDS.teacher1, async (q) => {
      const [a] = await q(`select assessment_id, total_marks::float t from assessments where section_id = 'CS311-CS5A' and status <> 'graded' order by due_date limit 1`);
      const regs = await q(`select reg_no from enrolments where section_id = 'CS311-CS5A' order by reg_no`);
      const good = regs.map((r, i) => ({ reg_no: r.reg_no, obtained: i % 3 === 0 ? null : Math.min(a.t, 5 + i) }));
      const [r] = await q(`select save_marks($1, $2) n`, [a.assessment_id, JSON.stringify(good)]);
      expect(r.n).toBe(good.filter((g) => g.obtained != null).length);
      // saving the same again changes nothing
      const [again] = await q(`select save_marks($1, $2) n`, [a.assessment_id, JSON.stringify(good)]);
      expect(again.n).toBe(0);
    });
  });
  it('changing an existing mark keeps the reason in the change log, which T-01 can read', async () => {
    await as(c, IDS.teacher1, async (q) => {
      const [m] = await q(`select m.assessment_id, m.reg_no, m.obtained::float o from marks m join assessments a using (assessment_id) where a.section_id = 'CS311-CS5A' and m.obtained >= 1 limit 1`);
      await q(`select save_marks($1, $2, 'Recount of question 2')`, [m.assessment_id, JSON.stringify([{ reg_no: m.reg_no, obtained: m.o - 1 }])]);
      const [log] = await q(`select reason, (old_value->>'obtained')::float o, (new_value->>'obtained')::float nw from audit_log where table_name = 'marks' and record->>'assessment_id' = $1 and record->>'reg_no' = $2`, [m.assessment_id, m.reg_no]);
      expect(log).toEqual({ reason: 'Recount of question 2', o: m.o, nw: m.o - 1 });
    });
  });
  it('section 11: T-01 changing marks in a T-02 class is refused', async () => {
    const [a] = (await c.query(`select assessment_id from assessments where section_id = 'CS312-CS5A' limit 1`)).rows;
    await as(c, IDS.teacher1, async (q) => {
      await expect(q(`select save_marks($1, $2)`, [a.assessment_id, JSON.stringify([{ reg_no: 'BSCS-F24-001', obtained: 1 }])])).rejects.toThrow(/own classes/);
    });
  });
  it('the submitted Computer Networks BSIT-5A sheet refuses changes through save_marks, even from the HOD', async () => {
    const [a] = (await c.query(`select m.assessment_id, m.reg_no from marks m join assessments x using (assessment_id) where x.section_id = 'CS313-IT5A' limit 1`)).rows;
    await as(c, IDS.admin, async (q) => {
      await expect(q(`select save_marks($1, $2)`, [a.assessment_id, JSON.stringify([{ reg_no: a.reg_no, obtained: 0 }])])).rejects.toThrow(/submitted/);
    });
  });
  it('T-01 cannot read T-02\'s change log', async () => {
    await as(c, IDS.teacher2, async (q) => {
      const [a] = await q(`select assessment_id, reg_no, obtained::float o from marks m join assessments using (assessment_id) where section_id = 'CS312-CS5A' limit 1`);
      await q(`select save_marks($1, $2, 'T-02 fix')`, [a.assessment_id, JSON.stringify([{ reg_no: a.reg_no, obtained: Math.max(0, a.o - 1) }])]);
      const seen = await q(`select count(*)::int n from audit_log where reason = 'T-02 fix'`);
      expect(seen[0].n).toBe(1);
      await q(`select set_config('request.jwt.claims', $1, true)`, [JSON.stringify({ sub: IDS.teacher1 })]);
      const hidden = await q(`select count(*)::int n from audit_log where reason = 'T-02 fix'`);
      expect(hidden[0].n).toBe(0);
    });
  });
});

describe('assessments, notices, submitting the sheet', () => {
  it('new assessments and notices get the next id automatically', async () => {
    await as(c, IDS.teacher1, async (q) => {
      const [a] = await q(`insert into assessments (section_id, type, title, total_marks, weightage, due_date) values ('CS311-CS5A', 'Quiz', 'Surprise quiz', 10, 2, '2027-01-08') returning assessment_id`);
      expect(a.assessment_id).toMatch(/^AS-\d{3,}$/);
      const [n] = await q(`insert into announcements (date, title, message, section_id, posted_by) values ('2026-12-22', 'Room change', 'Class moves to C-102 tomorrow.', 'CS311-CS5A', 'T-01') returning id`);
      expect(n.id).toMatch(/^AN-\d{2,}$/);
    });
  });
  it('T-01 cannot post a notice to a T-02 class or as someone else', async () => {
    await as(c, IDS.teacher1, async (q) => {
      await expect(q(`insert into announcements (date, title, message, section_id, posted_by) values ('2026-12-22', 'x', 'y', 'CS312-CS5A', 'T-01')`)).rejects.toThrow(/row-level security/);
    });
    await as(c, IDS.teacher1, async (q) => {
      await expect(q(`insert into announcements (date, title, message, section_id, posted_by) values ('2026-12-22', 'x', 'y', 'CS311-CS5A', 'T-02')`)).rejects.toThrow(/row-level security/);
    });
    await as(c, IDS.teacher1, async (q) => {
      await expect(q(`insert into announcements (date, title, message, section_id, posted_by) values ('2026-12-22', 'x', 'y', null, 'T-01')`)).rejects.toThrow(/row-level security/);
    });
  });
  it('T-01 submits her sheet; after that marks are locked and she cannot approve it', async () => {
    await as(c, IDS.teacher1, async (q) => {
      await q(`update sections set marks_status = 'submitted' where section_id = 'CS311-IT5A'`);
      const [a] = await q(`select assessment_id, reg_no from marks join assessments using (assessment_id) where section_id = 'CS311-IT5A' limit 1`);
      await expect(q(`select save_marks($1, $2)`, [a.assessment_id, JSON.stringify([{ reg_no: a.reg_no, obtained: 0 }])])).rejects.toThrow(/submitted/);
    });
    await as(c, IDS.teacher1, async (q) => {
      await q(`update sections set marks_status = 'submitted' where section_id = 'CS311-IT5A'`);
      await expect(q(`update sections set marks_status = 'approved' where section_id = 'CS311-IT5A'`)).rejects.toThrow(/only submit/);
    });
  });
});

describe('advisees', () => {
  it('T-01 sees attendance counts for her 6 advisees only, across all their courses', async () => {
    const rowsSeen = await as(c, IDS.teacher1, (q) => q('select * from advisee_attendance()'));
    const advisees = (await c.query(`select reg_no from students where advisor_id = 'T-01'`)).rows.map((r) => r.reg_no);
    expect(advisees).toHaveLength(6);
    expect(new Set(rowsSeen.map((r) => r.reg_no))).toEqual(new Set(advisees));
    for (const r of rowsSeen) expect(r.present + r.absent + r.on_leave).toBe(24);
  });
  it('a student gets nothing from advisee_attendance', async () => {
    expect(await as(c, IDS.student, (q) => q('select * from advisee_attendance()'))).toHaveLength(0);
  });
});

// ---------------------------------------------------------------- page logic
import { studentRow, attentionReasons, distribution, weightCheck, type Assessment, type Mark, type Att } from '../lib/teacher/summary.ts';
import { writeMarksSheet, readMarksSheet } from '../lib/teacher/marks-sheet.ts';
import ExcelJS from 'exceljs';

async function everything() {
  const q = async (sql: string) => (await c.query(sql)).rows;
  const settings = Object.fromEntries((await q('select key, value from settings')).map((r) => [r.key, r.value]));
  const grading = await q('select grade, min_percent::float, points::float from grading');
  const sections = await q('select section_id, planned_classes from sections');
  const assessments = (await q('select assessment_id, section_id, type, title, total_marks::float, weightage::float, due_date::text, status from assessments order by due_date')) as Assessment[];
  const marks = (await q('select assessment_id, reg_no, obtained::float, remarks from marks')) as Mark[];
  const att = (await q('select section_id, date::text, reg_no, status from attendance')) as Att[];
  const enr = await q('select e.section_id, s.reg_no, s.name from enrolments e join students s using (reg_no) order by s.reg_no');
  return { settings, grading, sections, assessments, marks, att, enr };
}

describe('teacher page logic with the dummy data', () => {
  it('section 11: 5 students are below 75% in at least one course (same rule as "Needs attention")', async () => {
    const d = await everything();
    const low = new Set<string>();
    for (const s of d.sections) {
      for (const e of d.enr.filter((x) => x.section_id === s.section_id)) {
        const r = studentRow(e, s.section_id, s.planned_classes, d.assessments, d.marks, d.att, d.settings, d.grading, d.settings.demo_today);
        if (attentionReasons(r, d.settings).some((x) => x.startsWith('Attendance'))) low.add(e.reg_no);
      }
    }
    expect(low.size).toBe(5);
  });
  it("Ayesha shows up in Dr. Usman Tariq's AI class as needing attention, not in Database Systems", async () => {
    const d = await everything();
    const row = (sec: string) => studentRow({ reg_no: 'BSCS-F24-001', name: 'Ayesha Khan' }, sec, d.sections.find((s) => s.section_id === sec).planned_classes, d.assessments, d.marks, d.att, d.settings, d.grading, d.settings.demo_today);
    const ai = d.sections.find((s) => s.section_id.endsWith('CS5A') && d.enr.some((e) => e.section_id === s.section_id && e.reg_no === 'BSCS-F24-001') && Math.round(row(s.section_id).attendance.percent! * 10) === 708);
    expect(ai).toBeTruthy();
    expect(attentionReasons(row(ai.section_id), d.settings)[0]).toMatch(/^Attendance 70\.8% \(below 75%\)\. Attend all 7 remaining/);
    expect(attentionReasons(row('CS311-CS5A'), d.settings)).toEqual([]);
  });
  it('grade distribution counts every student with marks once; weights of each class add up to 100%', async () => {
    const d = await everything();
    for (const s of d.sections) {
      const rows = d.enr.filter((x) => x.section_id === s.section_id).map((e) => studentRow(e, s.section_id, s.planned_classes, d.assessments, d.marks, d.att, d.settings, d.grading, d.settings.demo_today));
      expect(distribution(rows, d.grading).reduce((n, x) => n + x.count, 0)).toBe(rows.length);
      expect(weightCheck(d.assessments.filter((a) => a.section_id === s.section_id))).toEqual({ total: 100, ok: true });
    }
  });
});

describe('gradebook Excel file', () => {
  const roster = [{ reg_no: 'BSCS-F24-001', name: 'Ayesha Khan' }, { reg_no: 'BSCS-F24-002', name: 'B' }];
  const asm: Assessment[] = [
    { assessment_id: 'AS-001', section_id: 'X', type: 'Quiz', title: 'Quiz 1', total_marks: 10, weightage: 5, due_date: '2026-10-01', status: 'graded' },
    { assessment_id: 'AS-002', section_id: 'X', type: 'Quiz', title: 'Quiz 2', total_marks: 10, weightage: 5, due_date: '2026-11-01', status: 'open' },
  ];
  const marks: Mark[] = [{ assessment_id: 'AS-001', reg_no: 'BSCS-F24-001', obtained: 8, remarks: null }];
  async function edit(fn: (ws: ExcelJS.Worksheet) => void) {
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load((await writeMarksSheet('T', roster, asm, marks)) as unknown as ArrayBuffer);
    fn(wb.worksheets[0]);
    return Buffer.from(await wb.xlsx.writeBuffer());
  }
  it('a file downloaded and uploaded unchanged changes nothing', async () => {
    const r = await readMarksSheet(await writeMarksSheet('T', roster, asm, marks), roster, asm, marks);
    expect(r).toEqual({ problems: [], changes: [] });
  });
  it('new and changed marks are picked up; empty cells are left alone', async () => {
    const buf = await edit((ws) => { ws.getCell('C4').value = 9; ws.getCell('D5').value = 7.5; });
    const r = await readMarksSheet(buf, roster, asm, marks);
    expect(r.problems).toEqual([]);
    expect(r.changes).toEqual([{ assessment_id: 'AS-001', reg_no: 'BSCS-F24-001', obtained: 9 }, { assessment_id: 'AS-002', reg_no: 'BSCS-F24-002', obtained: 7.5 }]);
  });
  it('bad files are refused with row numbers', async () => {
    const buf = await edit((ws) => { ws.getCell('C4').value = 11; ws.getCell('D4').value = 'abc'; ws.addRow(['BSIT-F24-009', 'Not in class', 5]); });
    const r = await readMarksSheet(buf, roster, asm, marks);
    expect(r.problems.map((p) => p.problem)).toEqual([
      'BSCS-F24-001, Quiz 1: 11 is more than the total of 10.',
      'BSCS-F24-001, Quiz 2: "abc" is not a mark.',
      'BSIT-F24-009 is not in this class.',
    ]);
    expect((await readMarksSheet(Buffer.from('not excel'), roster, asm, marks)).problems[0].problem).toMatch(/isn't an Excel/);
    expect((await readMarksSheet(Buffer.alloc(1024 * 1024 + 1), roster, asm, marks)).problems[0].problem).toMatch(/1 MB/);
  });
});
