import Link from 'next/link';
import { loadBasics } from '@/lib/admin/load.ts';
import { PageTitle, Empty } from '@/components/PortalShell.tsx';

export const metadata = { title: 'Audit log' };

const PAGE = 50;
const KINDS = [['', 'Everything'], ['marks', 'Marks'], ['attendance', 'Attendance'], ['sections', 'Sheet status'], ['import', 'Imports']] as const;

export default async function Audit({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const { supabase } = await loadBasics();
  const kind = KINDS.some(([k]) => k === sp.kind) ? sp.kind! : '';
  const page = Math.max(1, Number(sp.page) || 1);
  let q = supabase.from('audit_log').select('id, at, user_id, table_name, record, old_value, new_value, reason', { count: 'exact' }).order('at', { ascending: false }).range((page - 1) * PAGE, page * PAGE - 1);
  if (kind) q = q.eq('table_name', kind);
  const { data, count } = await q;
  const rows = data ?? [];

  // who: profile -> student or teacher name
  const ids = [...new Set(rows.map((r) => r.user_id).filter(Boolean))] as string[];
  const { data: profs } = ids.length ? await supabase.from('profiles').select('user_id, role, reg_no, employee_id, student:students(name), teacher:teachers(name)').in('user_id', ids) : { data: [] };
  const who = new Map(((profs ?? []) as unknown as { user_id: string; role: string; student: { name: string } | null; teacher: { name: string } | null }[])
    .map((p) => [p.user_id, p.student?.name ?? p.teacher?.name ?? (p.role === 'admin' ? 'HOD / Admin' : p.role)]));

  const change = (r: (typeof rows)[number]) => {
    const o = r.old_value as Record<string, unknown> | null, n = r.new_value as Record<string, unknown> | null;
    if (r.table_name === 'marks') return `${o?.obtained ?? '–'} → ${n?.obtained ?? 'removed'}`;
    if (r.table_name === 'attendance') return `${o?.status ?? '–'} → ${n?.status ?? 'removed'}`;
    if (r.table_name === 'sections') return `${o?.marks_status} → ${n?.marks_status}`;
    if (r.table_name === 'import') return `${(n as Record<string, number>)?.students ?? '?'} students, ${(n as Record<string, number>)?.marks ?? '?'} marks`;
    return '';
  };
  const what = (r: (typeof rows)[number]) => Object.values(r.record as Record<string, string>).join(' · ') || 'Whole workbook';
  const link = (p: number, k = kind) => `/admin/audit?${new URLSearchParams({ ...(k ? { kind: k } : {}), ...(p > 1 ? { page: String(p) } : {}) })}`;
  const pages = Math.max(1, Math.ceil((count ?? 0) / PAGE));

  return (
    <>
      <PageTitle kicker="Audit log" title="Every change">Who changed which mark or attendance record, when, the old and new value, and the reason. Nobody can edit this log.</PageTitle>
      <div className="mb-4 flex flex-wrap gap-2">
        {KINDS.map(([k, l]) => <Link key={k} href={link(1, k)} className={`rounded-full px-4 py-2 text-sm font-semibold ${kind === k ? 'bg-ink text-white' : 'bg-white/70 hover:bg-white'}`}>{l}</Link>)}
      </div>
      {rows.length ? (
        <div className="card overflow-x-auto p-0">
          <table className="w-full min-w-[760px] text-sm">
            <thead className="text-left text-muted"><tr className="border-b border-line">
              <th className="px-5 py-3 font-semibold">When</th><th className="px-3 py-3 font-semibold">Who</th><th className="px-3 py-3 font-semibold">What</th>
              <th className="px-3 py-3 font-semibold">Record</th><th className="px-3 py-3 font-semibold">Change</th><th className="px-5 py-3 font-semibold">Reason</th></tr></thead>
            <tbody className="divide-y divide-line">
              {rows.map((r) => (
                <tr key={r.id}>
                  <td className="px-5 py-2.5 whitespace-nowrap tabular-nums">{new Date(r.at).toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Karachi' })}</td>
                  <td className="px-3 py-2.5">{r.user_id ? who.get(r.user_id) ?? 'Removed account' : 'System'}</td>
                  <td className="px-3 py-2.5 capitalize">{r.table_name === 'sections' ? 'Sheet status' : r.table_name}</td>
                  <td className="px-3 py-2.5 text-muted">{what(r)}</td>
                  <td className="px-3 py-2.5 font-semibold tabular-nums whitespace-nowrap">{change(r)}</td>
                  <td className="px-5 py-2.5">{r.reason ?? <span className="text-muted">–</span>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : <Empty>No changes recorded{kind ? ' of this kind' : ''} yet.</Empty>}
      {pages > 1 && (
        <nav className="mt-4 flex items-center justify-between text-sm" aria-label="Pages">
          {page > 1 ? <Link className="btn-ghost px-4 py-2" href={link(page - 1)}>← Newer</Link> : <span />}
          <span className="text-muted">Page {page} of {pages}</span>
          {page < pages ? <Link className="btn-ghost px-4 py-2" href={link(page + 1)}>Older →</Link> : <span />}
        </nav>
      )}
    </>
  );
}
