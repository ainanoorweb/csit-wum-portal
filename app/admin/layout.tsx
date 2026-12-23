import { requireRole } from '@/lib/auth/session.ts';
import { PortalShell } from '@/components/PortalShell.tsx';

export const dynamic = 'force-dynamic';

const NAV = [
  { href: '/admin', label: 'Overview' },
  { href: '/admin/approvals', label: 'Approvals' },
  { href: '/admin/requests', label: 'Requests' },
  { href: '/admin/people', label: 'People & classes' },
  { href: '/admin/import', label: 'Import data' },
  { href: '/admin/projects', label: 'Projects' },
  { href: '/admin/evaluation', label: 'Evaluation' },
  { href: '/admin/nsct', label: 'NSCT bank' },
  { href: '/admin/alerts', label: 'Email alerts' },
  { href: '/admin/audit', label: 'Audit log' },
];

// Every page under /admin checks the role on the server before rendering.
export default async function Layout({ children }: { children: React.ReactNode }) {
  const me = await requireRole('admin');
  return <PortalShell me={me} nav={NAV}>{children}</PortalShell>;
}
