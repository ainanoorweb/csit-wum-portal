// Daily email alerts. Call with the header "Authorization: Bearer <CRON_SECRET>"
// (Vercel Cron does this by itself when CRON_SECRET is set; see vercel.json).
import { NextResponse } from 'next/server';
import { timingSafeEqual } from 'node:crypto';
import { runScheduledAlerts } from '@/lib/alerts/scheduled.ts';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET ?? '';
  const got = Buffer.from(req.headers.get('authorization') ?? '');
  const want = Buffer.from(`Bearer ${secret}`);
  if (secret.length < 16 || got.length !== want.length || !timingSafeEqual(got, want)) {
    return NextResponse.json({ error: 'Not allowed' }, { status: 401 });
  }
  return NextResponse.json(await runScheduledAlerts());
}
