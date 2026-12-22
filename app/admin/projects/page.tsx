import { loadBasics } from '@/lib/admin/load.ts';
import { PageTitle, Section, Empty, Badge } from '@/components/PortalShell.tsx';
import { PROPOSAL_TONE } from '@/components/ProjectArchive.tsx';
import { CreateGroup, GroupChange } from './Forms.tsx';

export const metadata = { title: 'Projects' };

export default async function Projects() {
  const { supabase } = await loadBasics();
  const [{ data: groups }, { data: teachers }, { data: members }, { data: ms }] = await Promise.all([
    supabase.from('fyp_groups').select('id, title, term, status, supervisor_id, proposal_status').order('status').order('title'),
    supabase.from('teachers').select('employee_id, name').order('name'),
    supabase.from('fyp_members').select('group_id, reg_no, student:students(name)'),
    supabase.from('fyp_milestones').select('group_id, status'),
  ]);
  const t = teachers ?? [];
  const mem = (members ?? []) as unknown as { group_id: number; reg_no: string; student: { name: string } }[];
  return (
    <>
      <PageTitle kicker="Final year projects" title="Project groups">Form groups, choose supervisors, and close a project when it is finished. Closed projects go to the archive that everyone can see.</PageTitle>
      <Section title="New group"><div className="card"><CreateGroup teachers={t} /></div></Section>
      <Section title={`Groups (${groups?.length ?? 0})`}>
        {groups?.length ? (
          <ul className="grid gap-4">
            {groups.map((g) => {
              const [tone, label] = PROPOSAL_TONE[g.proposal_status as keyof typeof PROPOSAL_TONE];
              const mine = mem.filter((m) => m.group_id === g.id);
              const steps = (ms ?? []).filter((m) => m.group_id === g.id);
              return (
                <li key={g.id} className="card grid gap-3">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div><b className="text-lg">{g.title}</b> {g.status === 'completed' ? <Badge tone="green">Completed</Badge> : <Badge tone="blue">Active</Badge>}
                      <p className="text-sm text-muted">{g.term} · Supervisor: {t.find((x) => x.employee_id === g.supervisor_id)?.name ?? 'none'} · Proposal: <Badge tone={tone}>{label}</Badge> · Milestones approved: {steps.filter((s) => s.status === 'approved').length} of {steps.length}</p></div>
                    <GroupChange groupId={g.id} what={g.status === 'completed' ? 'reopen' : 'complete'} label={g.status === 'completed' ? 'Reopen' : 'Mark completed'} />
                  </div>
                  <ul className="flex flex-wrap gap-2 text-sm">
                    {mine.map((m) => (
                      <li key={m.reg_no} className="flex items-center gap-1 rounded-full bg-raised py-1 pl-3 pr-1">{m.student?.name} <small className="text-muted">{m.reg_no}</small>
                        {g.status === 'active' && <GroupChange groupId={g.id} what="remove" regNo={m.reg_no} label="×" title={`Remove ${m.reg_no}`} />}</li>
                    ))}
                  </ul>
                  {g.status === 'active' && (
                    <details><summary className="cursor-pointer text-sm font-semibold text-blue-hover">Change members or supervisor</summary>
                      <div className="mt-3 grid gap-3 sm:grid-cols-2">
                        <GroupChange groupId={g.id} what="add" label="Add student" />
                        <GroupChange groupId={g.id} what="supervisor" label="Change supervisor" teachers={t} current={g.supervisor_id ?? ''} />
                      </div></details>
                  )}
                </li>
              );
            })}
          </ul>
        ) : <Empty>No project groups yet.</Empty>}
      </Section>
    </>
  );
}
