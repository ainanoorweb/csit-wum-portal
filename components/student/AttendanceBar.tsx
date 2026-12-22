// Attendance % as a bar with a marker line at the minimum (e.g. 75%).
export function AttendanceBar({ percent, min, label }: { percent: number | null; min: number; label: string }) {
  const p = percent ?? 0;
  const low = percent != null && percent < min;
  return (
    <div>
      <div className="mb-1 flex items-baseline justify-between gap-3 text-sm">
        <span className="truncate font-semibold">{label}</span>
        <span className={`tabular-nums font-bold ${low ? 'text-danger' : ''}`}>{percent == null ? '-' : `${Math.round(p * 10) / 10}%`}</span>
      </div>
      <div className="relative h-3 rounded-full bg-sunk" role="img" aria-label={`${label}: ${percent == null ? 'no classes yet' : `${Math.round(p * 10) / 10}%`}, minimum ${min}%`}>
        <div className={`bar-grow h-full rounded-full ${low ? "bg-danger" : "bg-blue"}`} style={{ width: `${Math.min(p, 100)}%` }} />
        <div className="absolute -top-1 -bottom-1 w-0.5 rounded bg-ink" style={{ left: `${min}%` }} title={`Minimum ${min}%`} />
      </div>
    </div>
  );
}
