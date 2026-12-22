import { Section, Empty } from '@/components/PortalShell.tsx';

export type ArchiveRow = { id: number; title: string; abstract: string | null; term: string; supervisor: string | null; members: string | null };

export function ProjectArchive({ rows }: { rows: ArchiveRow[] }) {
  return (
    <Section title="Past projects">
      {rows.length ? (
        <ul className="grid gap-3 md:grid-cols-2">
          {rows.map((r) => (
            <li key={r.id} className="card p-5">
              <b className="block">{r.title}</b>
              <small className="text-muted">{r.term} · Supervisor: {r.supervisor ?? '-'} · {r.members}</small>
              {r.abstract && <p className="mt-2 line-clamp-4 text-sm">{r.abstract}</p>}
            </li>
          ))}
        </ul>
      ) : <Empty>Finished projects will be listed here.</Empty>}
    </Section>
  );
}

export const PROPOSAL_TONE = { none: ['grey', 'Not sent'], submitted: ['yellow', 'Waiting for supervisor'], approved: ['green', 'Approved'], returned: ['red', 'Returned'] } as const;
export const MILESTONE_TONE = { pending: ['grey', 'Not submitted'], submitted: ['yellow', 'Waiting for review'], approved: ['green', 'Approved'], returned: ['red', 'Returned'] } as const;
