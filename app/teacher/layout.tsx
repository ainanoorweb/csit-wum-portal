import { requireRole } from '@/lib/auth/session.ts';
import { PortalShell } from '@/components/PortalShell.tsx';

export const dynamic = 'force-dynamic';

// Every page under /teacher checks the role on the server before rendering.
export default async function Layout({ children }: { children: React.ReactNode }) {
  const me = await requireRole('teacher');
  return <PortalShell me={me}>{children}</PortalShell>;
}
