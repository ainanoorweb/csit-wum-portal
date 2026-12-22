import Link from 'next/link';
import { Crest } from './Crest.tsx';
import { Suspense } from 'react';
import { AreaNav, type NavItem } from './AreaNav.tsx';
import { NavProgress } from './NavProgress.tsx';
import { ROLE_LABEL } from '@/lib/auth/roles.ts';
import type { Me } from '@/lib/auth/session.ts';

// Header for every signed-in page: logo, who is signed in, sign out.
export function PortalShell({ me, nav, children }: { me: Me; nav?: NavItem[]; children: React.ReactNode }) {
  const initials = me.name.replace(/^(Dr|Mr|Ms|Mrs|Prof)\.?\s+/i, '').split(/\s+/).filter((w) => /^[a-z]/i.test(w)).map((w) => w[0]).slice(0, 2).join('').toUpperCase();
  return (
    <div className="min-h-dvh">
      <Suspense><NavProgress /></Suspense>
      <header className="sticky top-0 z-20 px-3 pt-3 sm:px-5">
        <div className="mx-auto flex h-16 max-w-6xl items-center gap-3 rounded-full border border-white/70 bg-white/85 pl-2 pr-2 shadow-[0_8px_30px_-12px_rgb(10_16_48/.3)] backdrop-blur-xl sm:pr-3">
          <Link href="/" className="flex min-w-0 items-center gap-2.5 rounded-full pr-2">
            <Crest size={44} />
            <span className="min-w-0 leading-tight">
              <b className="block truncate text-sm">Institute of CS &amp; IT</b>
              <small className="block truncate text-xs text-muted">Portal</small>
            </span>
          </Link>
          <div className="ml-auto flex items-center gap-2 sm:gap-3">
            <div className="hidden text-right leading-tight sm:block">
              <b className="block max-w-[14rem] truncate text-sm">{me.name}</b>
              <small className="text-xs text-muted">{ROLE_LABEL[me.role]}{me.regNo ? ` · ${me.regNo}` : me.employeeId ? ` · ${me.employeeId}` : ''}</small>
            </div>
            <span aria-hidden className="avatar grid size-10 place-items-center rounded-full bg-blue font-bold text-white">{initials || '?'}</span>
            <form action="/logout" method="post">
              <button className="btn-ghost min-h-10 px-4 text-sm" type="submit">Sign out</button>
            </form>
          </div>
        </div>
      </header>
      {nav && <AreaNav items={nav} />}
      <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6 sm:py-8">{children}</main>
    </div>
  );
}

export function PageTitle({ kicker, title, children }: { kicker: string; title: string; children?: React.ReactNode }) {
  return (
    <div className="mb-8">
      <p className="mb-2 inline-block rounded-full bg-yellow px-3 py-1 text-xs font-bold uppercase tracking-wider">{kicker}</p>
      <h1 className="font-display text-[clamp(2.4rem,6vw,4.5rem)] uppercase leading-[0.92]">{title}</h1>
      {children && <div className="mt-3 max-w-2xl text-muted">{children}</div>}
    </div>
  );
}

export function Stat({ label, value, hint }: { label: string; value: React.ReactNode; hint?: string }) {
  return (
    <div className="card">
      <p className="text-sm font-semibold text-muted">{label}</p>
      <p className="mt-1 font-display text-4xl">{value}</p>
      {hint && <p className="mt-1 text-sm text-muted">{hint}</p>}
    </div>
  );
}

export function Notice({ show, children }: { show: boolean; children: React.ReactNode }) {
  return show ? <p className="alert-ok mb-6" role="status">{children}</p> : null;
}

export function Section({ title, action, children }: { title: string; action?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="mt-10 first:mt-0">
      <div className="mb-3 flex items-baseline justify-between gap-3">
        <h2 className="text-lg font-bold">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}

export function Empty({ children }: { children: React.ReactNode }) {
  return <p className="rounded-2xl border border-dashed border-ink/20 bg-white/50 px-5 py-6 text-center text-muted">{children}</p>;
}

const TONES = { blue: 'bg-blue-tint text-blue-deep', yellow: 'bg-yellow-tint text-ink', red: 'bg-danger-tint text-danger', green: 'bg-ok-tint text-ok', grey: 'bg-sunk text-muted' } as const;
export function Badge({ tone = 'grey', children }: { tone?: keyof typeof TONES; children: React.ReactNode }) {
  return <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ${TONES[tone]}`}>{children}</span>;
}
