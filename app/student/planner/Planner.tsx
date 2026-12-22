'use client';
import { useMemo, useState } from 'react';
import { plan, type PlannerCourse, type PastRow } from '@/lib/student/summary.ts';
import type { GradeRow } from '@/lib/calc/index.ts';

type Course = PlannerCourse & { start: number };

export function Planner({ courses, past, grading, term }: { courses: Course[]; past: PastRow[]; grading: GradeRow[]; term: string }) {
  const [expected, setExpected] = useState<Record<string, number>>(() => Object.fromEntries(courses.map((c) => [c.sectionId, c.start])));
  const r = useMemo(() => plan(courses, expected, past, grading, term), [courses, expected, past, grading, term]);
  const reset = () => setExpected(Object.fromEntries(courses.map((c) => [c.sectionId, c.start])));

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_20rem] lg:items-start">
      <ul className="grid gap-4">
        {r.rows.map((c) => (
          <li key={c.sectionId} className="card">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0"><h2 className="font-bold">{c.title}</h2>
                <p className="text-sm text-muted">{c.creditHours} credit hours · earned {Math.round(c.earned * 10) / 10} of {c.totalWeight - c.remainingWeight}% marked · {c.remainingWeight}% still to come</p></div>
              <span className="text-right"><span className="block font-display text-4xl text-blue">{c.grade.grade}</span>
                <small className="tabular-nums text-muted">{Math.round(c.predictedPercent * 10) / 10}%</small></span>
            </div>
            <label className="mt-4 block text-sm font-semibold" htmlFor={`s-${c.sectionId}`}>
              Expected on the rest: <span className="tabular-nums">{expected[c.sectionId]}%</span>
            </label>
            <input id={`s-${c.sectionId}`} type="range" min={0} max={100} step={1} value={expected[c.sectionId]}
              disabled={c.remainingWeight === 0}
              onChange={(e) => setExpected((x) => ({ ...x, [c.sectionId]: Number(e.target.value) }))}
              className="mt-2 w-full accent-blue" />
            <div className="mt-3 flex flex-wrap gap-2 text-sm">
              {c.targets.map((t) => (
                <span key={t.grade} className={`rounded-full px-3 py-1 ${t.possible ? 'bg-blue-tint text-blue-deep' : 'bg-sunk text-muted'}`}>
                  For {t.grade}: {t.needed == null ? 'not possible now' : t.needed === 0 ? 'already secured' : `${Math.ceil(t.needed)}% on the rest`}
                </span>
              ))}
            </div>
          </li>
        ))}
      </ul>
      <aside className="card grid gap-4 lg:sticky lg:top-24" aria-live="polite">
        <div><p className="text-sm font-semibold text-muted">Semester GPA ({term})</p><p className="font-display text-6xl">{r.semesterGpa == null ? '-' : r.semesterGpa.toFixed(2)}</p></div>
        <div><p className="text-sm font-semibold text-muted">CGPA after this semester</p><p className="font-display text-6xl text-blue">{r.cgpa == null ? '-' : r.cgpa.toFixed(2)}</p></div>
        <button type="button" onClick={reset} className="btn-ghost">Reset to my current marks</button>
        <p className="text-xs text-muted">A prediction only. Grades come from the grading table set by the department.</p>
      </aside>
    </div>
  );
}
