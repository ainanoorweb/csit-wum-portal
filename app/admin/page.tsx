import Link from 'next/link';
import { loadBasics, loadDepartment } from '@/lib/admin/load.ts';
import { attentionReasons } from '@/lib/teacher/summary.ts';
import { PageTitle, Stat, Notice, Section, Empty, Badge } from '@/components/PortalShell.tsx';
import { fmt } from '@/lib/calc/index.ts';
import { niceDate } from '@/lib/dates.ts';

export const metadata = { title: 'HOD overview' };

const SHEET_TONE = { draft: 'grey', returned: 'red', submitted: 'yellow', approved: 'green' } as const;
const avg = (xs: (number | null)[]) => { const v = xs.filter((x): x is number => x != null); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null; };

export default async function AdminHome({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const [{ supabase }, { classes, settings, today, term }] = await Promise.all([loadBasics(), loadDepartment()]);
  const count = (t: string) => supabase.from(t).select('*', { count: 'exact', head: true });
  const [st, te, pend] = await Promise.all([count('students'), count('teachers'), supabase.from('requests').select('*', { count: 'exact', head: true }).eq('status', 'pending')]);
  const min = Number(settings.min_attendance_percent);
  const waiting = classes.filter((c) => c.marks_status === 'submitted');

  // students below the attendance minimum in at least one course
  const low = new Map<string, { name: string; items: string[] }>();
  for (const c of classes) for (const r of c.rows) {
    if (r.attendance.percent != null && r.attendance.percent < min) {
      const e = low.get(r.reg_no) ?? { name: r.name, items: [] };
      e.items.push(`${c.course.title} ${c.class_name}: ${fmt.pct(r.attendance.percent)}`);
      low.set(r.reg_no, e);
    }
  }

  return (
    <>
      <Notice show={!!sp.password_changed}>Your password has been changed.</Notice>
      <PageTitle kicker={`${term} · ${niceDate(today)}`} title="Department overview" />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Students" value={st.count ?? '-'} />
        <Stat label="Teachers" value={te.count ?? '-'} />
        <Stat label="Classes" value={classes.length} />
        <Stat label="Below attendance" value={low.size} hint={`Students under ${min}% in a course`} />
      </div>

      <div className="mt-10 grid gap-8 lg:grid-cols-2 [&>section]:mt-0">
        <Section title="Marks sheets waiting" action={<Link className="text-sm font-semibold text-blue-hover hover:underline" href="/admin/approvals">Approvals</Link>}>
          {waiting.length ? (
            <ul className="grid gap-2">
              {waiting.map((c) => (
                <li key={c.section_id} className="card flex items-center justify-between gap-3 p-4">
                  <span><b className="block">{c.course.title}</b><small className="text-muted">{c.class_name} · {c.teacher.name}</small></span>
                  <Link className="btn-primary px-4 py-2 text-sm" href={`/admin/approvals/${encodeURIComponent(c.section_id)}`}>Review</Link>
                </li>
              ))}
            </ul>
          ) : <Empty>No sheets are waiting.</Empty>}
          <p className="mt-3 text-sm text-muted">{pend.count ?? 0} student request{pend.count === 1 ? '' : 's'} waiting. <Link className="font-semibold text-blue-hover hover:underline" href="/admin/requests">Open requests</Link></p>
        </Section>

        <Section title={`Students below ${min}% attendance`}>
          {low.size ? (
            <ul className="card divide-y divide-line p-0">
              {[...low.entries()].map(([reg, e]) => (
                <li key={reg} className="px-5 py-3"><b>{e.name}</b> <small className="text-muted tabular-nums">{reg}</small>
                  <p className="text-sm text-danger">{e.items.join(' · ')}</p></li>
              ))}
            </ul>
          ) : <Empty>Everyone is above the minimum.</Empty>}
        </Section>
      </div>

      <Section title="Attendance and marks by class">
        <div className="card overflow-x-auto p-0">
          <table className="w-full min-w-[760px] text-sm">
            <thead className="text-left text-muted"><tr className="border-b border-line">
              <th className="px-5 py-3 font-semibold">Class</th><th className="px-3 py-3 font-semibold">Teacher</th>
              <th className="px-3 py-3 text-right font-semibold">Students</th><th className="px-3 py-3 text-right font-semibold">Avg attendance</th>
              <th className="px-3 py-3 text-right font-semibold">Below {min}%</th><th className="px-3 py-3 text-right font-semibold">Avg marks so far</th>
              <th className="px-5 py-3 font-semibold">Sheet</th></tr></thead>
            <tbody className="divide-y divide-line">
              {classes.map((c) => {
                const below = c.rows.filter((r) => r.attendance.percent != null && r.attendance.percent < min).length;
                const needs = c.rows.filter((r) => attentionReasons(r, settings).length).length;
                return (
                  <tr key={c.section_id}>
                    <td className="px-5 py-3"><b className="block">{c.course.title}</b><small className="text-muted">{c.class_name} · {needs} need attention</small></td>
                    <td className="px-3 py-3">{c.teacher.name}</td>
                    <td className="px-3 py-3 text-right tabular-nums">{c.roster.length}</td>
                    <td className="px-3 py-3 text-right tabular-nums">{fmt.pct(avg(c.rows.map((r) => r.attendance.percent)))}</td>
                    <td className={`px-3 py-3 text-right tabular-nums ${below ? 'font-bold text-danger' : ''}`}>{below}</td>
                    <td className="px-3 py-3 text-right tabular-nums">{fmt.pct(avg(c.rows.map((r) => r.marks.percent)))}</td>
                    <td className="px-5 py-3"><Badge tone={SHEET_TONE[c.marks_status as keyof typeof SHEET_TONE] ?? 'grey'}>{c.marks_status[0].toUpperCase() + c.marks_status.slice(1)}</Badge></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Section>
    </>
  );
}
