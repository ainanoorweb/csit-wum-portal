// Refreshes the login session on every request and sends signed-out visitors to /login.
// Role checks happen in each area's layout (server side) and in the database.
import { NextResponse, type NextRequest } from 'next/server';
import { createServerClient } from '@supabase/ssr';
import { isPublic } from '@/lib/auth/roles.ts';

export async function middleware(req: NextRequest) {
  let res = NextResponse.next({ request: req });
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const path = req.nextUrl.pathname;

  if (!url || !key) {
    return isPublic(path) ? res : NextResponse.redirect(new URL('/login', req.url));
  }

  const supabase = createServerClient(url, key, {
    cookies: {
      getAll: () => req.cookies.getAll(),
      setAll: (list) => {
        list.forEach(({ name, value }) => req.cookies.set(name, value));
        res = NextResponse.next({ request: req });
        list.forEach(({ name, value, options }) => res.cookies.set(name, value, options));
      },
    },
  });

  let user = null;
  try { user = (await supabase.auth.getUser()).data.user; } catch { /* login service unreachable */ }

  if (!user && !isPublic(path) && path !== '/reset-password') {
    const to = new URL('/login', req.url);
    if (path !== '/') to.searchParams.set('next', path);
    return NextResponse.redirect(to);
  }
  return res;
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|brand/|favicon.ico|.*\\.(?:png|webp|svg|ico)$).*)'],
};
