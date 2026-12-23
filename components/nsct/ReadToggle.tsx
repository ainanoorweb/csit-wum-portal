'use client';
import { useState, useTransition } from 'react';
import { setRead } from '@/lib/nsct/actions.ts';

// "Mark as read": saved for the student, shown as ticks on the course page
export function ReadToggle({ topicId, read, compact = false }: { topicId: string; read: boolean; compact?: boolean }) {
  const [on, setOn] = useState(read);
  const [busy, start] = useTransition();
  const flip = () => start(async () => { const next = !on; setOn(next); const r = await setRead(topicId, next); if ('error' in r) setOn(!next); });
  if (compact) return (
    <button onClick={flip} disabled={busy} aria-pressed={on} title={on ? 'Read: tap to undo' : 'Mark as read'}
      className={`grid size-7 shrink-0 place-items-center rounded-full border-2 text-sm transition ${on ? 'border-ok bg-ok text-white' : 'border-ink/20 bg-white text-transparent hover:border-ink/50'}`}>✓</button>
  );
  return (
    <button onClick={flip} disabled={busy} aria-pressed={on} className={on ? 'btn border-2 border-ok bg-ok-tint text-ok' : 'btn-ghost'}>
      {on ? '✓ Marked as read' : 'Mark as read'}
    </button>
  );
}
