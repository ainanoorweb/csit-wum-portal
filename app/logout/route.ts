// POST only, so a link or image on another site can't sign someone out.
import { NextResponse, type NextRequest } from 'next/server';
import { createClient } from '@/lib/supabase/server.ts';

export async function POST(req: NextRequest) {
  try { await (await createClient()).auth.signOut(); } catch { /* already signed out */ }
  return NextResponse.redirect(new URL('/login?signed_out=1', req.url), { status: 303 });
}
