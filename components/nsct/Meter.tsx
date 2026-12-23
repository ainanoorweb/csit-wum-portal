// a small progress bar: value out of 100
export function Meter({ value, tone = 'blue', label }: { value: number; tone?: 'blue' | 'yellow' | 'red' | 'green'; label?: string }) {
  const color = { blue: 'bg-blue', yellow: 'bg-yellow', red: 'bg-danger', green: 'bg-ok' }[tone];
  const v = Math.max(0, Math.min(100, Math.round(value)));
  return (
    <div className="h-2 w-full overflow-hidden rounded-full bg-sunk" role="meter" aria-valuemin={0} aria-valuemax={100} aria-valuenow={v} aria-label={label}>
      <div className={`bar-grow h-full rounded-full ${color}`} style={{ width: `${v}%` }} />
    </div>
  );
}
export const toneFor = (p: number, answered: number) => (!answered ? 'blue' : p >= 75 ? 'green' : p >= 60 ? 'yellow' : 'red') as 'blue' | 'yellow' | 'red' | 'green';
