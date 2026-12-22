// Turns a student's raw rows into per-course numbers, using only the tested calc functions.
// Pure (no database), so it is tested directly with the dummy data.
import {
  attendance, forecast, marksSoFar, gradeFor, gpa, cgpa, predictFinal, neededOnRest, termOrder,
  type AttendanceStatus, type GradeRow, type Settings, type PastResult,
} from '@/lib/calc/index.ts';

export type SectionRow = {
  section_id: string; course_code: string; class_name: string; term: string; planned_classes: number; marks_status: string;
  course: { title: string; credit_hours: number };
  teacher: { employee_id: string; name: string; email: string; designation: string; office: string | null; office_hours: string | null };
};
export type AssessmentRow = { assessment_id: string; section_id: string; type: string; title: string; total_marks: number; weightage: number; due_date: string; status: string };
export type MarkRow = { assessment_id: string; obtained: number; remarks: string | null };
export type AttendanceRow = { section_id: string; date: string; status: AttendanceStatus };
export type AverageRow = { assessment_id: string; average: number; marked: number };

export type CourseSummary = ReturnType<typeof summariseCourse>;

export function summariseCourse(
  sec: SectionRow, assessments: AssessmentRow[], marks: Map<string, MarkRow>, att: AttendanceRow[],
  averages: Map<string, AverageRow>, settings: Settings, grading: GradeRow[], today: string,
) {
  const held = att.filter((a) => a.section_id === sec.section_id && a.date <= today).sort((a, b) => a.date.localeCompare(b.date));
  const a = attendance(held.map((h) => h.status), settings);
  const f = forecast(a.present, a.held, sec.planned_classes, settings);
  const items = assessments.filter((x) => x.section_id === sec.section_id).sort((x, y) => x.due_date.localeCompare(y.due_date))
    .map((x) => {
      const m = marks.get(x.assessment_id);
      const avg = averages.get(x.assessment_id);
      return { ...x, total_marks: Number(x.total_marks), weightage: Number(x.weightage), obtained: m ? Number(m.obtained) : null,
        remarks: m?.remarks ?? null, classAverage: avg ? Number(avg.average) : null };
    });
  const so = marksSoFar(items);
  const grade = so.percent == null ? null : gradeFor(so.percent, grading);
  const totalWeight = items.reduce((s, i) => s + i.weightage, 0);
  return {
    section: sec,
    attendance: { ...a, forecast: f, missed: held.filter((h) => h.status === 'A').map((h) => h.date), leave: held.filter((h) => h.status === 'L').map((h) => h.date) },
    items, totalWeight,
    marks: { percent: so.percent, earned: so.earned, markedWeight: so.markedWeight, grade },
  };
}

export type PastRow = { term: string; course_code: string; grade: string; course: { title: string; credit_hours: number } };

// Term-by-term results with GPA and running CGPA
export function resultsByTerm(rows: PastRow[], grading: GradeRow[]) {
  const terms = [...new Set(rows.map((r) => r.term))].sort((a, b) => termOrder(a) - termOrder(b));
  const flat: PastResult[] = rows.map((r) => ({ term: r.term, course_code: r.course_code, grade: r.grade, credit_hours: Number(r.course.credit_hours) }));
  return terms.map((term) => {
    const inTerm = rows.filter((r) => r.term === term).sort((a, b) => a.course_code.localeCompare(b.course_code));
    const upTo = flat.filter((r) => termOrder(r.term) <= termOrder(term));
    const g = gpa(inTerm.map((r) => ({ grade: r.grade, credit_hours: Number(r.course.credit_hours) })), grading);
    const c = cgpa(upTo, grading);
    return { term, courses: inTerm, gpa: g.gpa, creditHours: g.creditHours, cgpa: c.cgpa, creditsEarned: c.creditsEarned };
  });
}

export function overall(rows: PastRow[], grading: GradeRow[]) {
  return cgpa(rows.map((r) => ({ term: r.term, course_code: r.course_code, grade: r.grade, credit_hours: Number(r.course.credit_hours) })), grading);
}

// GPA planner: predicted grade for each course from the expected % on what is left,
// semester GPA, CGPA including this semester, and the % needed for A, B and C.
export type PlannerCourse = { sectionId: string; courseCode: string; title: string; creditHours: number; items: { total_marks: number; weightage: number; obtained: number | null }[] };

export function plan(courses: PlannerCourse[], expected: Record<string, number>, past: PastRow[], grading: GradeRow[], term: string) {
  const rows = courses.map((c) => {
    const p = predictFinal(c.items, expected[c.sectionId] ?? 0);
    const pct = p.totalWeight ? (p.predicted / p.totalWeight) * 100 : 0;
    const g = gradeFor(pct, grading);
    const targets = ['A', 'B', 'C'].map((name) => {
      const row = grading.find((x) => x.grade === name);
      if (!row) return { grade: name, needed: null as number | null, possible: false };
      const n = neededOnRest(c.items, Number(row.min_percent) * (p.totalWeight / 100));
      return { grade: name, needed: n, possible: n != null };
    });
    return { ...c, predictedPercent: pct, earned: p.earned, remainingWeight: p.remainingWeight, totalWeight: p.totalWeight, grade: g, targets };
  });
  const semester = gpa(rows.map((r) => ({ grade: r.grade.grade, credit_hours: r.creditHours })), grading);
  const all: PastResult[] = [
    ...past.map((r) => ({ term: r.term, course_code: r.course_code, grade: r.grade, credit_hours: Number(r.course.credit_hours) })),
    ...rows.map((r) => ({ term, course_code: r.courseCode, grade: r.grade.grade, credit_hours: r.creditHours })),
  ];
  return { rows, semesterGpa: semester.gpa, cgpa: cgpa(all, grading).cgpa };
}
