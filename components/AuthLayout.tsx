import Link from 'next/link';
import { Crest } from './Crest.tsx';

// Two-panel layout for login and password pages; stacks on phones.
export function AuthLayout({ title, intro, children }: { title: string; intro?: string; children: React.ReactNode }) {
  return (
    <main className="grid min-h-dvh lg:grid-cols-[1.05fr_1fr]">
      <section className="relative flex flex-col justify-between overflow-hidden bg-blue px-6 py-6 text-white sm:px-10 lg:py-10">
        <Link href="/login" className="flex items-center gap-3 self-start rounded-full bg-white/95 py-1.5 pl-1.5 pr-4 text-ink shadow-sm">
          <Crest size={40} />
          <span className="leading-tight"><b className="block text-sm">Institute of CS &amp; IT</b><small className="text-xs text-muted">The Women University Multan</small></span>
        </Link>
        <div className="my-6 lg:my-0">
          <p className="mb-3 inline-block rounded-full bg-yellow px-3 py-1 text-xs font-bold uppercase tracking-wider text-ink">Portal</p>
          <h1 className="font-display text-[clamp(2.6rem,8vw,7.5rem)] uppercase leading-[0.88]">Students<br />Teachers<br />&amp; HOD</h1>
        </div>
        <p className="hidden max-w-sm text-sm text-white/80 lg:block">Accounts are created by the department. There is no public sign-up.</p>
        <div aria-hidden className="pointer-events-none absolute -bottom-24 -right-24 size-80 rounded-full border-[40px] border-white/10" />
      </section>
      <section className="flex items-center justify-center px-5 py-10 sm:px-10">
        <div className="w-full max-w-md">
          <h2 className="font-display text-4xl uppercase tracking-wide">{title}</h2>
          {intro && <p className="mt-2 text-muted">{intro}</p>}
          <div className="mt-8">{children}</div>
        </div>
      </section>
    </main>
  );
}
