// Service-role client: skips row level security. Server only, never sent to the browser.
// Used only for login lockout counters and admin account creation.
import 'server-only';
import { createClient } from '@supabase/supabase-js';
import { supabaseEnv } from './env.ts';

export function createAdminClient() {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key) throw new Error('SUPABASE_SERVICE_ROLE_KEY is missing from .env.local');
  return createClient(supabaseEnv().url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}
