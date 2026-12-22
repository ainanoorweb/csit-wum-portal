// Portal calculations (section 5). Pure functions: limits always come in from
// the Settings and Grading tables, nothing is hard-coded here.

export type Settings = Record<string, string | number | null | undefined>;
export type GradeRow = { grade: string; min_percent: number; points: number };
export type AttendanceStatus = 'P' | 'A' | 'L';

const yes = (v: unknown) => String(v ?? '').trim().toLowerCase() === 'yes';
const num = (v: unknown, name: string) => {
  const n = Number(v);
  if (v == null || v === '' || !Number.isFinite(n)) throw new Error(`Setting "${name}" is missing or not a number`);
  return n;
};
const round = (n: number, dp: number) => Math.round(n * 10 ** dp) / 10 ** dp;

// 1. Attendance %
export function attendance(statuses: AttendanceStatus[], settings: Settings) {
  const leaveCounts = yes(settings.leave_counts_as_present);
  const held = statuses.length;
  const present = statuses.filter((s) => s === 'P' || (leaveCounts && s === 'L')).length;
  return { present, held, percent: held ? (present / held) * 100 : null };
}

// 2. Attendance forecast
export type Forecast =
  | { kind: 'cannot'; planned: number; left: number; needed: number; message: string }
  | { kind: 'safe'; planned: number; left: number; needed: number; canMiss: number; message: string }
  | { kind: 'can-miss'; planned: number; left: number; needed: number; canMiss: number; message: string };

export function forecast(present: number, held: number, plannedClasses: number, settings: Settings): Forecast {
  const min = num(settings.min_attendance_percent, 'min_attendance_percent');
  const planned = Math.max(plannedClasses, held);
  const left = planned - held;
  const needed = Math.ceil((planned * min) / 100) - present;
  if (needed > left) return { kind: 'cannot', planned, left, needed, message: 'Cannot reach the minimum' };
  if (needed <= 0) return { kind: 'safe', planned, left, needed, canMiss: left, message: 'Already safe' };
  const canMiss = left - needed;
  return {
    kind: 'can-miss', planned, left, needed, canMiss,
    message: canMiss === 0
      ? `Attend all ${left} remaining classes to reach ${min}%`
      : `You can miss ${canMiss} of the ${left} remaining classes`,
  };
}

// 3. Marks so far % (unmarked assessments are left out, not counted as zero)
export type AssessmentMark = { total_marks: number; weightage: number; obtained: number | null | undefined };

export function marksSoFar(items: AssessmentMark[]) {
  const marked = items.filter((i) => i.obtained != null);
  const weight = marked.reduce((s, i) => s + Number(i.weightage), 0);
  if (!weight) return { percent: null, earned: 0, markedWeight: 0 };
  const earned = marked.reduce((s, i) => s + (Number(i.obtained) / Number(i.total_marks)) * Number(i.weightage), 0);
  return { percent: (earned / weight) * 100, earned, markedWeight: weight };
}

// 4. Grade: the row with the highest min_percent that the percentage reaches
export function gradeFor(percent: number, grading: GradeRow[]): GradeRow {
  const rows = [...grading].sort((a, b) => Number(b.min_percent) - Number(a.min_percent));
  const hit = rows.find((g) => percent >= Number(g.min_percent));
  if (!hit) throw new Error(`No grade in the Grading table covers ${percent}%`);
  return hit;
}

// 5. GPA
export type GradedCourse = { grade: string; credit_hours: number };

export function gpa(courses: GradedCourse[], grading: GradeRow[]) {
  const pts = new Map(grading.map((g) => [g.grade, Number(g.points)]));
  let q = 0, ch = 0;
  for (const c of courses) {
    const p = pts.get(c.grade);
    if (p == null) throw new Error(`Grade "${c.grade}" is not in the Grading table`);
    q += p * Number(c.credit_hours);
    ch += Number(c.credit_hours);
  }
  return { gpa: ch ? q / ch : null, creditHours: ch };
}

// Term names like "Spring 2025" / "Fall 2025" sort by year, then season
// (plain text sorting would put "Fall 2025" before "Spring 2025").
const SEASONS = ['spring', 'summer', 'fall'];
export function termOrder(term: string) {
  const m = /^(\w+)\s+(\d{4})$/.exec(term.trim());
  if (!m) throw new Error(`Term "${term}" should look like "Fall 2025"`);
  const s = SEASONS.indexOf(m[1].toLowerCase());
  if (s < 0) throw new Error(`Unknown season in term "${term}"`);
  return Number(m[2]) * 10 + s;
}

// 6. CGPA: across all past results, only the latest attempt of a repeated course
export type PastResult = { term: string; course_code: string; grade: string; credit_hours: number };

export function latestAttempts(results: PastResult[]) {
  const latest = new Map<string, PastResult>();
  for (const r of results) {
    const cur = latest.get(r.course_code);
    if (!cur || termOrder(r.term) > termOrder(cur.term)) latest.set(r.course_code, r);
  }
  return [...latest.values()];
}

export function cgpa(results: PastResult[], grading: GradeRow[]) {
  const latest = latestAttempts(results);
  const failing = new Set(grading.filter((g) => Number(g.points) === 0).map((g) => g.grade));
  const { gpa: value, creditHours } = gpa(latest, grading);
  const creditsEarned = latest.filter((r) => !failing.has(r.grade)).reduce((s, r) => s + Number(r.credit_hours), 0);
  return { cgpa: value, creditHoursAttempted: creditHours, creditsEarned };
}

// 7. GPA planner: predicted final % = marks already earned + expected % on the remaining weight
export function predictFinal(items: AssessmentMark[], expectedPercentOnRest: number) {
  const totalWeight = items.reduce((s, i) => s + Number(i.weightage), 0);
  const { earned, markedWeight } = marksSoFar(items);
  const remaining = Math.max(totalWeight - markedWeight, 0);
  const predicted = earned + (remaining * expectedPercentOnRest) / 100;
  return { predicted, earned, remainingWeight: remaining, totalWeight };
}

// % needed on the remaining weight to finish with at least `targetPercent` (null = impossible)
export function neededOnRest(items: AssessmentMark[], targetPercent: number) {
  const { earned, remainingWeight } = predictFinal(items, 0);
  if (remainingWeight === 0) return earned >= targetPercent ? 0 : null;
  const need = ((targetPercent - earned) / remainingWeight) * 100;
  return need > 100 ? null : Math.max(need, 0);
}

// 8. Today: demo_today if filled in, otherwise the real date in Asia/Karachi
export function today(settings: Settings, now = new Date()): string {
  const demo = String(settings.demo_today ?? '').trim();
  if (demo) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(demo)) throw new Error('demo_today must be YYYY-MM-DD');
    return demo;
  }
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Karachi', year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
}

export const fmt = { pct: (n: number | null, dp = 1) => (n == null ? '-' : `${round(n, dp)}%`), round };
