import type { Note } from '@/lib/nsct/facts.ts';
import { Rich, CodeBlock } from './Rich.tsx';

// One topic note: in one line, key points, an example, a table, trap and remember boxes, mistakes, summary.
export function NoteView({ note }: { note: Note }) {
  return (
    <article className="grid grid-cols-1 gap-8">
      <section id="in-one-line" className="card flex flex-col gap-3 sm:flex-row sm:items-start">
        <span className="shrink-0 rounded-full bg-yellow px-3 py-1 text-xs font-bold uppercase tracking-wider">In one line</span>
        <p className="text-lg font-medium leading-snug"><Rich text={note.oneLine} /></p>
      </section>
      {note.points?.length > 0 && (
        <section id="key-points">
          <h2 className="mb-3 text-xl font-bold">Key points</h2>
          <ul className="grid gap-2.5">
            {note.points.map((p, i) => <li key={i} className="flex gap-3 leading-relaxed"><span aria-hidden className="mt-2.5 size-1.5 shrink-0 rounded-full bg-blue" /><span><Rich text={p} /></span></li>)}
          </ul>
        </section>
      )}
      {note.code && (
        <section id="example">
          <h2 className="mb-3 text-xl font-bold">Example</h2>
          <CodeBlock {...note.code} />
        </section>
      )}
      {note.table && (
        <section id="at-a-glance">
          <h2 className="mb-3 text-xl font-bold">{note.table.caption ?? 'At a glance'}</h2>
          <div className="overflow-x-auto rounded-2xl border border-line bg-white">
            <table className="w-full min-w-[28rem] text-left text-sm">
              <thead className="bg-raised text-xs uppercase tracking-wider text-muted"><tr>{note.table.head.map((h) => <th key={h} className="px-4 py-2.5 font-semibold">{h}</th>)}</tr></thead>
              <tbody>{note.table.rows.map((r, i) => <tr key={i} className="border-t border-line">{r.map((c, j) => <td key={j} className={`px-4 py-2.5 align-top ${j === 0 ? 'font-semibold' : ''}`}><Rich text={c} /></td>)}</tr>)}</tbody>
            </table>
          </div>
        </section>
      )}
      {(note.trap || note.remember) && (
        <section className="grid gap-4 sm:grid-cols-2">
          {note.trap && <div className="rounded-3xl bg-ink p-5 text-white"><p className="mb-2 text-xs font-bold uppercase tracking-wider text-yellow">Exam trap</p><p className="leading-relaxed"><Rich text={note.trap} /></p></div>}
          {note.remember && <div className="rounded-3xl bg-yellow p-5"><p className="mb-2 text-xs font-bold uppercase tracking-wider">Remember</p><p className="font-medium leading-relaxed"><Rich text={note.remember} /></p></div>}
        </section>
      )}
      {note.mistakes && note.mistakes.length > 0 && (
        <section id="mistakes">
          <h2 className="mb-3 text-xl font-bold">Common mistakes</h2>
          <ul className="grid gap-2.5">{note.mistakes.map((m, i) => <li key={i} className="flex gap-3 leading-relaxed"><span aria-hidden className="font-bold text-danger">✕</span><span><Rich text={m} /></span></li>)}</ul>
        </section>
      )}
      {note.summary && note.summary.length > 0 && (
        <section id="summary" className="rounded-3xl border-2 border-ink p-5">
          <p className="mb-2 text-xs font-bold uppercase tracking-wider text-muted">Summary</p>
          <ul className="grid list-disc gap-1.5 pl-5">{note.summary.map((s, i) => <li key={i}><Rich text={s} /></li>)}</ul>
        </section>
      )}
    </article>
  );
}
