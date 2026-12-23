// Loads the NSCT syllabus and the signed-in student's progress. Row level security applies.
import 'server-only';
import { cache } from 'react';
import { createClient } from '@/lib/supabase/server.ts';
import type { Course, Topic } from './facts.ts';

export const loadSyllabus = cache(async () => {
  const supabase = await createClient();
  const [{ data: c }, { data: t }] = await Promise.all([
    supabase.from('nsct_courses').select('code, title, section, program, sort').order('sort'),
    supabase.from('nsct_topics').select('id, course_code, sort, title').order('sort'),
  ]);
  const courses = (c ?? []) as Course[];
  const topics = (t ?? []) as Topic[];
  const byCourse = new Map<string, Topic[]>();
  for (const x of topics) byCourse.set(x.course_code, [...(byCourse.get(x.course_code) ?? []), x]);
  return { courses, topics, byCourse, topic: (id: string) => topics.find((x) => x.id === id) };
});

export type TopicProgress = { answered: number; right: number; distinctRight: number; bank: number };
export const loadProgress = cache(async () => {
  const supabase = await createClient();
  const [{ data: p }, { data: r }] = await Promise.all([
    supabase.rpc('nsct_my_progress'),
    supabase.from('nsct_reads').select('topic_id'),
  ]);
  const byTopic = new Map<string, TopicProgress>();
  for (const x of (p ?? []) as { topic_id: string; answered: number; right_answers: number; distinct_right: number; bank: number }[])
    byTopic.set(x.topic_id, { answered: x.answered, right: x.right_answers, distinctRight: x.distinct_right, bank: x.bank });
  return { byTopic, read: new Set((r ?? []).map((x) => x.topic_id as string)) };
});

export function sum(list: (TopicProgress | undefined)[]): TopicProgress {
  return list.reduce<TopicProgress>((a, x) => x ? ({ answered: a.answered + x.answered, right: a.right + x.right, distinctRight: a.distinctRight + x.distinctRight, bank: a.bank + x.bank }) : a,
    { answered: 0, right: 0, distinctRight: 0, bank: 0 });
}
export const pct = (right: number, total: number) => (total ? Math.round((right / total) * 100) : 0);
// "needs revision": 3 or more answers in a topic, under 60% right
export const needsRevision = (p?: TopicProgress) => !!p && p.answered >= 3 && p.right / p.answered < 0.6;

// the courses a student studies: the 10 core and the 3 of their degree
export function myCourses(courses: Course[], program: string | null | undefined) {
  return { core: courses.filter((c) => c.section === 'core'), domain: courses.filter((c) => c.section === 'domain' && c.program === program) };
}

export const courseHref = (code: string) => `/student/nsct/${code.toLowerCase()}`;
export const topicHref = (t: { id: string; course_code: string }) => `/student/nsct/${t.course_code.toLowerCase()}/${t.id.toLowerCase()}`;

// the signed-in student's programme (BSCS or BSIT): decides the 3 domain courses
export const loadProgram = cache(async (regNo: string) => {
  const supabase = await createClient();
  const { data } = await supabase.from('students').select('program').eq('reg_no', regNo).maybeSingle();
  return (data?.program as string | undefined) ?? null;
});
