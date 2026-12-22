import { describe, expect, it } from 'vitest';
import { attendance, forecast, marksSoFar, gradeFor, gpa, cgpa, termOrder, predictFinal, neededOnRest, today } from '../lib/calc/index.ts';

const S = { min_attendance_percent: 75, leave_counts_as_present: 'No', demo_today: '2026-12-22' };
const G = [
  { grade: 'A', min_percent: 85, points: 4 }, { grade: 'A-', min_percent: 80, points: 3.7 },
  { grade: 'B+', min_percent: 75, points: 3.3 }, { grade: 'B', min_percent: 70, points: 3 },
  { grade: 'F', min_percent: 0, points: 0 },
];

describe('attendance', () => {
  it('counts leave only when the setting says Yes', () => {
    expect(attendance(['P', 'L', 'A', 'P'], S).present).toBe(2);
    expect(attendance(['P', 'L', 'A', 'P'], { ...S, leave_counts_as_present: 'Yes' }).present).toBe(3);
    expect(attendance([], S).percent).toBeNull();
  });
});

describe('forecast', () => {
  it('can miss', () => expect(forecast(23, 24, 31, S)).toMatchObject({ kind: 'can-miss', left: 7, needed: 1, canMiss: 6 }));
  it('must attend all', () => expect(forecast(17, 24, 31, S)).toMatchObject({ kind: 'can-miss', left: 7, needed: 7, canMiss: 0 }));
  it('cannot reach', () => expect(forecast(10, 24, 31, S).message).toBe('Cannot reach the minimum'));
  it('already safe', () => expect(forecast(30, 30, 31, S).message).toBe('Already safe'));
  it('uses held when it is larger than planned', () => expect(forecast(20, 33, 31, S).planned).toBe(33));
  it('reads the minimum from settings', () => expect(() => forecast(1, 1, 2, {})).toThrow());
});

describe('marks and grades', () => {
  it('ignores unmarked assessments', () => {
    const r = marksSoFar([{ total_marks: 10, weightage: 10, obtained: 8 }, { total_marks: 50, weightage: 50, obtained: null }]);
    expect(r.percent).toBe(80);
  });
  it('picks the highest min_percent reached', () => {
    expect(gradeFor(79.7, G).grade).toBe('B+');
    expect(gradeFor(80, G).grade).toBe('A-');
    expect(gradeFor(12, G).grade).toBe('F');
  });
  it('gpa weights by credit hours', () => expect(gpa([{ grade: 'A', credit_hours: 3 }, { grade: 'B', credit_hours: 1 }], G).gpa).toBe(3.75));
});

describe('cgpa', () => {
  it('sorts terms by year then season', () => expect(termOrder('Spring 2025')).toBeLessThan(termOrder('Fall 2025')));
  it('counts only the latest attempt of a repeated course', () => {
    const r = cgpa([
      { term: 'Fall 2025', course_code: 'X', grade: 'A', credit_hours: 3 },
      { term: 'Spring 2025', course_code: 'X', grade: 'F', credit_hours: 3 },
    ], G);
    expect(r.cgpa).toBe(4);
    expect(r.creditsEarned).toBe(3);
  });
});

describe('planner and today', () => {
  const items = [{ total_marks: 10, weightage: 40, obtained: 5 }, { total_marks: 100, weightage: 60, obtained: null }];
  it('predicts final %', () => expect(predictFinal(items, 50).predicted).toBe(50));
  it('marks needed for a target', () => {
    expect(neededOnRest(items, 50)).toBeCloseTo(50);
    expect(neededOnRest(items, 85)).toBeNull();
  });
  it('uses demo_today, else the Karachi date', () => {
    expect(today(S)).toBe('2026-12-22');
    expect(today({}, new Date('2026-12-22T20:30:00Z'))).toBe('2026-12-23');
  });
});
