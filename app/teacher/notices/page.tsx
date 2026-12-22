import { loadClasses, loadBasics, pick } from '@/lib/teacher/load.ts';
import { PageTitle, Section, Empty } from '@/components/PortalShell.tsx';
import { ClassPicker } from '@/components/ClassPicker.tsx';
import { niceDate } from '@/lib/dates.ts';
import { NoticeForm, MaterialForm, DeleteButton } from './Forms.tsx';

export const metadata = { title: 'Materials and notices' };

export default async function Notices({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const [{ classes }, { supabase, me }] = await Promise.all([loadClasses(), loadBasics()]);
  if (!classes.length) return <><PageTitle kicker="Materials" title="Materials and notices" /><Empty>You have no classes this term.</Empty></>;
  const c = pick(classes, sp.class);
  const [{ data: notices }, { data: materials }] = await Promise.all([
    supabase.from('announcements').select('id, date, title, message, posted_by').eq('section_id', c.section_id).order('date', { ascending: false }),
    supabase.from('materials').select('id, week, title, type, link').eq('section_id', c.section_id).order('week'),
  ]);
  return (
    <>
      <PageTitle kicker="Materials and notices" title={c.course.title}>{c.class_name}. Only students in this class see what you post here.</PageTitle>
      <ClassPicker classes={classes} current={c.section_id} path="/teacher/notices" />
      <div className="grid gap-8 lg:grid-cols-2 [&>section]:mt-0">
        <Section title="Notices">
          <div className="card mb-4"><NoticeForm sectionId={c.section_id} /></div>
          {notices?.length ? (
            <ul className="grid gap-3">
              {notices.map((n) => (
                <li key={n.id} className="card p-5">
                  <div className="flex items-start justify-between gap-2"><b>{n.title}</b><small className="shrink-0 text-muted">{niceDate(n.date, { day: 'numeric', month: 'short' })}</small></div>
                  <p className="mt-1 whitespace-pre-line text-sm">{n.message}</p>
                  {n.posted_by === me.employeeId && <div className="mt-2"><DeleteButton kind="notice" id={n.id} label={n.title} /></div>}
                </li>
              ))}
            </ul>
          ) : <Empty>No notices for this class yet.</Empty>}
        </Section>
        <Section title="Weekly materials">
          <div className="card mb-4"><MaterialForm sectionId={c.section_id} /></div>
          {materials?.length ? (
            <ul className="card divide-y divide-line p-0">
              {materials.map((m) => (
                <li key={m.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3">
                  <span className="min-w-0"><b className="block">Week {m.week}: {m.title}</b>
                    <small className="text-muted">{m.type}{m.link && /^https?:\/\//.test(m.link) ? <> · <a href={m.link} target="_blank" rel="noopener noreferrer" className="text-blue-hover hover:underline">link</a></> : ''}</small></span>
                  <DeleteButton kind="material" id={String(m.id)} label={m.title} />
                </li>
              ))}
            </ul>
          ) : <Empty>No materials yet.</Empty>}
          <p className="mt-3 text-xs text-muted">Uploading files (slides, PDFs) comes with Phase 6. For now you can add a topic with an https link.</p>
        </Section>
      </div>
    </>
  );
}
