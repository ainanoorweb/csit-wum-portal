import { requireRole } from '@/lib/auth/session.ts';
import { BankPage } from '@/components/nsct/BankPage.tsx';

export const metadata = { title: 'NSCT question bank' };

export default async function Bank({ searchParams }: { searchParams: Promise<{ course?: string; topic?: string }> }) {
  await requireRole('teacher');
  const { course, topic } = await searchParams;
  return <BankPage base="/teacher/nsct" course={course} topic={topic} />;
}
