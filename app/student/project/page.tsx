import { loadBasics, niceDate } from '@/lib/student/load.ts';
import { PageTitle, Section, Empty, Badge } from '@/components/PortalShell.tsx';
import { ProjectArchive, PROPOSAL_TONE, MILESTONE_TONE, type ArchiveRow } from '@/components/ProjectArchive.tsx';
import { ProposalForm, MilestoneUpload } from './Forms.tsx';

export const metadata = { title: 'Final year project' };

export default async function Project() {
  const { supabase, today } = await loadBasics();
  const [{ data: g }, { data: archive }] = await Promise.all([
    supabase.from('fyp_groups').select('id, title, status, term, proposal_status, proposal_abstract, proposal_file, proposal_file_name, proposal_note, supervisor:teachers(name, email, office, office_hours)').eq('status', 'active').maybeSingle(),
    supabase.rpc('fyp_archive'),
  ]);
  const past = <ProjectArchive rows={(archive ?? []) as ArchiveRow[]} />;
  if (!g) return (
    <>
      <PageTitle kicker="Final year project" title="Your project">The HOD forms project groups and chooses supervisors.</PageTitle>
      <Empty>You are not in a project group yet.</Empty>
      {past}
    </>
  );
  const sup = g.supervisor as unknown as { name: string; email: string; office: string | null; office_hours: string | null } | null;
  const [{ data: people }, { data: ms }] = await Promise.all([
    supabase.rpc('fyp_people', { p_group: g.id }),
    supabase.from('fyp_milestones').select('id, title, due_date, status, file_name, note, submitted_at').eq('group_id', g.id).order('due_date'),
  ]);
  const [tone, label] = PROPOSAL_TONE[g.proposal_status as keyof typeof PROPOSAL_TONE];
  const canEdit = g.proposal_status !== 'approved';

  return (
    <>
      <PageTitle kicker="Final year project" title={g.title}>{g.term} · {(people ?? []).map((p: { name: string }) => p.name).join(', ')}</PageTitle>
      <div className="grid gap-4 md:grid-cols-3">
        <div className="card text-sm"><h2 className="mb-2 font-bold">Supervisor</h2>
          {sup ? <><b className="block">{sup.name}</b><a className="text-blue-hover hover:underline" href={`mailto:${sup.email}`}>{sup.email}</a>
            {sup.office && <p className="text-muted">Office {sup.office}{sup.office_hours ? ` · ${sup.office_hours}` : ''}</p>}</> : <p className="text-muted">Not chosen yet.</p>}
        </div>
        <div className="card text-sm md:col-span-2"><h2 className="mb-2 flex flex-wrap items-center gap-2 font-bold">Proposal <Badge tone={tone}>{label}</Badge></h2>
          {g.proposal_abstract ? <p className="whitespace-pre-line">{g.proposal_abstract}</p> : <p className="text-muted">Not sent yet.</p>}
          {g.proposal_file && <p className="mt-2">File: <a className="font-semibold text-blue-hover hover:underline" href={`/files/proposal/${g.id}`}>{g.proposal_file_name}</a></p>}
          {g.proposal_note && <p className={`mt-2 ${g.proposal_status === 'returned' ? 'alert-error' : 'alert-ok'}`}>Supervisor&apos;s note: {g.proposal_note}</p>}
        </div>
      </div>
      {canEdit && (
        <Section title={g.proposal_status === 'none' ? 'Send your proposal' : 'Update your proposal'}>
          <div className="card"><ProposalForm groupId={g.id} title={g.title} abstract={g.proposal_abstract ?? ''} /></div>
        </Section>
      )}
      <Section title="Milestones">
        {ms?.length ? (
          <ul className="card divide-y divide-line p-0">
            {ms.map((m) => {
              const [t, l] = MILESTONE_TONE[m.status as keyof typeof MILESTONE_TONE];
              const late = m.status === 'pending' && m.due_date < today;
              return (
                <li key={m.id} className="grid gap-2 px-5 py-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span><b>{m.title}</b> <small className={late ? 'font-semibold text-danger' : 'text-muted'}>due {niceDate(m.due_date, { day: 'numeric', month: 'short' })}{late ? ' (late)' : ''}</small></span>
                    <Badge tone={t}>{l}</Badge>
                  </div>
                  {m.file_name && <p className="text-sm">File: <a className="font-semibold text-blue-hover hover:underline" href={`/files/milestone/${m.id}`}>{m.file_name}</a></p>}
                  {m.note && <p className="text-sm">Supervisor&apos;s note: {m.note}</p>}
                  {m.status !== 'approved' && <MilestoneUpload groupId={g.id} milestoneId={m.id} again={!!m.file_name} />}
                </li>
              );
            })}
          </ul>
        ) : <Empty>Your supervisor will add milestones here.</Empty>}
      </Section>
      {past}
    </>
  );
}
