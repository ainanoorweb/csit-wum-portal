import { loadBasics } from '@/lib/admin/load.ts';
import { collectAlerts, DEADLINE_DAYS } from '@/lib/alerts/collect.ts';
import { emailReady, isTestAddress } from '@/lib/alerts/send.ts';
import { hasServiceKey } from '@/lib/supabase/admin.ts';
import { PageTitle, Section, Empty, Badge, Stat } from '@/components/PortalShell.tsx';
import { SendAlerts } from './SendAlerts.tsx';

export const metadata = { title: 'Email alerts' };

export default async function Alerts() {
  const { supabase } = await loadBasics();
  const { alerts, today } = await collectAlerts(supabase);
  const waiting = alerts.filter((a) => !a.sent);
  const low = alerts.filter((a) => a.kind === 'low_attendance'), due = alerts.filter((a) => a.kind === 'deadline');
  const ready = emailReady();
  return (
    <>
      <PageTitle kicker="Email alerts" title="Email alerts">
        Students get an email when their attendance in a class is below the minimum (at most once a week per class) and when an assignment is due within {DEADLINE_DAYS} days and they have not uploaded it. The same alert is never sent twice.
      </PageTitle>
      <div className="grid gap-4 sm:grid-cols-3">
        <Stat label="Low attendance" value={low.length} hint="alerts for today" />
        <Stat label="Deadlines" value={due.length} hint={`due within ${DEADLINE_DAYS} days, not uploaded`} />
        <Stat label="Not sent yet" value={waiting.length} />
      </div>
      <div className="card mt-6 grid gap-3 text-sm">
        <p><b>Email service:</b> {ready ? 'set up.' : 'not set up. Add RESEND_API_KEY and ALERT_FROM (a sender address on your own domain) on the server.'}</p>
        <p><b>Daily automatic run:</b> {hasServiceKey() && ready ? 'ready (needs CRON_SECRET on the host).' : 'needs the email service, SUPABASE_SERVICE_ROLE_KEY and CRON_SECRET on the server.'}</p>
        <p className="text-muted">Addresses on test domains such as example.edu are never emailed, so the dummy data is safe.</p>
        <SendAlerts disabled={!ready || !waiting.length} count={waiting.length} />
      </div>
      <Section title={`Alerts for ${today}`}>
        {alerts.length ? (
          <ul className="card divide-y divide-line p-0">
            {alerts.map((a) => (
              <li key={`${a.kind}|${a.reg_no}|${a.ref}`} className="grid gap-1 px-5 py-3 text-sm">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span><b>{a.name}</b> <small className="text-muted">{a.reg_no} · {a.email}</small></span>
                  <span className="flex gap-1">{a.kind === 'deadline' ? <Badge tone="yellow">Deadline</Badge> : <Badge tone="red">Attendance</Badge>}
                    {a.sent ? <Badge tone="green">Sent</Badge> : isTestAddress(a.email) ? <Badge>Test address</Badge> : <Badge tone="blue">Waiting</Badge>}</span>
                </div>
                <details><summary className="cursor-pointer">{a.subject}</summary><pre className="mt-2 whitespace-pre-wrap rounded-xl bg-raised p-3 font-sans">{a.text}</pre></details>
              </li>
            ))}
          </ul>
        ) : <Empty>No alerts today.</Empty>}
      </Section>
    </>
  );
}
