import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { NextResponse } from 'next/server';
import { loadBasics } from '@/lib/admin/load.ts';

export const dynamic = 'force-dynamic';

export async function GET() {
  await loadBasics(); // HOD only
  const buf = await readFile(path.join(process.cwd(), 'data', 'Portal_Blank_Template.xlsx'));
  return new NextResponse(buf, {
    headers: {
      'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': 'attachment; filename="Portal_Blank_Template.xlsx"',
      'Cache-Control': 'private, no-store',
    },
  });
}
