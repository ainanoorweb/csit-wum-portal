import { loadNotices, niceDate } from '@/lib/student/load.ts';
import { PageTitle, Badge, Empty } from '@/components/PortalShell.tsx';

export const metadata = { title: 'Notices' };

// Row level security returns department notices plus notices for this student's own classes only.
export default async function Notices() {
  const notices = await loadNotices();
  return (
    <>
      <PageTitle kicker="Notices" title="Notices" />
      {notices.length ? (
        <ul className="grid gap-3">
          {notices.map((n) => (
            <li key={n.id} className="card">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-lg font-bold">{n.title}</h2><small className="text-muted">{niceDate(n.date)}</small>
              </div>
              <p className="mt-2 whitespace-pre-line">{n.message}</p>
              <div className="mt-3">{n.section ? <Badge tone="blue">{n.section.course.title}</Badge> : <Badge>Department</Badge>}</div>
            </li>
          ))}
        </ul>
      ) : <Empty>No notices.</Empty>}
    </>
  );
}
