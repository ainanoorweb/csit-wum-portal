import { loadBasics, niceDate } from '@/lib/student/load.ts';
import { PageTitle, Badge, Empty } from '@/components/PortalShell.tsx';
import { termOrder } from '@/lib/calc/index.ts';

export const metadata = { title: 'Fees' };

const pkr = (n: number) => `PKR ${Number(n).toLocaleString('en-PK')}`;

export default async function Fees() {
  const { supabase, me, today } = await loadBasics();
  const { data } = await supabase.from('fees').select('challan_no, term, amount, due_date, status').eq('reg_no', me.regNo!);
  const rows = (data ?? []).sort((a, b) => termOrder(b.term) - termOrder(a.term));
  return (
    <>
      <PageTitle kicker="Fees" title="Fee challans">Pay at the bank with your challan number. There is no online payment in the portal.</PageTitle>
      {rows.length ? (
        <ul className="grid gap-4 md:grid-cols-2">
          {rows.map((f) => {
            const overdue = f.status === 'Unpaid' && f.due_date < today;
            return (
              <li key={f.challan_no} className="card">
                <div className="flex items-start justify-between gap-3">
                  <div><p className="text-sm font-semibold text-muted">{f.term}</p><p className="mt-1 font-display text-4xl">{pkr(f.amount)}</p></div>
                  {f.status === 'Paid' ? <Badge tone="green">Paid</Badge> : <Badge tone={overdue ? 'red' : 'yellow'}>{overdue ? 'Overdue' : 'Unpaid'}</Badge>}
                </div>
                <dl className="mt-4 grid grid-cols-2 gap-2 text-sm">
                  <div><dt className="text-muted">Challan number</dt><dd className="font-semibold tabular-nums">{f.challan_no}</dd></div>
                  <div><dt className="text-muted">Due date</dt><dd className="font-semibold">{niceDate(f.due_date)}</dd></div>
                </dl>
              </li>
            );
          })}
        </ul>
      ) : <Empty>No fee challans.</Empty>}
    </>
  );
}
