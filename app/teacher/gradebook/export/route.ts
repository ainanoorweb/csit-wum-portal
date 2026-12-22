import { NextResponse, type NextRequest } from 'next/server';
import { loadClasses } from '@/lib/teacher/load.ts';
import { writeMarksSheet } from '@/lib/teacher/marks-sheet.ts';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const { classes } = await loadClasses();
  const c = classes.find((x) => x.section_id === req.nextUrl.searchParams.get('class'));
  if (!c) return new NextResponse('Not found', { status: 404 });
  const buf = await writeMarksSheet(`${c.course.title} · ${c.class_name}`, c.roster, c.assessments, c.marks);
  return new NextResponse(buf, {
    headers: {
      'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': `attachment; filename="marks-${c.section_id}.xlsx"`,
      'Cache-Control': 'private, no-store',
    },
  });
}
