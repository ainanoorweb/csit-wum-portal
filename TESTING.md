# How to test the portal

Live portal: https://csit-wum-portal.vercel.app/login

All data is **dummy data** from `data/Portal_Dummy_Data.xlsx`. The portal pretends today is
**22 December 2026** (`demo_today` in Settings), so the numbers below stay the same.

## Test accounts

| Role | Who | Email |
|---|---|---|
| Student | Ayesha Khan (BSCS-F24-001) | `bscs-f24-001@example.edu` |
| Teacher | Dr. Sana Mahmood (T-01) | `sana.mahmood@example.edu` |
| HOD / admin | Test HOD | `hod@example.edu` |

The passwords are in `test-accounts.local.md`. Git ignores that file, so it is never in the repository.
Don't share it, and don't paste the passwords in chat.

These `example.edu` addresses can't receive email, so "Forgot password?" can't be tested with them.
To test it, the HOD creates an account for an inbox you own.

5 wrong passwords in 15 minutes lock that email for 15 minutes.

## What you should see

**Student (Ayesha Khan)**
- Dashboard and Results: **CGPA 3.71**, **60 credits** earned.
- Attendance:
  - Database Systems **23/24 (95.8%)**, can miss **6** of the 7 classes left.
  - Artificial Intelligence **17/24 (70.8%)**, must attend **all 7**.
- My courses → Database Systems: marks so far **79.7%**, grade **B+**.
- NSCT prep: 13 courses (10 core + 3 BSCS), each with its topics; Database Systems has a note for every
  topic and 104 questions (other courses are being added). Practice shows the answer and reason after
  each question; the mock shows answers only at the end.
- The student can't open another student's data: change a link to another class or student and you get "not found".

**Teacher (Dr. Sana Mahmood)**
- Sees only their own classes (Database Systems, BSCS-5A and BSIT-5A).
- Opening `/admin` or another teacher's class doesn't work.
- Mark attendance, gradebook (Excel download and upload), assessments, needs attention, projects
  and evaluation.

**HOD**
- Overview: **30 students, 5 teachers, 10 classes, 3600 attendance records, 750 marks**.
- **5 students** are below 75% in at least one course.
- Approvals: **one sheet waiting**, Computer Networks BSIT-5A (CS313-IT5A).
- People and classes, import, final year projects, evaluation results, email alerts (5 low-attendance
  alerts listed, none sent) and the audit log.

## After testing

What you change while testing (attendance, marks, approvals, uploads, project groups) is saved on the
live project. The cleanest way back is to make a backup before testing (`npm run backup`) and restore it afterwards
(`npm run restore -- backups/<folder>`). Re-importing `data/Portal_Dummy_Data.xlsx` as the HOD also
resets the workbook data, but keeps requests, uploaded files and project groups.
