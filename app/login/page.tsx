import { redirect } from 'next/navigation';
import { AuthLayout } from '@/components/AuthLayout.tsx';
import { getMe } from '@/lib/auth/session.ts';
import { HOME, safeNext } from '@/lib/auth/roles.ts';
import { LoginForm } from './LoginForm.tsx';

export const metadata = { title: 'Sign in' };

const NOTICES: Record<string, string> = {
  signed_out: 'You have signed out.',
  link_expired: 'That link has expired or was already used. Please ask for a new one.',
};

export default async function LoginPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const me = await getMe().catch(() => null);
  if (me) redirect(HOME[me.role]);
  const notice = sp.signed_out ? NOTICES.signed_out : sp.error === 'link_expired' ? NOTICES.link_expired : undefined;
  return (
    <AuthLayout title="Sign in" intro="Use the email and password the department gave you.">
      <LoginForm next={safeNext(sp.next, '')} notice={notice} />
    </AuthLayout>
  );
}
