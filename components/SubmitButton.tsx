'use client';
import { useFormStatus } from 'react-dom';

export function SubmitButton({ children, busy, disabled = false, className = 'btn-primary w-full' }: { children: React.ReactNode; busy: string; disabled?: boolean; className?: string }) {
  const { pending } = useFormStatus();
  return <button type="submit" className={className} disabled={pending || disabled} aria-busy={pending}>{pending ? busy : children}</button>;
}
