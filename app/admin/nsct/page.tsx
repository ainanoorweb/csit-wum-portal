import { requireRole } from '@/lib/auth/session.ts';
import { BankPage } from '@/components/nsct/BankPage.tsx';

export const metadata = { title: 'NSCT question bank' };

export default async function Bank({ searchParams }: { searchParams: Promise<{ course?: string; topic?: string }> }) {
  await requireRole('admin');
  const { course, topic } = await searchParams;
  return <BankPage base="/admin/nsct" course={course} topic={topic} />;
}
