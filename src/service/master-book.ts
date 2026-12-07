// The master workbook as a file: the sheets of the Excel contract plus native Excel usability (see src/domain/v2/excelview.ts).
import { columnTypes } from '../domain/v2/results.js';
import type { ProjectData } from '../domain/model.js';
import { excelView, HELPER_SHEET, type ExcelProfile } from '../domain/v2/excelview.js';
import { workColumnTypes } from '../domain/v2/master.js';
import { workbook } from './xlsx.js';

export function masterBook(data: ProjectData, sheets: Record<string, string[][]>, profile: ExcelProfile): Buffer {
  const view = excelView(data, sheets, profile);
  const list = Object.entries(sheets).map(([name, rows]) => ({ name, rows, view: view.views[name], ...(name === 'Arbeitspakete' ? { types: workColumnTypes(data) } : columnTypes(name, rows[0] ?? []) ? { types: columnTypes(name, rows[0] ?? [])! } : {}) }));
  if (view.helper) list.push({ name: HELPER_SHEET, rows: view.helper, view: { freeze: true, widths: view.helper[0]!.map(() => 24) } } as (typeof list)[number]);
  return workbook(list, view.names);
}
