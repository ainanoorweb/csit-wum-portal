// The daily scheduled run (app/api/alerts/route.ts). It has no signed-in user, so it needs the server key.
import 'server-only';
import { createAdminClient, hasServiceKey } from '@/lib/supabase/admin.ts';
import { collectAlerts } from './collect.ts';
import { sendEmail, emailReady } from './send.ts';

export async function runScheduledAlerts() {
  if (!hasServiceKey() || !emailReady()) return { sent: 0, note: 'Email or the server key is not set up.' };
  const supabase = createAdminClient();
  const { alerts } = await collectAlerts(supabase);
  let sent = 0;
  for (const a of alerts.filter((x) => !x.sent)) {
    if ((await sendEmail(a.email, a.subject, a.text)) === 'sent') {
      sent++;
      await supabase.from('alert_log').insert({ kind: a.kind, reg_no: a.reg_no, ref: a.ref });
    }
  }
  return { sent };
}
