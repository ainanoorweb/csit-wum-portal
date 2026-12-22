import { requireRole } from '@/lib/auth/session.ts';
import { createClient } from '@/lib/supabase/server.ts';
import { PageTitle, Stat, Notice } from '@/components/PortalShell.tsx';

export const metadata = { title: 'Student dashboard' };

export default async function StudentHome({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const me = await requireRole('student');
  const sp = await searchParams;
  const supabase = await createClient();
  // Row level security means these only ever return this student's own rows.
  const [{ data: s }, { count: courses }] = await Promise.all([
    supabase.from('students').select('program, batch, semester, section, status, advisor:teachers(name)').eq('reg_no', me.regNo!).single(),
    supabase.from('enrolments').select('*', { count: 'exact', head: true }),
  ]);
  const advisor = (s?.advisor as { name?: string } | null)?.name;
  return (
    <>
      <Notice show={!!sp.password_changed}>Your password has been changed.</Notice>
      <PageTitle kicker="Student" title={`Welcome, ${me.name.split(' ')[0]}`}>
        {s ? `${s.program} · ${s.batch} · Semester ${s.semester} · Section ${s.section}` : null}
      </PageTitle>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <Stat label="Registration number" value={me.regNo} />
        <Stat label="Courses this term" value={courses ?? '-'} />
        <Stat label="Advisor" value={<span className="text-2xl">{advisor ?? '-'}</span>} hint={s?.status ? `Status: ${s.status}` : undefined} />
      </div>
    </>
  );
}
