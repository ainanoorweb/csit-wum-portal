import { requireRole } from '@/lib/auth/session.ts';
import { createClient } from '@/lib/supabase/server.ts';
import { PageTitle, Stat, Notice } from '@/components/PortalShell.tsx';

export const metadata = { title: 'Teacher dashboard' };

export default async function TeacherHome({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const me = await requireRole('teacher');
  const sp = await searchParams;
  const supabase = await createClient();
  const [{ data: t }, { data: sections }, { count: advisees }] = await Promise.all([
    supabase.from('teachers').select('designation, office, office_hours').eq('employee_id', me.employeeId!).single(),
    supabase.from('sections').select('section_id, class_name, marks_status, course:courses(title)').eq('teacher_id', me.employeeId!).order('class_name'),
    supabase.from('students').select('*', { count: 'exact', head: true }).eq('advisor_id', me.employeeId!),
  ]);
  return (
    <>
      <Notice show={!!sp.password_changed}>Your password has been changed.</Notice>
      <PageTitle kicker="Teacher" title={`Welcome, ${me.name}`}>{t ? `${t.designation} · Office ${t.office ?? '-'} · ${t.office_hours ?? ''}` : null}</PageTitle>
      <div className="grid gap-4 sm:grid-cols-2">
        <Stat label="Your classes" value={sections?.length ?? 0} />
        <Stat label="Your advisees" value={advisees ?? 0} />
      </div>
      <h2 className="mt-10 mb-3 text-lg font-bold">Your classes</h2>
      <ul className="grid gap-3 sm:grid-cols-2">
        {sections?.map((s) => (
          <li key={s.section_id} className="card flex items-center justify-between gap-3 p-5">
            <span><b className="block">{(s.course as { title?: string } | null)?.title}</b><small className="text-muted">{s.class_name}</small></span>
            <span className="rounded-full bg-blue-tint px-3 py-1 text-xs font-semibold capitalize text-blue-deep">{s.marks_status}</span>
          </li>
        ))}
      </ul>
    </>
  );
}
