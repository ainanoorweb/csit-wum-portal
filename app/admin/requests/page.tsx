import { loadBasics } from '@/lib/admin/load.ts';
import { PageTitle, Section, Badge, Empty } from '@/components/PortalShell.tsx';
import { niceDate } from '@/lib/dates.ts';
import { DecideRequest } from './DecideRequest.tsx';

export const metadata = { title: 'Requests' };

const TYPE: Record<string, string> = { leave: 'Leave', certificate: 'Certificate', complaint: 'Complaint', recheck: 'Result recheck' };
type Req = { id: number; reg_no: string; type: string; details: string; status: 'pending' | 'approved' | 'declined'; reply: string | null; created_at: string; decided_at: string | null; student: { name: string; program: string } | null; section: { class_name: string; course: { title: string } } | null };

export default async function Requests() {
  const { supabase } = await loadBasics();
  const { data } = await supabase.from('requests').select('id, reg_no, type, details, status, reply, created_at, decided_at, student:students(name, program), section:sections(class_name, course:courses(title))').order('created_at', { ascending: false }).limit(200);
  const rows = (data ?? []) as unknown as Req[];
  const pending = rows.filter((r) => r.status === 'pending');
  const decided = rows.filter((r) => r.status !== 'pending');
  const head = (r: Req) => (
    <div className="flex flex-wrap items-start justify-between gap-2">
      <span><b>{TYPE[r.type] ?? r.type}</b>{r.section ? ` · ${r.section.course.title} ${r.section.class_name}` : ''}<small className="block text-muted">{r.student?.name ?? r.reg_no} · {r.reg_no} · sent {niceDate(r.created_at.slice(0, 10))}</small></span>
      <Badge tone={r.status === 'pending' ? 'yellow' : r.status === 'approved' ? 'green' : 'red'}>{r.status[0].toUpperCase() + r.status.slice(1)}</Badge>
    </div>
  );
  return (
    <>
      <PageTitle kicker="Requests" title="Student requests">Approve or decline. The student sees your decision and reply on their Requests page.</PageTitle>
      <Section title={`Waiting (${pending.length})`}>
        {pending.length ? <ul className="grid gap-3 lg:grid-cols-2">{pending.map((r) => (
          <li key={r.id} className="card">{head(r)}<p className="mt-3 whitespace-pre-line">{r.details}</p><div className="mt-4"><DecideRequest id={r.id} /></div></li>
        ))}</ul> : <Empty>No requests waiting.</Empty>}
      </Section>
      <Section title="Decided">
        {decided.length ? <ul className="grid gap-3 lg:grid-cols-2">{decided.map((r) => (
          <li key={r.id} className="card">{head(r)}<p className="mt-3 whitespace-pre-line text-sm">{r.details}</p>
            {r.reply && <p className="mt-3 rounded-xl bg-surface px-3 py-2 text-sm"><b>Reply:</b> {r.reply}</p>}
            {r.decided_at && <p className="mt-2 text-xs text-muted">Decided {niceDate(r.decided_at.slice(0, 10))}</p>}</li>
        ))}</ul> : <Empty>Nothing decided yet.</Empty>}
      </Section>
    </>
  );
}
