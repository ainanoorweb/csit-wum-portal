import { requireRole } from '@/lib/auth/session.ts';
import { createClient } from '@/lib/supabase/server.ts';
import { PageTitle, Stat, Notice } from '@/components/PortalShell.tsx';

export const metadata = { title: 'HOD dashboard' };

export default async function AdminHome({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  await requireRole('admin');
  const sp = await searchParams;
  const supabase = await createClient();
  const count = (t: string) => supabase.from(t).select('*', { count: 'exact', head: true });
  const [st, te, se, waiting] = await Promise.all([
    count('students'), count('teachers'), count('sections'),
    supabase.from('sections').select('*', { count: 'exact', head: true }).eq('marks_status', 'submitted'),
  ]);
  return (
    <>
      <Notice show={!!sp.password_changed}>Your password has been changed.</Notice>
      <PageTitle kicker="HOD / Admin" title="Department overview" />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Students" value={st.count ?? '-'} />
        <Stat label="Teachers" value={te.count ?? '-'} />
        <Stat label="Classes" value={se.count ?? '-'} />
        <Stat label="Marks sheets waiting" value={waiting.count ?? '-'} hint="Submitted for approval" />
      </div>
    </>
  );
}
