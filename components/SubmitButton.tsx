'use client';
import { useFormStatus } from 'react-dom';

export function SubmitButton({ children, busy }: { children: React.ReactNode; busy: string }) {
  const { pending } = useFormStatus();
  return <button type="submit" className="btn-primary w-full" disabled={pending} aria-busy={pending}>{pending ? busy : children}</button>;
}
