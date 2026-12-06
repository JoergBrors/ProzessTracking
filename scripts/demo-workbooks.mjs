// Writes the three demo workbooks (fictitious data) into <dir>. Used by the build and by the manual.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { DEMOS, practiceSheets } from '../dist/domain/demos.js';
import { todayKey } from '../dist/domain/values.js';
import { excelRows, workbook, xlsx } from '../dist/service/xlsx.js';

export function demoWorkbooks(dir) {
  mkdirSync(dir, { recursive: true });
  const today = todayKey();
  writeFileSync(join(dir, 'Demo-A-Einstieg.xlsx'), xlsx(excelRows(DEMOS.a.data(today))));
  writeFileSync(join(dir, 'Demo-B-NE4-Ausbau.xlsx'), xlsx(excelRows(DEMOS.b.data(today))));
  writeFileSync(join(dir, 'Demo-D-NE4-Praxisprojekt.xlsx'), xlsx(excelRows(DEMOS.d.data(today))));
  writeFileSync(join(dir, 'Demo-C-Musterarbeitsmappe.xlsx'), workbook(practiceSheets(today)));
}
