import Link from 'next/link';
import { loadBasics } from '@/lib/admin/load.ts';
import { PageTitle, Section, Badge, Empty } from '@/components/PortalShell.tsx';
import { hasServiceKey } from '@/lib/supabase/admin.ts';
import { RecordForm, EnrolForm, UnenrolButton, LoginToggle, CreateLoginForm, type Field } from './RecordForm.tsx';

export const metadata = { title: 'People and classes' };

const TABS = [['students', 'Students'], ['teachers', 'Teachers'], ['courses', 'Courses'], ['sections', 'Classes'], ['enrolments', 'Enrolments'], ['logins', 'Login accounts']] as const;
const opts = (xs: string[]) => xs.map((x) => ({ value: x, label: x }));

export default async function People({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const tab = TABS.some(([k]) => k === sp.tab) ? sp.tab! : 'students';
  const { supabase, term, me } = await loadBasics();
  const [{ data: students }, { data: teachers }, { data: courses }, { data: sections }] = await Promise.all([
    supabase.from('students').select('*').order('reg_no'),
    supabase.from('teachers').select('*').order('employee_id'),
    supabase.from('courses').select('*').order('course_code'),
    supabase.from('sections').select('*, course:courses(title), teacher:teachers(name)').order('section_id'),
  ]);
  const teacherOpts = (teachers ?? []).map((t) => ({ value: t.employee_id, label: `${t.employee_id} · ${t.name}` }));
  const courseOpts = (courses ?? []).map((c) => ({ value: c.course_code, label: `${c.course_code} · ${c.title}` }));

  const F: Record<string, Field[]> = {
    students: [
      { name: 'reg_no', label: 'Reg no' }, { name: 'name', label: 'Name', wide: true }, { name: 'email', label: 'Email', type: 'email' },
      { name: 'program', label: 'Program', type: 'select', options: opts(['BSCS', 'BSIT']) }, { name: 'batch', label: 'Batch' },
      { name: 'semester', label: 'Semester', type: 'number' }, { name: 'section', label: 'Section' },
      { name: 'advisor_id', label: 'Advisor', type: 'select', options: teacherOpts },
      { name: 'status', label: 'Status', type: 'select', options: opts(['Active', 'Frozen', 'Dropped', 'Graduated']) },
    ],
    teachers: [
      { name: 'employee_id', label: 'Employee ID' }, { name: 'name', label: 'Name', wide: true }, { name: 'email', label: 'Email', type: 'email' },
      { name: 'designation', label: 'Designation' }, { name: 'office', label: 'Office', required: false }, { name: 'office_hours', label: 'Office hours', required: false, wide: true },
    ],
    courses: [
      { name: 'course_code', label: 'Course code' }, { name: 'title', label: 'Title', wide: true }, { name: 'credit_hours', label: 'Credit hours', type: 'number' },
      { name: 'semester', label: 'Semester', type: 'number' },
      { name: 'prerequisite', label: 'Prerequisite', type: 'select', options: [{ value: '', label: 'None' }, ...courseOpts], required: false },
    ],
    sections: [
      { name: 'section_id', label: 'Class ID (e.g. CS311-CS5A)' }, { name: 'course_code', label: 'Course', type: 'select', options: courseOpts },
      { name: 'class_name', label: 'Class name (e.g. BSCS-5A)' }, { name: 'teacher_id', label: 'Teacher', type: 'select', options: teacherOpts },
      { name: 'term', label: 'Term' }, { name: 'planned_classes', label: 'Planned classes', type: 'number' },
    ],
  };
  const KEY: Record<string, string> = { students: 'reg_no', teachers: 'employee_id', courses: 'course_code', sections: 'section_id' };
  const LIST: Record<string, Record<string, unknown>[]> = { students: students ?? [], teachers: teachers ?? [], courses: courses ?? [], sections: sections ?? [] };
  const line = (t: string, r: Record<string, unknown>) => {
    if (t === 'students') return <><b>{String(r.name)}</b> <small className="text-muted">{String(r.reg_no)} · {String(r.program)} {String(r.semester)}{String(r.section)}</small> {r.status !== 'Active' && <Badge tone="red">{String(r.status)}</Badge>}</>;
    if (t === 'teachers') return <><b>{String(r.name)}</b> <small className="text-muted">{String(r.employee_id)} · {String(r.designation)}</small></>;
    if (t === 'courses') return <><b>{String(r.title)}</b> <small className="text-muted">{String(r.course_code)} · {String(r.credit_hours)} credit hours</small></>;
    const s = r as { section_id: string; class_name: string; term: string; course: { title: string }; teacher: { name: string } };
    return <><b>{s.course.title}</b> <small className="text-muted">{s.section_id} · {s.class_name} · {s.teacher.name} · {s.term}</small></>;
  };

  let body: React.ReactNode;
  if (KEY[tab]) {
    body = (
      <>
        <Section title={`Add ${tab === 'sections' ? 'a class' : tab.replace(/s$/, '')}`}><div className="card"><RecordForm table={tab} fields={F[tab]} keyField={KEY[tab]} /></div></Section>
        <Section title={`${LIST[tab].length} ${tab === 'sections' ? 'classes' : tab}`}>
          {LIST[tab].length ? (
            <ul className="card divide-y divide-line p-0">
              {LIST[tab].map((r) => (
                <li key={String(r[KEY[tab]])} className="px-5 py-3">
                  <details><summary className="cursor-pointer">{line(tab, r)}</summary>
                    <div className="mt-3"><RecordForm table={tab} fields={F[tab]} record={r} keyField={KEY[tab]} /></div></details>
                </li>
              ))}
            </ul>
          ) : <Empty>Nothing yet.</Empty>}
          {tab === 'students' && <p className="mt-3 text-sm text-muted">To deactivate a student, set their status to Frozen, Dropped or Graduated, and turn off their login on the Login accounts tab.</p>}
          {tab === 'teachers' && <p className="mt-3 text-sm text-muted">To deactivate a teacher, turn off their login on the Login accounts tab and move their classes to another teacher.</p>}
        </Section>
      </>
    );
  } else if (tab === 'enrolments') {
    const current = (sections ?? []).filter((s) => s.term === term);
    const sec = current.find((s) => s.section_id === sp.class) ?? current[0];
    const { data: enr } = sec ? await supabase.from('enrolments').select('reg_no, student:students(name, status)').eq('section_id', sec.section_id).order('reg_no') : { data: [] };
    const inClass = new Set((enr ?? []).map((e) => e.reg_no));
    body = sec ? (
      <>
        <div className="mb-4 flex flex-wrap gap-2">{current.map((s) => (
          <Link key={s.section_id} href={`/admin/people?tab=enrolments&class=${encodeURIComponent(s.section_id)}`}
            className={`rounded-2xl border-2 px-3 py-1.5 text-sm ${s.section_id === sec.section_id ? 'border-ink bg-yellow' : 'border-ink/10 bg-white'}`}>{s.course.title} <small>{s.class_name}</small></Link>
        ))}</div>
        <div className="card mb-4"><EnrolForm sectionId={sec.section_id} students={(students ?? []).filter((s) => !inClass.has(s.reg_no) && s.status === 'Active')} /></div>
        <ul className="card divide-y divide-line p-0">
          {((enr ?? []) as unknown as { reg_no: string; student: { name: string; status: string } }[]).map((e) => (
            <li key={e.reg_no} className="flex items-center justify-between gap-3 px-5 py-2.5"><span><b>{e.student.name}</b> <small className="text-muted">{e.reg_no}</small></span>
              <UnenrolButton sectionId={sec.section_id} regNo={e.reg_no} /></li>
          ))}
        </ul>
      </>
    ) : <Empty>No classes this term.</Empty>;
  } else {
    const { data: profs } = await supabase.from('profiles').select('user_id, role, reg_no, employee_id, active, student:students(name), teacher:teachers(name)').order('role');
    body = (
      <>
        <Section title="Create a login"><div className="card"><CreateLoginForm enabled={hasServiceKey()} /></div></Section>
        <Section title={`${profs?.length ?? 0} accounts`}>
          <ul className="card divide-y divide-line p-0">
            {((profs ?? []) as unknown as { user_id: string; role: string; reg_no: string | null; employee_id: string | null; active: boolean; student: { name: string } | null; teacher: { name: string } | null }[]).map((p) => (
              <li key={p.user_id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3">
                <span><b>{p.student?.name ?? p.teacher?.name ?? 'HOD / Admin'}</b> <small className="text-muted capitalize">{p.role}{p.reg_no ? ` · ${p.reg_no}` : ''}{p.employee_id ? ` · ${p.employee_id}` : ''}</small>
                  {' '}{p.active ? <Badge tone="green">On</Badge> : <Badge tone="red">Off</Badge>}{p.user_id === me.userId && <small className="ml-2 text-muted">(you)</small>}</span>
                {p.user_id !== me.userId && <LoginToggle userId={p.user_id} active={p.active} />}
              </li>
            ))}
          </ul>
        </Section>
      </>
    );
  }

  return (
    <>
      <PageTitle kicker="People and classes" title="People and classes">Add and edit students, teachers, courses, classes and enrolments. Every change is checked with the same rules as the import.</PageTitle>
      <div className="mb-6 flex flex-wrap gap-2" role="tablist">
        {TABS.map(([k, l]) => <Link key={k} role="tab" aria-selected={tab === k} href={`/admin/people?tab=${k}`} className={`rounded-full px-4 py-2 text-sm font-semibold ${tab === k ? 'bg-ink text-white' : 'bg-white/70 hover:bg-white'}`}>{l}</Link>)}
      </div>
      {body}
    </>
  );
}
