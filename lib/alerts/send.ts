// Sends one email through Resend (resend.com) when RESEND_API_KEY and ALERT_FROM are set on the server.
// Addresses on reserved test domains (example.edu and the like) are never sent to.
import 'server-only';

export const emailReady = () => !!process.env.RESEND_API_KEY && !!process.env.ALERT_FROM;
import { isTestAddress } from './collect.ts';
export { isTestAddress };

export async function sendEmail(to: string, subject: string, text: string): Promise<'sent' | 'test-address' | 'not-set-up' | 'failed'> {
  if (isTestAddress(to)) return 'test-address';
  if (!emailReady()) return 'not-set-up';
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from: process.env.ALERT_FROM, to: [to], subject, text }),
  });
  return res.ok ? 'sent' : 'failed';
}
