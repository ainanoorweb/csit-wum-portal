import { notFound } from 'next/navigation';
import Link from 'next/link';
import { loadCourses, loadBasics, niceDate } from '@/lib/student/load.ts';
import { PageTitle, Section, Badge, Empty } from '@/components/PortalShell.tsx';
import { fmt } from '@/lib/calc/index.ts';

export const metadata = { title: 'Course' };

const STATUS = { graded: 'green', open: 'yellow', scheduled: 'grey' } as const;

export default async function Course({ params }: { params: Promise<{ sectionId: string }> }) {
  const { sectionId } = await params;
  const { courses } = await loadCourses();
  const c = courses.find((x) => x.section.section_id === decodeURIComponent(sectionId));
  if (!c) notFound(); // not enrolled: same answer as a class that doesn't exist

  const { supabase } = await loadBasics();
  const { data: materials } = await supabase.from('materials').select('id, week, title, type, link, file_path').eq('section_id', c.section.section_id).order('week');
  const t = c.section.teacher;

  return (
    <>
      <Link href="/student/courses" className="text-sm font-semibold text-blue-hover hover:underline">← My courses</Link>
      <PageTitle kicker={`${c.section.course_code} · ${c.section.class_name}`} title={c.section.course.title} />

      <div className="grid gap-4 md:grid-cols-3">
        <div className="card md:col-span-2">
          <p className="text-sm font-semibold text-muted">Teacher</p>
          <p className="mt-1 text-xl font-bold">{t.name}</p>
          <p className="text-muted">{t.designation}</p>
          <dl className="mt-4 grid gap-x-6 gap-y-2 text-sm sm:grid-cols-3">
            <div><dt className="text-muted">Office</dt><dd className="font-semibold">{t.office ?? '-'}</dd></div>
            <div><dt className="text-muted">Office hours</dt><dd className="font-semibold">{t.office_hours ?? '-'}</dd></div>
            <div><dt className="text-muted">Email</dt><dd className="font-semibold break-all"><a className="hover:underline" href={`mailto:${t.email}`}>{t.email}</a></dd></div>
          </dl>
        </div>
        <div className="card">
          <p className="text-sm font-semibold text-muted">Marks so far</p>
          <p className="mt-1 font-display text-5xl">{fmt.pct(c.marks.percent)}</p>
          <p className="mt-1 text-sm text-muted">{c.marks.grade ? `Grade ${c.marks.grade.grade} · ` : ''}from {c.marks.markedWeight}% of {c.totalWeight}% marked so far</p>
        </div>
      </div>

      <Section title="Marks">
        <div className="card overflow-x-auto p-0">
          <table className="w-full min-w-[640px] text-sm">
            <thead className="text-left text-muted">
              <tr className="border-b border-line">
                <th className="px-5 py-3 font-semibold">Assessment</th><th className="px-3 py-3 font-semibold">Due</th>
                <th className="px-3 py-3 text-right font-semibold">Weight</th><th className="px-3 py-3 text-right font-semibold">Your marks</th>
                <th className="px-3 py-3 text-right font-semibold">Class average</th><th className="px-5 py-3 font-semibold">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {c.items.map((i) => (
                <tr key={i.assessment_id}>
                  <td className="px-5 py-3"><b>{i.title}</b><small className="block text-muted">{i.type}</small>{i.remarks && <small className="block">{i.remarks}</small>}</td>
                  <td className="px-3 py-3 whitespace-nowrap">{niceDate(i.due_date, { day: 'numeric', month: 'short' })}</td>
                  <td className="px-3 py-3 text-right tabular-nums">{i.weightage}%</td>
                  <td className="px-3 py-3 text-right tabular-nums font-semibold">{i.obtained == null ? '-' : `${i.obtained} / ${i.total_marks}`}</td>
                  <td className="px-3 py-3 text-right tabular-nums text-muted">{i.classAverage == null ? '-' : `${Math.round(i.classAverage * 10) / 10} / ${i.total_marks}`}</td>
                  <td className="px-5 py-3"><Badge tone={STATUS[i.status as keyof typeof STATUS] ?? 'grey'}>{i.status === 'graded' ? 'Marked' : i.status === 'open' ? 'Open' : 'Scheduled'}</Badge></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Section>

      <Section title="Weekly topics and materials">
        {materials?.length ? (
          <ol className="grid gap-2 sm:grid-cols-2">
            {materials.map((m) => (
              <li key={m.id} className="card flex items-center gap-4 p-4">
                <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-yellow-tint text-center leading-none"><small className="text-[10px] font-semibold text-muted">WEEK</small><b className="font-display text-xl">{m.week}</b></span>
                <span className="min-w-0"><b className="block">{m.title}</b><small className="text-muted">{m.type}</small>
                  {m.file_path && <a href={`/files/material/${m.id}`} className="ml-2 text-sm font-semibold text-blue-hover hover:underline">Download</a>}
                  {m.link && /^https?:\/\//.test(m.link) && <a href={m.link} target="_blank" rel="noopener noreferrer" className="ml-2 text-sm font-semibold text-blue-hover hover:underline">Open</a>}</span>
              </li>
            ))}
          </ol>
        ) : <Empty>No materials posted yet.</Empty>}
      </Section>
    </>
  );
}
