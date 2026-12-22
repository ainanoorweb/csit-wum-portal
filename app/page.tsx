import { redirect } from 'next/navigation';
import { getMe } from '@/lib/auth/session.ts';
import { HOME } from '@/lib/auth/roles.ts';

export const dynamic = 'force-dynamic';

export default async function Home() {
  const me = await getMe().catch(() => null);
  redirect(me ? HOME[me.role] : '/login');
}
