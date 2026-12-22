'use client';
import Link, { useLinkStatus } from 'next/link';
import { usePathname } from 'next/navigation';

export type NavItem = { href: string; label: string };

// While a clicked tab's page loads, the tab shows a small pulsing dot straight away.
function Pending() {
  const { pending } = useLinkStatus();
  return <span aria-hidden className={`tab-dot ${pending ? 'is-on' : ''}`} />;
}

// Area menu: a row of tabs that scrolls sideways on phones, wraps on wide screens.
export function AreaNav({ items }: { items: NavItem[] }) {
  const path = usePathname();
  const root = items[0]?.href;
  return (
    <nav aria-label="Pages" className="mx-auto max-w-6xl px-3 pt-4 sm:px-5">
      <ul className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1 [scrollbar-width:none] lg:flex-wrap">
        {items.map((it) => {
          const on = it.href === root ? path === root : path === it.href || path.startsWith(it.href + '/');
          return (
            <li key={it.href} className="shrink-0">
              <Link href={it.href} aria-current={on ? 'page' : undefined} className={`tab ${on ? 'is-active' : ''}`}>
                {it.label}
                <Pending />
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
