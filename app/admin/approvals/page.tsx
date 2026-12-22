import Link from 'next/link';
import { loadDepartment } from '@/lib/admin/load.ts';
import { weightCheck } from '@/lib/teacher/summary.ts';
import { PageTitle, Section, Badge, Empty } from '@/components/PortalShell.tsx';

export const metadata = { title: 'Approvals' };

const TONE = { draft: 'grey', returned: 'red', submitted: 'yellow', approved: 'green' } as const;
const ORDER = ['submitted', 'returned', 'draft', 'approved'];

export default async function Approvals() {
  const { classes } = await loadDepartment();
  const sorted = [...classes].sort((a, b) => ORDER.indexOf(a.marks_status) - ORDER.indexOf(b.marks_status) || a.section_id.localeCompare(b.section_id));
  const waiting = classes.filter((c) => c.marks_status === 'submitted').length;
  return (
    <>
      <PageTitle kicker="Approvals" title="Marks sheets">Draft → submitted by the teacher → approved and locked, or returned to the teacher with a note.</PageTitle>
      <Section title={`${waiting} waiting for you`}>
        {classes.length ? (
          <ul className="grid gap-3 md:grid-cols-2">
            {sorted.map((c) => {
              const w = weightCheck(c.assessments);
              return (
                <li key={c.section_id}>
                  <Link href={`/admin/approvals/${encodeURIComponent(c.section_id)}`} className={`card flex h-full items-center justify-between gap-3 p-5 transition hover:-translate-y-0.5 ${c.marks_status === 'submitted' ? 'ring-4 ring-yellow' : ''}`}>
                    <span><b className="block">{c.course.title}</b><small className="text-muted">{c.class_name} · {c.teacher.name} · weights {w.total}%</small></span>
                    <Badge tone={TONE[c.marks_status as keyof typeof TONE] ?? 'grey'}>{c.marks_status[0].toUpperCase() + c.marks_status.slice(1)}</Badge>
                  </Link>
                </li>
              );
            })}
          </ul>
        ) : <Empty>No classes this term.</Empty>}
      </Section>
    </>
  );
}
