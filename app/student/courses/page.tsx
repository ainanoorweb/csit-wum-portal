import Link from 'next/link';
import { loadCourses } from '@/lib/student/load.ts';
import { PageTitle, Badge } from '@/components/PortalShell.tsx';
import { fmt } from '@/lib/calc/index.ts';

export const metadata = { title: 'My courses' };

export default async function Courses() {
  const { courses, term } = await loadCourses();
  return (
    <>
      <PageTitle kicker={term} title="My courses" />
      <ul className="grid gap-4 md:grid-cols-2">
        {courses.map((c) => (
          <li key={c.section.section_id}>
            <Link href={`/student/courses/${encodeURIComponent(c.section.section_id)}`} className="card block h-full transition hover:-translate-y-0.5 hover:shadow-lg">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-muted">{c.section.course_code} · {c.section.course.credit_hours} credit hours</p>
                  <h2 className="mt-1 text-xl font-bold">{c.section.course.title}</h2>
                  <p className="mt-1 text-sm text-muted">{c.section.teacher.name}</p>
                </div>
                {c.marks.grade && <span className="font-display text-4xl text-blue">{c.marks.grade.grade}</span>}
              </div>
              <div className="mt-4 flex flex-wrap gap-2">
                <Badge tone="blue">Marks so far {fmt.pct(c.marks.percent)}</Badge>
                <Badge tone={c.attendance.forecast.kind === 'cannot' ? 'red' : 'grey'}>Attendance {fmt.pct(c.attendance.percent)}</Badge>
              </div>
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}
