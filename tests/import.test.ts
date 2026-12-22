import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import ExcelJS from 'exceljs';
import { readWorkbook } from '../lib/import/workbook.ts';

describe('workbook import checks', () => {
  it('dummy data has no problems and the right counts', async () => {
    const r = await readWorkbook(readFileSync('data/Portal_Dummy_Data.xlsx'));
    expect(r.problems).toEqual([]);
    expect(r.counts).toMatchObject({ Students: 30, Teachers: 5, Sections: 10, Attendance: 3600, Marks: 750 });
  });

  it('blank template is read without errors', async () => {
    const r = await readWorkbook(readFileSync('data/Portal_Blank_Template.xlsx'));
    expect(r.problems.filter((p) => p.row <= 1)).toEqual([]);
  });

  it('reports the sheet, row and problem', async () => {
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(readFileSync('data/Portal_Dummy_Data.xlsx') as unknown as ArrayBuffer);
    wb.getWorksheet('Marks')!.getRow(2).getCell(3).value = 999;          // over total_marks
    wb.getWorksheet('Attendance')!.getRow(5).getCell(4).value = 'X';     // bad status
    wb.getWorksheet('Students')!.getRow(3).getCell(1).value = 'BSCS-F24-001'; // duplicate
    const r = await readWorkbook(await wb.xlsx.writeBuffer());
    expect(r.problems).toEqual(expect.arrayContaining([
      expect.objectContaining({ sheet: 'Attendance', row: 5, problem: expect.stringMatching(/status/) }),
      expect.objectContaining({ sheet: 'Students', row: 3, problem: expect.stringMatching(/Duplicate/) }),
    ]));
  });
});
