// Sends a file from the browser to the one-time upload link made by start…() in actions.ts.
import { createBrowserClient } from '@supabase/ssr';
import { supabaseEnv } from '@/lib/supabase/env.ts';
import { BUCKET, FILE_TYPES, extOf } from './rules.ts';

export async function sendFile(path: string, token: string, file: File): Promise<string | null> {
  const { url, anonKey } = supabaseEnv();
  const { error } = await createBrowserClient(url, anonKey).storage.from(BUCKET)
    .uploadToSignedUrl(path, token, file, { contentType: FILE_TYPES[extOf(file.name)]?.mime });
  if (!error) return null;
  return /size|large|exceed/i.test(error.message) ? 'The file is larger than 10 MB.' : 'The upload failed. Please check your connection and try again.';
}
