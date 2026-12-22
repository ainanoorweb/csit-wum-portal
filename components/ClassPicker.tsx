import Link from 'next/link';

// Tabs to switch between the teacher's classes; keeps the page, changes ?class=
export function ClassPicker({ classes, current, path, extra = '' }: { classes: { section_id: string; class_name: string; course: { title: string } }[]; current: string; path: string; extra?: string }) {
  if (classes.length < 2) return null;
  return (
    <div className="mb-6 flex flex-wrap gap-2" role="tablist" aria-label="Class">
      {classes.map((c) => (
        <Link key={c.section_id} role="tab" aria-selected={c.section_id === current} href={`${path}?class=${encodeURIComponent(c.section_id)}${extra}`}
          className={`rounded-2xl border-2 px-4 py-2 text-left text-sm ${c.section_id === current ? 'border-ink bg-yellow' : 'border-ink/10 bg-white hover:border-ink/30'}`}>
          <b className="block">{c.course.title}</b><small className="text-muted">{c.class_name}</small>
        </Link>
      ))}
    </div>
  );
}
