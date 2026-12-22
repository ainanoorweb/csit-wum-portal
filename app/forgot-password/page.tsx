import { AuthLayout } from '@/components/AuthLayout.tsx';
import { ForgotForm } from './ForgotForm.tsx';

export const metadata = { title: 'Reset password' };

export default function ForgotPage() {
  return (
    <AuthLayout title="Reset password" intro="We'll email you a link to choose a new password.">
      <ForgotForm />
    </AuthLayout>
  );
}
