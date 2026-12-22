import { loadClasses, loadBasics, pick } from '@/lib/teacher/load.ts';
import { weightCheck } from '@/lib/teacher/summary.ts';
import { PageTitle, Section, Empty, Badge } from '@/components/PortalShell.tsx';
import { ClassPicker } from '@/components/ClassPicker.tsx';
import { niceDate } from '@/lib/dates.ts';
import { AssessmentForm, AssessmentButtons } from './AssessmentForms.tsx';

export const metadata = { title: 'Assessments' };

const STATUS = { scheduled: ['grey', 'Not published'], open: ['yellow', 'Open'], graded: ['green', 'Graded'] } as const;

export default async function Assessments({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const [{ classes }, { supabase }] = await Promise.all([loadClasses(), loadBasics()]);
  if (!classes.length) return <><PageTitle kicker="Assessments" title="Assessments" /><Empty>You have no classes this term.</Empty></>;
  const c = pick(classes, sp.class);
  const w = weightCheck(c.assessments);
  const locked = c.marks_status === 'submitted' || c.marks_status === 'approved';
  const { data: subs } = await supabase.from('submissions').select('id, assessment_id, reg_no, file_name, file_size, submitted_at').in('assessment_id', c.assessments.map((a) => a.assessment_id)).order('submitted_at');
  const nameOf = (reg: string) => c.roster.find((s) => s.reg_no === reg)?.name ?? reg;

  return (
    <>
      <PageTitle kicker="Assessments" title={c.course.title}>{c.class_name}. Publish an assessment to show it to students as open.</PageTitle>
      <ClassPicker classes={classes} current={c.section_id} path="/teacher/assessments" />
      <p className={`${w.ok ? 'alert-ok' : 'alert-error'} mb-6`}>
        {w.ok ? 'Weights add up to 100%.' : `Weights add up to ${w.total}%, not 100%. ${w.total < 100 ? `${Math.round((100 - w.total) * 100) / 100}% is missing.` : `${Math.round((w.total - 100) * 100) / 100}% too much.`}`}
      </p>
      {locked && <p className="alert-ok mb-6">The marks sheet is {c.marks_status}, so assessments can&apos;t be changed.</p>}

      <ul className="grid gap-3">
        {c.assessments.map((a) => {
          const [tone, label] = STATUS[a.status as keyof typeof STATUS] ?? ['grey', a.status];
          const marked = c.marks.filter((m) => m.assessment_id === a.assessment_id).length;
          const list = (subs ?? []).filter((s) => s.assessment_id === a.assessment_id);
          return (
            <li key={a.assessment_id} className="card p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div><b className="text-lg">{a.title}</b> <Badge tone={tone}>{label}</Badge>
                  <p className="text-sm text-muted">{a.type} · out of {a.total_marks} · {a.weightage}% · due {niceDate(a.due_date)} · {marked}/{c.roster.length} marked</p></div>
                {!locked && <AssessmentButtons a={a} hasMarks={marked > 0} />}
              </div>
              {!locked && (
                <details className="mt-3">
                  <summary className="cursor-pointer text-sm font-semibold text-blue-hover">Edit</summary>
                  <div className="mt-3"><AssessmentForm sectionId={c.section_id} a={a} /></div>
                </details>
              )}
              {(a.type === 'Assignment' || list.length > 0) && (
                <details className="mt-3">
                  <summary className="cursor-pointer text-sm font-semibold">Submissions ({list.length} of {c.roster.length})</summary>
                  {list.length > 0 && list.length < c.roster.length && <p className="mt-2 text-sm text-muted">Not submitted: {c.roster.filter((st) => !list.some((x) => x.reg_no === st.reg_no)).map((st) => st.name).join(', ')}</p>}
                  {list.length ? (
                    <ul className="mt-2 divide-y divide-line text-sm">
                      {list.map((s) => <li key={s.reg_no} className="flex flex-wrap justify-between gap-2 py-2"><span>{nameOf(s.reg_no)} <small className="text-muted">{s.reg_no}</small></span>
                        <span className="text-muted"><a href={`/files/submission/${s.id}`} className="font-semibold text-blue-hover hover:underline">{s.file_name}</a> · {Math.max(1, Math.round(s.file_size / 1024))} KB · {new Date(s.submitted_at).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Karachi' })}</span></li>)}
                    </ul>
                  ) : <p className="mt-2 text-sm text-muted">No submissions yet.</p>}
                </details>
              )}
            </li>
          );
        })}
      </ul>

      {!locked && (
        <Section title="Add an assessment">
          <div className="card"><AssessmentForm sectionId={c.section_id} /></div>
        </Section>
      )}
    </>
  );
}
