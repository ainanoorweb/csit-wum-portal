import { loadBasics } from '@/lib/teacher/load.ts';
import { niceDate } from '@/lib/dates.ts';
import { PageTitle, Section, Empty, Badge } from '@/components/PortalShell.tsx';
import { ProjectArchive, PROPOSAL_TONE, MILESTONE_TONE, type ArchiveRow } from '@/components/ProjectArchive.tsx';
import { DecideProposal, AddMilestone, ReviewMilestone } from './Forms.tsx';

export const metadata = { title: 'Projects' };

export default async function Projects() {
  const { supabase, me } = await loadBasics();
  const [{ data: groups }, { data: archive }] = await Promise.all([
    supabase.from('fyp_groups').select('id, title, term, proposal_status, proposal_abstract, proposal_file, proposal_file_name, proposal_note')
      .eq('supervisor_id', me.employeeId!).eq('status', 'active').order('title'),
    supabase.rpc('fyp_archive'),
  ]);
  const ids = (groups ?? []).map((g) => g.id);
  const [{ data: ms }, ...people] = await Promise.all([
    supabase.from('fyp_milestones').select('id, group_id, title, due_date, status, file_name, note, submitted_at').in('group_id', ids).order('due_date'),
    ...ids.map((id) => supabase.rpc('fyp_people', { p_group: id })),
  ]);
  return (
    <>
      <PageTitle kicker="Final year projects" title="Groups you supervise">Review proposals, set milestones and give feedback.</PageTitle>
      {groups?.length ? (
        <ul className="grid gap-5">
          {groups.map((g, gi) => {
            const [tone, label] = PROPOSAL_TONE[g.proposal_status as keyof typeof PROPOSAL_TONE];
            const mine = (ms ?? []).filter((m) => m.group_id === g.id);
            return (
              <li key={g.id} className="card grid gap-4">
                <div><b className="text-lg">{g.title}</b>
                  <p className="text-sm text-muted">{g.term} · {((people[gi]?.data ?? []) as { reg_no: string; name: string }[]).map((p) => `${p.name} (${p.reg_no})`).join(', ')}</p></div>
                <div className="rounded-2xl bg-raised p-4 text-sm">
                  <h3 className="mb-2 flex flex-wrap items-center gap-2 font-bold">Proposal <Badge tone={tone}>{label}</Badge></h3>
                  {g.proposal_abstract ? <p className="whitespace-pre-line">{g.proposal_abstract}</p> : <p className="text-muted">Not sent yet.</p>}
                  {g.proposal_file && <p className="mt-2">File: <a className="font-semibold text-blue-hover hover:underline" href={`/files/proposal/${g.id}`}>{g.proposal_file_name}</a></p>}
                  {g.proposal_note && <p className="mt-2 text-muted">Your note: {g.proposal_note}</p>}
                  {g.proposal_status === 'submitted' && <div className="mt-3"><DecideProposal groupId={g.id} /></div>}
                </div>
                <div>
                  <h3 className="mb-2 font-bold">Milestones</h3>
                  {mine.length ? (
                    <ul className="divide-y divide-line text-sm">
                      {mine.map((m) => {
                        const [t, l] = MILESTONE_TONE[m.status as keyof typeof MILESTONE_TONE];
                        return (
                          <li key={m.id} className="grid gap-2 py-3">
                            <div className="flex flex-wrap items-center justify-between gap-2"><span><b>{m.title}</b> <small className="text-muted">due {niceDate(m.due_date, { day: 'numeric', month: 'short' })}</small></span><Badge tone={t}>{l}</Badge></div>
                            {m.file_name && <p>File: <a className="font-semibold text-blue-hover hover:underline" href={`/files/milestone/${m.id}`}>{m.file_name}</a></p>}
                            {m.note && <p className="text-muted">Your note: {m.note}</p>}
                            {m.status === 'submitted' && <ReviewMilestone milestoneId={m.id} />}
                          </li>
                        );
                      })}
                    </ul>
                  ) : <p className="text-sm text-muted">No milestones yet.</p>}
                  <details className="mt-3"><summary className="cursor-pointer text-sm font-semibold text-blue-hover">Add a milestone</summary>
                    <div className="mt-3"><AddMilestone groupId={g.id} /></div></details>
                </div>
              </li>
            );
          })}
        </ul>
      ) : <Empty>You are not supervising a project group this term.</Empty>}
      <ProjectArchive rows={(archive ?? []) as ArchiveRow[]} />
    </>
  );
}
