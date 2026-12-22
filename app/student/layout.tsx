import { requireRole } from '@/lib/auth/session.ts';
import { PortalShell } from '@/components/PortalShell.tsx';

export const dynamic = 'force-dynamic';

const NAV = [
  { href: '/student', label: 'Dashboard' },
  { href: '/student/courses', label: 'My courses' },
  { href: '/student/timetable', label: 'Timetable' },
  { href: '/student/attendance', label: 'Attendance' },
  { href: '/student/assignments', label: 'Assignments' },
  { href: '/student/planner', label: 'GPA planner' },
  { href: '/student/results', label: 'Results' },
  { href: '/student/fees', label: 'Fees' },
  { href: '/student/requests', label: 'Requests' },
  { href: '/student/notices', label: 'Notices' },
  { href: '/student/nsct', label: 'NSCT practice' },
  { href: '/student/project', label: 'Final year project' },
  { href: '/student/evaluation', label: 'Rate teachers' },
];

// Every page under /student checks the role on the server before rendering.
export default async function Layout({ children }: { children: React.ReactNode }) {
  const me = await requireRole('student');
  return <PortalShell me={me} nav={NAV}>{children}</PortalShell>;
}
