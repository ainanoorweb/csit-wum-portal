import { loadCourses, loadBasics } from '@/lib/student/load.ts';
import { PageTitle, Empty, Badge } from '@/components/PortalShell.tsx';
import { EvalForm } from './EvalForm.tsx';
import { EVAL_MIN_RESPONSES } from '@/lib/extras/questions.ts';

export const metadata = { title: 'Rate your teachers' };

export default async function Evaluation() {
  const [{ courses }, { supabase }] = await Promise.all([loadCourses(), loadBasics()]);
  const { data: done } = await supabase.from('evaluation_done').select('section_id');
  const rated = new Set((done ?? []).map((d) => d.section_id));
  return (
    <>
      <PageTitle kicker="Teacher evaluation" title="Rate your teachers">
        Your answers are anonymous: your name is not saved with them. Teachers and the HOD see only averages, and only once at least {EVAL_MIN_RESPONSES} students in the class have answered. You can rate each class once.
      </PageTitle>
      {courses.length ? (
        <ul className="grid gap-4">
          {courses.map((c) => (
            <li key={c.section.section_id} className="card">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div><b className="text-lg">{c.section.course.title}</b><p className="text-sm text-muted">{c.section.teacher?.name} · {c.section.class_name}</p></div>
                {rated.has(c.section.section_id) && <Badge tone="green">Rated, thank you</Badge>}
              </div>
              {!rated.has(c.section.section_id) && (
                <details className="mt-3"><summary className="cursor-pointer font-semibold text-blue-hover">Rate this class</summary>
                  <div className="mt-4"><EvalForm sectionId={c.section.section_id} /></div></details>
              )}
            </li>
          ))}
        </ul>
      ) : <Empty>You have no classes this term.</Empty>}
    </>
  );
}
