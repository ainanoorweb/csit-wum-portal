// Opens a stored file through a signed link that works for 60 seconds.
// The row is read with the signed-in user's session, so row level security decides who may open it,
// and the storage rules check the same again when the link is made.
import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server.ts';
import { BUCKET, cleanName, extOf } from '@/lib/files/rules.ts';

export async function GET(req: Request, { params }: { params: Promise<{ kind: string; id: string }> }) {
  const { kind, id } = await params;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.redirect(new URL('/login', req.url));
  const n = Number(id);
  if (!Number.isInteger(n) || n < 1) return new NextResponse('Not found', { status: 404 });

  let path: string | null = null, name = 'file';
  if (kind === 'submission') {
    const { data } = await supabase.from('submissions').select('file_path, file_name').eq('id', n).maybeSingle();
    if (data) { path = data.file_path; name = data.file_name; }
  } else if (kind === 'material') {
    const { data } = await supabase.from('materials').select('file_path, title').eq('id', n).maybeSingle();
    if (data?.file_path) { path = data.file_path; name = `${data.title}.${extOf(data.file_path)}`; }
  } else if (kind === 'proposal') {
    const { data } = await supabase.from('fyp_groups').select('proposal_file, proposal_file_name').eq('id', n).maybeSingle();
    if (data?.proposal_file) { path = data.proposal_file; name = data.proposal_file_name ?? 'proposal'; }
  } else if (kind === 'milestone') {
    const { data } = await supabase.from('fyp_milestones').select('file_path, file_name').eq('id', n).maybeSingle();
    if (data?.file_path) { path = data.file_path; name = data.file_name ?? 'milestone'; }
  }
  if (!path) return new NextResponse('Not found', { status: 404 });

  const { data } = await supabase.storage.from(BUCKET).createSignedUrl(path, 60, { download: cleanName(name) });
  if (!data) return new NextResponse('Not found', { status: 404 });
  const res = NextResponse.redirect(data.signedUrl, 303);
  res.headers.set('Cache-Control', 'no-store');
  return res;
}
