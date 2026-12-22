import { redirect } from 'next/navigation';
import { AuthLayout } from '@/components/AuthLayout.tsx';
import { createClient } from '@/lib/supabase/server.ts';
import { ResetForm } from './ResetForm.tsx';

export const metadata = { title: 'Choose a new password' };
export const dynamic = 'force-dynamic';

async function currentUser() {
  try { return (await (await createClient()).auth.getUser()).data.user; } catch { return null; }
}

// Opened from the reset email (via /auth/callback) or by a signed-in user.
export default async function ResetPage() {
  const user = await currentUser();
  if (!user) redirect('/login?error=link_expired');
  return (
    <AuthLayout title="New password" intro="Choose a new password for your portal account.">
      <ResetForm />
    </AuthLayout>
  );
}
