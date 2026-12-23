// Reads and checks the NSCT content files in content/nsct/ (used by the loader script and the tests).
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import type { Note } from './facts.ts';

export type ContentQuestion = { id: string; topic: string; d: 1 | 2 | 3; skill: string; q: string; code?: string; o: [string, string, string, string]; a: 'A' | 'B' | 'C' | 'D'; why: string };
export type CourseContent = { course: string; notes: Record<string, Note>; questions: ContentQuestion[] };
export type Syllabus = { courses: { code: string; title: string; section: string; program: string | null }[]; topics: Record<string, { id: string; title: string }[]> };

const SKILLS = new Set(['understand', 'apply', 'analyze', 'evaluate']);

export function readContent(dir = join(process.cwd(), 'content', 'nsct')) {
  const syllabus = JSON.parse(readFileSync(join(dir, 'syllabus.json'), 'utf8')) as Syllabus;
  const courses: CourseContent[] = readdirSync(dir).filter((f) => /^[A-Z]+\.json$/.test(f)).sort()
    .map((f) => JSON.parse(readFileSync(join(dir, f), 'utf8')) as CourseContent);
  const scenarios = existsSync(join(dir, 'scenarios.json'))
    ? (JSON.parse(readFileSync(join(dir, 'scenarios.json'), 'utf8')) as Record<string, unknown>[]).map((s, i) => ({ ...s, sort: i + 1 }))
    : [];
  return { syllabus, courses, scenarios };
}

// returns a list of problems; empty means the content is fine
export function checkContent({ syllabus, courses }: ReturnType<typeof readContent>) {
  const problems: string[] = [];
  const topicIds = new Set(Object.values(syllabus.topics).flat().map((t) => t.id));
  const seen = new Set<string>();
  for (const c of courses) {
    if (!syllabus.topics[c.course]) problems.push(`${c.course}: not a course in syllabus.json`);
    for (const [t, n] of Object.entries(c.notes ?? {})) {
      if (!topicIds.has(t) || !t.startsWith(c.course)) problems.push(`${c.course}: note for unknown topic ${t}`);
      if (!n.oneLine || !Array.isArray(n.points) || n.points.length < 2) problems.push(`${t}: note needs oneLine and at least 2 points`);
    }
    for (const q of c.questions ?? []) {
      const where = `${q.id ?? '?'}`;
      if (!q.id || seen.has(q.id)) problems.push(`${where}: missing or repeated id`);
      seen.add(q.id);
      if (!topicIds.has(q.topic) || !q.topic.startsWith(c.course)) problems.push(`${where}: unknown topic ${q.topic}`);
      if (![1, 2, 3].includes(q.d)) problems.push(`${where}: difficulty must be 1, 2 or 3`);
      if (!SKILLS.has(q.skill)) problems.push(`${where}: unknown skill ${q.skill}`);
      if (!q.q || q.q.length < 5) problems.push(`${where}: question too short`);
      if (!Array.isArray(q.o) || q.o.length !== 4 || q.o.some((o) => !o || !String(o).trim())) problems.push(`${where}: needs 4 options`);
      else if (new Set(q.o.map((o) => String(o).trim().toLowerCase())).size !== 4) problems.push(`${where}: options repeat`);
      if (!['A', 'B', 'C', 'D'].includes(q.a)) problems.push(`${where}: answer must be A-D`);
      if (!q.why || q.why.length < 5) problems.push(`${where}: explanation missing`);
    }
  }
  return problems;
}
