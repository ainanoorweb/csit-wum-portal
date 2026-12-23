// Turns **bold** and `code` in note and question text into markup (no HTML is ever injected).
import { Fragment } from 'react';

export function Rich({ text }: { text: string }) {
  const parts = text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
  return (
    <>
      {parts.map((p, i) => p.startsWith('**') && p.endsWith('**') && p.length > 4 ? <b key={i}>{p.slice(2, -2)}</b>
        : p.startsWith('`') && p.endsWith('`') && p.length > 2 ? <code key={i} className="rounded bg-sunk px-1.5 py-0.5 font-mono text-[0.88em]">{p.slice(1, -1)}</code>
        : <Fragment key={i}>{p}</Fragment>)}
    </>
  );
}

export function CodeBlock({ lang, title, source, output }: { lang?: string; title?: string; source: string; output?: string }) {
  return (
    <figure className="overflow-hidden rounded-2xl bg-navy text-white shadow-[0_12px_32px_-18px_rgb(10_16_48/.6)]">
      <figcaption className="flex items-center justify-between gap-3 border-b border-white/10 px-4 py-2 text-xs">
        <span className="font-semibold">{title ?? 'Example'}</span>
        {lang && <span className="rounded-full bg-yellow px-2 py-0.5 font-bold uppercase text-ink">{lang}</span>}
      </figcaption>
      <pre className="overflow-x-auto px-4 py-3 font-mono text-[13px] leading-relaxed"><code>{source}</code></pre>
      {output && (
        <div className="border-t border-white/10 px-4 py-3">
          <p className="mb-1 text-[11px] font-bold uppercase tracking-wider text-white/50">Output</p>
          <pre className="overflow-x-auto font-mono text-[13px] leading-relaxed text-yellow-hi"><code>{output}</code></pre>
        </div>
      )}
    </figure>
  );
}
