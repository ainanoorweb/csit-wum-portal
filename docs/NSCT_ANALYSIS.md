# NSCT preparation area: analysis and plan

Prepared 23 December 2026.

This document has two parts:
- an analysis of prepwithumar.com (an independent NSCT preparation site);
- the exam facts as publicly reported, and what we plan to build in the portal's NSCT area.

## 1. The NSCT 2027 exam (as publicly reported)

The National Skill Competency Test (NSCT) is run by the Higher Education Commission (HEC) of Pakistan.

The facts below agree across news reports and preparation sites. The final word is HEC's own
**NSCT 2027 framework document** (about 76 pages) and `nsct.hec.gov.pk`, which we have not read
directly yet.

| Item | Reported fact |
|---|---|
| Who takes it | Every BS computing student in the 7th or 8th semester; mandatory from 2027 |
| Date | 23–24 January 2027 (tentative) |
| Where | Computer-based, at 100+ centres across Pakistan |
| Registration | Through the university's NSCT focal person (dates and fee not announced yet) |
| Total time | 2 hours 30 minutes |
| **Part A** | 2 hours, about 50–70 MCQs, 4 options, 1 correct, equal marks, **no negative marking** |
| Section I (Part A) | **Computing Core, 75%**: 10 courses, equal weight (about 7.5% each, 4–5 MCQs) |
| Section II (Part A) | **Domain Core, 25%**: 3 courses of the student's own BS programme |
| Thinking skills | Understand 25%, Apply 30%, Analyze 25%, Evaluate 20% |
| Rules | No calculator; code in C/C++, Java, Python or SQL |
| **Part B** | 30 minutes: read a real-life problem, write one prompt (about 300–600 words) for an AI assistant. No internet, no AI tool. Marked out of 100, reported separately |
| Part B marking | Knowledge and models 20, Understanding the problem 25, Design and testing 25, Tools and their limits 20, How the prompt is written 10 |
| Results | Total, Section I and II scores, a score per course, competency profile |
| Resits | A second sitting later in the year for a better score |

**Section I, the 10 core courses (everyone):**
1. Programming Fundamentals (10 topics)
2. Object Oriented Programming (11)
3. Database Systems (13)
4. Data Structures (12)
5. Information Security (9)
6. Artificial Intelligence (10)
7. Computer Networks (13)
8. Software Engineering (12)
9. Operating Systems (12)
10. Analysis of Algorithms (11)

**Section II, the domain courses of our two programmes:**
- BS Computer Science: Theory of Automata & Formal Languages (7), Computer Architecture (10),
  Parallel & Distributed Computing (10).
- BS Information Technology: Web Technologies (11), DB Administration & Management (9),
  System & Network Administration (10).

Other programmes have their own 3 courses (SE, AI, DS, Cyber Security, Bioinformatics, IS,
Multimedia & Gaming, Computer Engineering).

**Past papers:** none are publicly available. The site itself says its questions are "original
practice material, not past papers". We will not invent past papers. If HEC's framework includes
official sample questions, we can add those with the source named.

## 2. What prepwithumar.com offers (structure only)

| Area | What it does |
|---|---|
| Home | Exam countdown; key numbers (10 core, 3 domain, 2,740 MCQs, 380 topics); "what is in the paper" (Part A and B, 75% / 25%); "how to prepare" in 3 steps (read → practise → mock); a degree picker that shows "your 13 courses" |
| Syllabus | Every course with its topics, weight and number of MCQs; a course page lists its topics, each with **Read** and **Practice** buttons, a "topics you have read" tick list and progress, "where it fits in the paper", and an FAQ |
| One-shot guides | A short note per topic: "in one line", key points, code example with output (MySQL, C++ or Python), a diagram, a table at a glance, an **exam trap** and a **remember** box, common mistakes, a summary, "practise this topic" (8 questions), and previous and next topic links |
| Course practice | Choose a course (core, or your degree's domain courses), then 10 or 20 questions. Untimed. One at a time: the answer and reason are shown after each. **Adaptive**: starts moderate; 2 right in a row makes it harder, 2 wrong makes it easier |
| Full mock | 60 MCQs in 2 hours (45 core + 15 from your degree). Submits itself when the time ends. Result by section, course and thinking skill, with every answer explained |
| Dashboard | Questions completed, accuracy per course and topic, recent scores, weakest kind of question, "needs revision" (3 or more answers in a topic, under 60% right) |
| Part B | 30 practice scenarios (health, farming, environment, disaster, city life), a 30-minute timer, a guide with a full example, a self-check list, and AI marking out of 100 on the 5 parts |
| Exam guide | Paper pattern, dates and registration, what the NSCT is, a study plan (core first, find weak spots, revise, domain, a weekly mock) |

Its content (questions, notes, scenarios and design) is its own and marked "All rights reserved".
**We copy none of it.** We use only the public exam facts above and HEC's topic names.

## 3. What we build in the portal (proposal)

All of it goes in the student NSCT area, in the portal's own design (blue, yellow and black, Anton
headings), and works on phones.

1. **NSCT home**:
   - a countdown to the exam;
   - the paper pattern (Part A and Part B, Section I 75% and Section II 25%);
   - "your 13 courses", picked from the student's programme (BSCS or BSIT);
   - the student's progress at a glance.
2. **Syllabus and course pages**:
   - each course with its topics, weight and expected MCQs;
   - Read and Practice for every topic;
   - "topics read" ticks that are saved.
3. **Topic notes (one-shot guides)**:
   - our own short notes in the same useful format: in one line, key points, a code example, a table,
     an exam trap, remember, common mistakes and a summary;
   - "practise this topic".
4. **Practice**:
   - by topic or by course, 10 or 20 questions, one at a time, answer and reason after each;
   - adaptive difficulty;
   - answers are checked on the server, so they can't be read in advance (as now).
5. **Full mock test**:
   - 60 MCQs in 2 hours (45 core, 15 domain), with the timer kept by the server;
   - submits itself when the time ends;
   - a full result by section, course and thinking skill.
6. **My progress**: accuracy per course and topic, weak topics ("needs revision"), and recent mocks.
7. **Part B: prompt writing**:
   - our own practice scenarios set in made-up places, with a 30-minute timer;
   - the 5-part marking guide, a self-check list and a worked example;
   - optional AI marking (see the decisions below).
8. **Exam guide**: pattern, dates, registration through the focal person, a study plan and FAQ.
9. **For teachers and the HOD**:
   - add, edit and retire questions and notes, or import them from Excel;
   - see class-wide NSCT readiness (average by course, weakest topics).
   This matters because every question should be **checked by a teacher** before students rely on it.

### Content size

For the 16 courses above (170 topics), the target is one note per topic and about 10 MCQs per topic,
so about 1,700 questions. Each question records its difficulty and thinking skill. Content is written
in stages, course by course, and teachers can review and correct it from the portal.
