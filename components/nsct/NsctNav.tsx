'use client';
import Link, { useLinkStatus } from 'next/link';
import { usePathname } from 'next/navigation';

const ITEMS = [
  { href: '/student/nsct', label: 'Overview' },
  { href: '/student/nsct/syllabus', label: 'Syllabus & notes' },
  { href: '/student/nsct/practice', label: 'Practice' },
  { href: '/student/nsct/mock', label: 'Mock test' },
  { href: '/student/nsct/progress', label: 'My progress' },
  { href: '/student/nsct/part-b', label: 'Part B' },
  { href: '/student/nsct/guide', label: 'Exam guide' },
];
const STATIC = new Set(['syllabus', 'practice', 'mock', 'progress', 'part-b', 'guide']);

function Pending() {
  const { pending } = useLinkStatus();
  return <span aria-hidden className={`tab-dot ${pending ? 'is-on' : ''}`} />;
}

// NSCT sub-menu. A course or topic page counts as "Syllabus & notes".
export function NsctNav() {
  const path = usePathname();
  const seg = path.split('/')[3];
  const current = !seg ? '/student/nsct' : STATIC.has(seg) ? `/student/nsct/${seg}` : '/student/nsct/syllabus';
  return (
    <nav aria-label="NSCT pages" className="mb-6">
      <ul className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1 [scrollbar-width:none] lg:flex-wrap">
        {ITEMS.map((it) => (
          <li key={it.href} className="shrink-0">
            <Link href={it.href} aria-current={it.href === current ? 'page' : undefined} className={`tab text-sm ${it.href === current ? 'is-active' : ''}`}>
              {it.label}<Pending />
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
