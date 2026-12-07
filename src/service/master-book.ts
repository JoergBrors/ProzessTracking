// The master workbook as a file: the sheets of the Excel contract plus native Excel usability (see src/domain/v2/excelview.ts).
import { columnTypes, RESULT_PREFIX, RESULT_SHEETS } from '../domain/v2/results.js';
import { importLimits } from '../domain/v2/limits.js';
import type { ProjectData } from '../domain/model.js';
import { excelView, HELPER_SHEET, type ExcelProfile } from '../domain/v2/excelview.js';
import { workColumnTypes } from '../domain/v2/master.js';
import { workbook } from './xlsx.js';

/** Builds the file and checks it against the limits of the reader. Calculated result sheets are left out first; input data never is. */
export function masterBook(data: ProjectData, sheets: Record<string, string[][]>, profile: ExcelProfile, limits = importLimits): Buffer {
  const fits = (list: Record<string, string[][]>, file: Buffer) => file.length <= limits.xmlBytes && Object.keys(list).length + 1 <= limits.sheets && Object.values(list).every((r) => r.length <= limits.rows && r.every((line) => line.length <= limits.columns && line.every((x) => x.length <= limits.cell)))
    && (list['Zelltext'] ?? []).reduce((n, r) => n + (r[2]?.length ?? 0), 0) <= limits.textBytes;
  let file = build(data, sheets, profile);
  if (fits(sheets, file)) return file;
  const input = Object.fromEntries(Object.entries(sheets).filter(([n]) => !n.startsWith(RESULT_PREFIX)));
  input['Ergebnis Warnungen'] = [RESULT_SHEETS['Ergebnis Warnungen']!, ['Export', 'Die Ergebnisblätter wurden wegen der Dateigröße ausgelassen.']];
  file = build(data, input, profile);
  if (!fits(input, file)) throw Error('Das Projekt ist zu groß für eine Master-Datei, die wieder eingelesen werden kann. Der letzte gültige Stand bleibt erhalten; sichern Sie als Projektdatei (.ptdb).');
  return file;
}
function build(data: ProjectData, sheets: Record<string, string[][]>, profile: ExcelProfile): Buffer {
  const view = excelView(data, sheets, profile);
  const list = Object.entries(sheets).map(([name, rows]) => ({ name, rows, view: view.views[name], ...(name === 'Arbeitspakete' ? { types: workColumnTypes(data) } : columnTypes(name, rows[0] ?? []) ? { types: columnTypes(name, rows[0] ?? [])! } : {}) }));
  if (view.helper) list.push({ name: HELPER_SHEET, rows: view.helper, view: { freeze: true, widths: view.helper[0]!.map(() => 24) } } as (typeof list)[number]);
  return workbook(list, view.names);
}
