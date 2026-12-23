'use client';
import { useEffect, useState } from 'react';

// days, hours and minutes left until the exam (from the device clock)
export function Countdown({ to }: { to: string }) {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => { setNow(Date.now()); const t = setInterval(() => setNow(Date.now()), 30000); return () => clearInterval(t); }, []);
  const left = now === null ? null : Math.max(0, new Date(to + 'T09:00:00+05:00').getTime() - now);
  const parts = left === null ? null : [[Math.floor(left / 86400000), 'days'], [Math.floor(left / 3600000) % 24, 'hours'], [Math.floor(left / 60000) % 60, 'minutes']] as const;
  return (
    <div className="flex gap-2" aria-live="off">
      {(parts ?? [[0, 'days'], [0, 'hours'], [0, 'minutes']]).map(([n, l]) => (
        <div key={l} className="min-w-[4.5rem] rounded-2xl bg-white/10 px-3 py-2 text-center">
          <p className="font-display text-4xl tabular-nums leading-none">{parts ? n : '–'}</p>
          <p className="mt-1 text-[11px] uppercase tracking-wider text-white/70">{l}</p>
        </div>
      ))}
    </div>
  );
}
