import { loadCourses, loadPast } from '@/lib/student/load.ts';
import { PageTitle } from '@/components/PortalShell.tsx';
import { Planner } from './Planner.tsx';

export const metadata = { title: 'GPA planner' };

export default async function PlannerPage() {
  const [{ courses, grading, term }, past] = await Promise.all([loadCourses(), loadPast()]);
  const list = courses.map((c) => ({
    sectionId: c.section.section_id, courseCode: c.section.course_code, title: c.section.course.title,
    creditHours: Number(c.section.course.credit_hours),
    items: c.items.map((i) => ({ total_marks: i.total_marks, weightage: i.weightage, obtained: i.obtained })),
    start: Math.round(c.marks.percent ?? 70),
  }));
  return (
    <>
      <PageTitle kicker={term} title="GPA planner">
        Move each slider to the average % you expect on the work that isn&apos;t marked yet. Marks you already have stay as they are.
      </PageTitle>
      <Planner courses={list} past={past} grading={grading} term={term} />
    </>
  );
}
