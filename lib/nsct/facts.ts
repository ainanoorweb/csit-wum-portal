// NSCT 2027 facts as publicly reported (HEC announcement, November–December 2026).
// HEC's own framework document is the final word: update this file if HEC changes anything.

export const EXAM = {
  name: 'National Skill Competency Test (NSCT) 2027',
  date: '2027-01-23',            // tentative: 23–24 January 2027
  dateLabel: '23–24 January 2027 (tentative)',
  totalTime: '2 hours 30 minutes',
  officialSite: 'nsct.hec.gov.pk',
};

export const PART_A = [
  ['Time', '2 hours'],
  ['Questions', 'About 50 to 70 MCQs'],
  ['Options', '4 options, 1 correct'],
  ['Marks', 'Every question has equal marks'],
  ['Wrong answers', 'No negative marking: never leave a question blank'],
  ['Section I (75%)', '10 Computing Core courses, the same for everyone'],
  ['Section II (25%)', '3 Domain Core courses of your own degree'],
  ['Calculator', 'Not allowed: all working is done by hand'],
  ['Code in questions', 'C/C++, Java, Python or SQL'],
] as const;

export const PART_B = [
  ['Time', '30 minutes'],
  ['Task', 'Read a real-life problem and write one prompt for an AI assistant'],
  ['Length', 'About 300 to 600 words'],
  ['Marks', 'Out of 100, reported separately from Part A'],
  ['Marked', 'Only your prompt (not what an AI replies)'],
  ['Allowed', 'No internet and no AI tool during the test'],
] as const;

export const SKILLS = [
  { key: 'understand', label: 'Understand', share: 25, what: 'Explain an idea or read a result' },
  { key: 'apply', label: 'Apply', share: 30, what: 'Use a method on a real case' },
  { key: 'analyze', label: 'Analyze', share: 25, what: 'Trace code or find the mistake' },
  { key: 'evaluate', label: 'Evaluate', share: 20, what: 'Choose the best option and justify it' },
] as const;
export type Skill = (typeof SKILLS)[number]['key'];
export const skillLabel = (k: string) => SKILLS.find((s) => s.key === k)?.label ?? k;
export const LEVELS = ['', 'Easy', 'Moderate', 'Hard'] as const;

// Part B marking: the 5 reported parts and their marks
export const RUBRIC = [
  { key: 'knowledge', label: 'Knowledge and models', marks: 20,
    checks: ['I named the computing ideas that fit the problem (for example data model, queue, alerting, forecasting)',
             'I asked the AI to explain or use them correctly, not just mention them'] },
  { key: 'problem', label: 'Understanding the problem', marks: 25,
    checks: ['I stated the real goal and who is affected',
             'I listed what is known, what is unknown and the likely causes to check',
             'I gave limits: budget, time, people, connectivity, language'] },
  { key: 'design', label: 'Design and testing', marks: 25,
    checks: ['I asked for a step-by-step plan or design, not just an answer',
             'I asked how to test it, with clear measures of success',
             'I asked about failure cases and what to do when something goes wrong'] },
  { key: 'tools', label: 'Tools and their limits', marks: 20,
    checks: ['I said which data or tools may be used and where the data comes from',
             'I asked the AI to state its assumptions and what it cannot know',
             'I asked for privacy, fairness and safety to be considered'] },
  { key: 'writing', label: 'How the prompt is written', marks: 10,
    checks: ['My prompt has a clear role, context, task and output format',
             'It is organised and easy to follow (headings or numbered parts)'] },
] as const;

export const STUDY_PLAN = [
  ['Core first', 'Section I is 75% of Part A. Give the 10 core courses most of your time.'],
  ['Find weak spots', 'Do one short practice set in every course, then open My progress.'],
  ['Read, then practise', 'For each weak topic: read its note, then practise that topic until you get most right.'],
  ['Your degree', 'Study the 3 domain courses of your programme for Section II.'],
  ['Weekly mock', 'Take one full 2-hour mock each week. Aim for about 2 minutes per question.'],
  ['Part B', 'Write at least one timed prompt a week and check it against the marking list.'],
] as const;

export const FAQ = [
  ['When is the NSCT 2027?', 'HEC has tentatively set the main sitting for 23 and 24 January 2027. Final dates come from HEC and the university.'],
  ['Who has to take it?', 'Every BS computing student in the 7th or 8th semester. It is mandatory from 2027.'],
  ['How do I register?', 'Through the university\'s NSCT focal person. Registration dates and the fee had not been announced when this page was written.'],
  ['Where is it held?', 'It is computer-based, at more than 100 centres across Pakistan.'],
  ['Is there negative marking?', 'No. Answer every question.'],
  ['Can I take it again?', 'HEC plans a second sitting later in the year for students who want a better score.'],
  ['Are there past papers?', 'No official past papers have been published for the NSCT 2027 pattern. Everything here is original practice material written for the HEC syllabus topics. If HEC publishes sample questions, the department will add them with the source named.'],
] as const;

// a mock follows Part A: 60 questions in 2 hours, 45 core and 15 from your degree
export const MOCK = { questions: 60, core: 45, domain: 15, minutes: 120 };

export type Course = { code: string; title: string; section: 'core' | 'domain'; program: string | null; sort: number };
export type Topic = { id: string; course_code: string; sort: number; title: string };

// one topic note; text fields may use **bold** and `code`
export type Note = {
  oneLine: string;
  points: string[];
  code?: { lang: string; title?: string; source: string; output?: string };
  table?: { caption?: string; head: string[]; rows: string[][] };
  trap?: string;
  remember?: string;
  mistakes?: string[];
  summary?: string[];
};
