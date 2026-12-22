// Which pages each role may open. Checked on the server in middleware and in each
// area's layout; the database's row level security is the final check.
export type Role = 'student' | 'teacher' | 'admin';

export const HOME: Record<Role, string> = { student: '/student', teacher: '/teacher', admin: '/admin' };
export const ROLE_LABEL: Record<Role, string> = { student: 'Student', teacher: 'Teacher', admin: 'HOD / Admin' };

export const PUBLIC_PATHS = ['/login', '/forgot-password', '/auth/callback', '/api/alerts']; // /api/alerts checks its own secret

export function isPublic(path: string) {
  return PUBLIC_PATHS.some((p) => path === p || path.startsWith(p + '/'));
}

export function areaOf(path: string): Role | null {
  const seg = path.split('/')[1];
  return seg === 'student' || seg === 'teacher' || seg === 'admin' ? seg : null;
}

export function canOpen(path: string, role: Role | null) {
  if (isPublic(path)) return true;
  if (!role) return false;
  const area = areaOf(path);
  return area === null || area === role;
}

// only allow redirects to our own pages (no "//evil.com" or full URLs)
export function safeNext(next: unknown, fallback = '/') {
  return typeof next === 'string' && next.startsWith('/') && !next.startsWith('//') && !next.includes('\\') ? next : fallback;
}
