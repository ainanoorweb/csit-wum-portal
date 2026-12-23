import { requireRole } from '@/lib/auth/session.ts';
import { PortalShell } from '@/components/PortalShell.tsx';

export const dynamic = 'force-dynamic';

const NAV = [
  { href: '/teacher', label: 'Dashboard' },
  { href: '/teacher/attendance', label: 'Mark attendance' },
  { href: '/teacher/gradebook', label: 'Gradebook' },
  { href: '/teacher/assessments', label: 'Assessments' },
  { href: '/teacher/attention', label: 'Needs attention' },
  { href: '/teacher/advisees', label: 'Advisees' },
  { href: '/teacher/notices', label: 'Materials & notices' },
  { href: '/teacher/project', label: 'Projects' },
  { href: '/teacher/evaluation', label: 'Evaluation' },
  { href: '/teacher/nsct', label: 'NSCT bank' },
];

// Every page under /teacher checks the role on the server before rendering.
export default async function Layout({ children }: { children: React.ReactNode }) {
  const me = await requireRole('teacher');
  return <PortalShell me={me} nav={NAV}>{children}</PortalShell>;
}
