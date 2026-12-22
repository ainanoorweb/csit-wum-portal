// Unofficial transcript as a PDF, made on the server from the signed-in student's own results.
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import { NextResponse } from 'next/server';
import { loadBasics, loadPast } from '@/lib/student/load.ts';
import { resultsByTerm, overall } from '@/lib/student/summary.ts';

export const dynamic = 'force-dynamic';

export async function GET() {
  const [{ me, supabase, grading, settings, today }, past] = await Promise.all([loadBasics(), loadPast()]);
  const { data: s } = await supabase.from('students').select('reg_no, name, program, batch').eq('reg_no', me.regNo!).single();
  const terms = resultsByTerm(past, grading);
  const o = overall(past, grading);

  const pdf = await PDFDocument.create();
  pdf.setTitle(`Unofficial transcript ${me.regNo}`);
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const ink = rgb(0.07, 0.07, 0.07), muted = rgb(0.3, 0.31, 0.35), blue = rgb(0.21, 0.42, 1);
  let page = pdf.addPage([595, 842]);
  let y = 790;
  const text = (t: string, x: number, size = 10, f = font, color = ink) => page.drawText(t, { x, y, size, font: f, color });
  const newPageIfNeeded = (need: number) => { if (y - need < 60) { page = pdf.addPage([595, 842]); y = 790; } };

  page.drawRectangle({ x: 0, y: 812, width: 595, height: 30, color: blue });
  text(String(settings.department_name ?? 'Institute of CS & IT'), 48, 16, bold); y -= 18;
  text('The Women University Multan', 48, 10, font, muted); y -= 28;
  text('UNOFFICIAL TRANSCRIPT', 48, 13, bold, blue); y -= 22;
  for (const [k, v] of [['Name', s?.name ?? me.name], ['Registration no.', me.regNo ?? ''], ['Program', `${s?.program ?? ''} (${s?.batch ?? ''})`], ['Date', today]]) {
    text(`${k}:`, 48, 10, bold); text(String(v), 150, 10); y -= 15;
  }
  y -= 10;
  text(`CGPA ${o.cgpa?.toFixed(2) ?? '-'}   ·   Credits earned ${o.creditsEarned}`, 48, 12, bold); y -= 26;

  for (const t of terms) {
    newPageIfNeeded(40 + t.courses.length * 15);
    text(t.term, 48, 12, bold); text(`GPA ${t.gpa?.toFixed(2)}   CGPA ${t.cgpa?.toFixed(2)}`, 400, 10, bold, muted); y -= 16;
    text('Code', 48, 9, bold, muted); text('Course', 120, 9, bold, muted); text('Credits', 430, 9, bold, muted); text('Grade', 500, 9, bold, muted); y -= 13;
    for (const c of t.courses) {
      text(c.course_code, 48, 10); text(c.course.title.slice(0, 55), 120, 10); text(String(c.course.credit_hours), 445, 10); text(c.grade, 505, 10, bold); y -= 14;
    }
    y -= 12;
  }
  newPageIfNeeded(40);
  y = Math.min(y, 70);
  text('This is an unofficial copy printed from the department portal. It is not valid without the university stamp.', 48, 8, font, muted);

  return new NextResponse(Buffer.from(await pdf.save()), {
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': `attachment; filename="unofficial-transcript-${me.regNo}.pdf"`,
      'Cache-Control': 'private, no-store',
    },
  });
}
