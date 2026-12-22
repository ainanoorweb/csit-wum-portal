import { loadBasics, loadCourses, niceDate } from '@/lib/student/load.ts';
import { PageTitle, Section, Badge, Empty } from '@/components/PortalShell.tsx';
import { RequestForm } from './RequestForm.tsx';

export const metadata = { title: 'Requests' };

const TYPE = { leave: 'Leave', certificate: 'Certificate', complaint: 'Complaint', recheck: 'Result recheck' } as Record<string, string>;
const TONE = { pending: 'yellow', approved: 'green', declined: 'red' } as const;

export default async function Requests() {
  const [{ supabase }, { courses }] = await Promise.all([loadBasics(), loadCourses()]);
  const { data } = await supabase.from('requests').select('id, type, details, status, reply, created_at, decided_at, section:sections(course:courses(title))').order('created_at', { ascending: false });
  const rows = (data ?? []) as unknown as { id: number; type: string; details: string; status: keyof typeof TONE; reply: string | null; created_at: string; decided_at: string | null; section: { course: { title: string } } | null }[];
  return (
    <>
      <PageTitle kicker="Requests" title="Requests">Ask for leave, a certificate or a result recheck, or make a complaint. The department office decides.</PageTitle>
      <div className="grid gap-8 lg:grid-cols-[1fr_1.1fr] lg:items-start [&>section]:mt-0">
        <RequestForm courses={courses.map((c) => ({ id: c.section.section_id, title: c.section.course.title }))} />
        <Section title="Your requests">
          {rows.length ? (
            <ul className="grid gap-3">
              {rows.map((r) => (
                <li key={r.id} className="card p-5">
                  <div className="flex items-center justify-between gap-2">
                    <b>{TYPE[r.type] ?? r.type}{r.section ? ` · ${r.section.course.title}` : ''}</b>
                    <Badge tone={TONE[r.status]}>{r.status[0].toUpperCase() + r.status.slice(1)}</Badge>
                  </div>
                  <p className="mt-2 whitespace-pre-line text-sm">{r.details}</p>
                  {r.reply && <p className="mt-3 rounded-xl bg-surface px-3 py-2 text-sm"><b>Reply:</b> {r.reply}</p>}
                  <p className="mt-2 text-xs text-muted">Sent {niceDate(r.created_at.slice(0, 10))}{r.decided_at ? ` · decided ${niceDate(r.decided_at.slice(0, 10))}` : ''}</p>
                </li>
              ))}
            </ul>
          ) : <Empty>You haven&apos;t made any requests yet.</Empty>}
        </Section>
      </div>
    </>
  );
}
