import Link from 'next/link';
import { notFound } from 'next/navigation';
import { requireRole } from '@/lib/auth/session.ts';
import { createClient } from '@/lib/supabase/server.ts';
import { PartBWriter } from '@/components/nsct/PartBWriter.tsx';

export const metadata = { title: 'Part B scenario' };

export default async function Scenario({ params }: { params: Promise<{ id: string }> }) {
  await requireRole('student');
  const { id } = await params;
  const supabase = await createClient();
  const { data: s } = await supabase.from('nsct_scenarios').select('id, area, title, problem').eq('id', id.toUpperCase().slice(0, 20)).maybeSingle();
  if (!s) notFound();
  return (
    <>
      <nav className="mb-3 text-sm text-muted"><Link href="/student/nsct/part-b" className="hover:underline">Part B</Link> / {s.title}</nav>
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] lg:items-start">
        <section className="rounded-[2rem] bg-ink p-6 text-white lg:sticky lg:top-4">
          <p className="mb-2 text-xs font-bold uppercase tracking-wider text-yellow">{s.area} · scenario</p>
          <h1 className="font-display text-4xl uppercase leading-[0.95]">{s.title}</h1>
          <p className="mt-4 leading-relaxed text-white/85">{s.problem}</p>
          <p className="mt-4 text-sm text-white/60">Write a prompt, not the solution. Tell the AI who it is, the context, exactly what to produce, how to test it, and its limits.</p>
        </section>
        <PartBWriter scenario={s.id} />
      </div>
    </>
  );
}
