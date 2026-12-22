import { loadDepartment, loadBasics } from '@/lib/admin/load.ts';
import { PageTitle } from '@/components/PortalShell.tsx';
import { EvalResults, type EvalRow } from '@/components/EvalResults.tsx';

export const metadata = { title: 'Evaluation' };

export default async function Evaluation() {
  const [{ classes }, { supabase }] = await Promise.all([loadDepartment(), loadBasics()]);
  const { data } = await supabase.rpc('evaluation_results');
  const rows = (data ?? []) as EvalRow[];
  const answered = rows.reduce((n, r) => n + r.responses, 0);
  return (
    <>
      <PageTitle kicker="Teacher evaluation" title="Teacher evaluation">
        {answered} answers this term. Answers are anonymous: no one, including the HOD, can see who wrote what.
      </PageTitle>
      <EvalResults rows={rows} classes={classes.map((c) => ({ section_id: c.section_id, title: c.course.title, class_name: c.class_name, teacher: c.teacher?.name, size: c.roster.length }))} />
    </>
  );
}
