import { loadClasses, loadBasics } from '@/lib/teacher/load.ts';
import { PageTitle } from '@/components/PortalShell.tsx';
import { EvalResults, type EvalRow } from '@/components/EvalResults.tsx';

export const metadata = { title: 'Evaluation' };

export default async function Evaluation() {
  const [{ classes }, { supabase }] = await Promise.all([loadClasses(), loadBasics()]);
  const { data } = await supabase.rpc('evaluation_results');
  return (
    <>
      <PageTitle kicker="Teacher evaluation" title="What students say">Students answer anonymously. You see averages for your own classes only.</PageTitle>
      <EvalResults rows={(data ?? []) as EvalRow[]} classes={classes.map((c) => ({ section_id: c.section_id, title: c.course.title, class_name: c.class_name, size: c.roster.length }))} />
    </>
  );
}
