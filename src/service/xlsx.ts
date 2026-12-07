// Export codec, ported from the PoC: stored ZIP, one sheet, inline text cells.
import { crc32 } from 'node:zlib';
import { colName } from '../domain/columns.js';
import type { ProjectData } from '../domain/model.js';

export const escape = (s: string) => s.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '')
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;');

export function excelRows(s: ProjectData): string[][] {
  const columns = s.excelColumns;
  if (!columns) return [s.headers, ...s.rows];
  const n = Math.max(...columns.map((c) => c.index)) + 1;
  const place = (values: string[]) => {
    const out = Array<string>(n).fill('');
    columns.forEach((c, i) => (out[c.index] = values[i]!));
    return out;
  };
  return [place(columns.map((c) => c.header)), ...s.rows.map(place)];
}

export function zip(files: Record<string, string | Buffer>): Buffer {
  const parts: Buffer[] = [], central: Buffer[] = [];
  let offset = 0;
  for (const [name, text] of Object.entries(files)) {
    const n = Buffer.from(name), data = typeof text === 'string' ? Buffer.from(text) : text, sum = crc32(data);
    const local = Buffer.alloc(30), entry = Buffer.alloc(46);
    local.writeUInt32LE(0x04034b50, 0); local.writeUInt16LE(20, 4); local.writeUInt16LE(0x800, 6);
    local.writeUInt32LE(sum, 14); local.writeUInt32LE(data.length, 18); local.writeUInt32LE(data.length, 22); local.writeUInt16LE(n.length, 26);
    entry.writeUInt32LE(0x02014b50, 0); entry.writeUInt16LE(20, 4); entry.writeUInt16LE(20, 6); entry.writeUInt16LE(0x800, 8);
    entry.writeUInt32LE(sum, 16); entry.writeUInt32LE(data.length, 20); entry.writeUInt32LE(data.length, 24); entry.writeUInt16LE(n.length, 28); entry.writeUInt32LE(offset, 42);
    parts.push(local, n, data);
    central.push(entry, n);
    offset += 30 + n.length + data.length;
  }
  const dir = Buffer.concat(central), end = Buffer.alloc(22), count = Object.keys(files).length;
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(count, 8); end.writeUInt16LE(count, 10); end.writeUInt32LE(dir.length, 12); end.writeUInt32LE(offset, 16);
  return Buffer.concat([...parts, dir, end]);
}

/** Parses our own stored ZIP back and checks every entry's CRC; returns the sheet's cell texts. */
export function readBack(file: Buffer): string[][] {
  const entries = new Map<string, string>();
  let at = 0;
  while (file.readUInt32LE(at) === 0x04034b50) {
    const crc = file.readUInt32LE(at + 14), size = file.readUInt32LE(at + 18), nameLength = file.readUInt16LE(at + 26);
    const start = at + 30 + nameLength + file.readUInt16LE(at + 28);
    const data = file.subarray(start, start + size);
    if (data.length !== size || crc32(data) !== crc) throw Error('XLSX-Prüfung: Eintrag beschädigt.');
    entries.set(file.toString('utf8', at + 30, at + 30 + nameLength), data.toString('utf8'));
    at = start + size;
  }
  const sheet = entries.get('xl/worksheets/sheet1.xml');
  if (sheet === undefined) throw Error('XLSX-Prüfung: Blatt fehlt.');
  const unescape = (s: string) => s.replace(/&(amp|lt|gt|quot|apos);/g, (_, n: string) => ({ amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" })[n]!);
  return [...sheet.matchAll(/<row r="\d+">(.*?)<\/row>/gs)].map((row) => [...row[1]!.matchAll(/<t xml:space="preserve">(.*?)<\/t>/gs)].map((c) => unescape(c[1]!)));
}

/** Throws unless the file contains exactly the expected values. */
export function verifyXlsx(file: Buffer, rows: string[][]): void {
  const clean = (v: string) => v.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '');
  if (JSON.stringify(readBack(file)) !== JSON.stringify(rows.map((r) => r.map(clean)))) throw Error('XLSX-Prüfung: Werte weichen ab.');
}

const sheetRows = (rows: string[][]) => rows.map((r, i) => `<row r="${i + 1}">` + r.map((v, j) =>
  `<c r="${colName(j)}${i + 1}" t="inlineStr"><is><t xml:space="preserve">${escape(v)}</t></is></c>`).join('') + '</row>').join('');

/** Native Excel cell kinds. Everything else is text. */
export type CellType = 's' | 'n' | 'date' | 'cur' | 'pct';
// style indices in STYLES below
const S_TEXT = 1, S_DATE = 2, S_CUR = 3, S_PCT = 4, S_NUM = 5, S_QUOTE = 6, S_HEAD = 7, S_HEAD_EDIT = 8, S_HEAD_LOCK = 9;
const STYLES = `<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">`
  + `<numFmts count="3"><numFmt numFmtId="164" formatCode="yyyy\-mm\-dd"/><numFmt numFmtId="165" formatCode="#,##0.00\ &quot;€&quot;"/><numFmt numFmtId="166" formatCode="0.0#######%"/></numFmts>`
  + `<fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="4"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFDDEBF7"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FFD9D9D9"/></patternFill></fill></fills><borders count="1"><border/></borders>`
  + `<cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="10"><xf/><xf numFmtId="49" applyNumberFormat="1"/><xf numFmtId="164" applyNumberFormat="1"/><xf numFmtId="165" applyNumberFormat="1"/><xf numFmtId="166" applyNumberFormat="1"/><xf numFmtId="0"/><xf numFmtId="49" applyNumberFormat="1" quotePrefix="1"/><xf fontId="1" applyFont="1"/><xf fontId="1" fillId="2" applyFont="1" applyFill="1"/><xf fontId="1" fillId="3" applyFont="1" applyFill="1"/></cellXfs><dxfs count="1"><dxf><fill><patternFill><bgColor rgb="FFFFC7CE"/></patternFill></fill></dxf></dxfs></styleSheet>`;

/** Excel serial number of an ISO date (days since 1899-12-30). */
export const serialOf = (iso: string): number => Math.round((Date.parse(iso + 'T00:00:00Z') - Date.UTC(1899, 11, 30)) / 86400000);

/**
 * One cell. Typed cells are written natively only when the value is exactly representable (a real ISO date, a canonical number of at most
 * 15 significant digits); anything else stays text, so that no value is ever changed silently. Text that Excel could read as a formula
 * gets a quote prefix.
 */
function cellXml(ref: string, v: string, type: CellType | undefined): string {
  const text = (s: number) => `<c r="${ref}"${s ? ` s="${s}"` : ''} t="inlineStr"><is><t xml:space="preserve">${escape(v)}</t></is></c>`;
  if (type === 'date' && /^\d{4}-\d{2}-\d{2}$/.test(v) && new Date(Date.parse(v + 'T00:00:00Z')).toISOString().slice(0, 10) === v) return `<c r="${ref}" s="${S_DATE}"><v>${serialOf(v)}</v></c>`;
  // the app keeps 25 for 25 %; Excel keeps the share
  const stored = type === 'pct' ? String(Number((Number(v) / 100).toPrecision(15))) : v;
  if ((type === 'n' || type === 'cur' || type === 'pct') && /^-?\d+(\.\d+)?$/.test(v) && v.replace(/^-/, '').replace('.', '').replace(/^0+(?=\d)/, '').length <= 15 && !/^-?0\d/.test(v)) {
    return `<c r="${ref}" s="${type === 'cur' ? S_CUR : type === 'pct' ? S_PCT : S_NUM}"><v>${stored}</v></c>`;
  }
  return text(/^[=+\-@\t\r]/.test(v) ? S_QUOTE : type === 's' ? S_TEXT : 0);
}
const head = (ref: string, v: string, kind: HeadKind | undefined) =>
  `<c r="${ref}" s="${kind === 'edit' ? S_HEAD_EDIT : kind === 'locked' ? S_HEAD_LOCK : S_HEAD}" t="inlineStr"><is><t xml:space="preserve">${escape(v)}</t></is></c>`;
/** A formula cell with the value the app calculated as cached result, so that readers without a calculation engine see the same value. */
function formulaXml(ref: string, v: string, formula: string, type: CellType | undefined): string {
  const numeric = /^-?\d+(\.\d+)?$/.test(v);
  const style = type === 'cur' ? S_CUR : type === 'pct' ? S_PCT : S_NUM;
  return `<c r="${ref}" s="${style}"${numeric ? '' : ' t="str"'}><f>${escape(formula)}</f><v>${escape(v)}</v></c>`;
}
const typedRows = (rows: string[][], types?: CellType[], view?: SheetView) => rows.map((r, i) => `<row r="${i + 1}">` + r.map((v, j) => {
  const ref = `${colName(j)}${i + 1}`;
  if (i === 0) return head(ref, v, view?.heads?.[j]);
  const f = view?.formulas?.find((x) => x.col === j);
  return f?.rows[i - 1] ? formulaXml(ref, v, f.formula.replace(/\{r\}/g, String(i + 1)), types?.[j]) : cellXml(ref, v, types?.[j]);
}).join('') + '</row>').join('');

/** A native Excel table needs data rows and unique, non-empty header texts without control characters; otherwise a plain filter is used. */
export function tableable(rows: string[][], view: SheetView | undefined): boolean {
  const head = rows[0] ?? [];
  return !!view?.filter && rows.length > 1 && head.length > 0 && rows.every((r) => r.length <= head.length)
    && head.every((h) => h.trim() !== '' && h.length <= 255 && !/[\u0000-\u001f]/.test(h)) && new Set(head.map((h) => h.toLowerCase())).size === head.length;
}
function tableXml(id: number, rows: string[][], view: SheetView): string {
  const ref = `A1:${colName(rows[0]!.length - 1)}${rows.length}`;
  const columns = rows[0]!.map((name, i) => {
    const f = view.formulas?.find((x) => x.col === i);
    // a calculated column: Excel copies the formula into rows added to the table
    return `<tableColumn id="${i + 1}" name="${escape(name)}"${f ? `><calculatedColumnFormula>${escape(f.formula.replace(/\{r\}/g, '2'))}</calculatedColumnFormula></tableColumn>` : '/>'}`;
  }).join('');
  return `<table xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" id="${id}" name="Tabelle${id}" displayName="Tabelle${id}" ref="${ref}" totalsRowShown="0"><autoFilter ref="${ref}"/><tableColumns count="${rows[0]!.length}">${columns}</tableColumns><tableStyleInfo name="TableStyleLight1" showRowStripes="0"/></table>`;
}

/** Header colour: `edit` = may be edited in Excel, `locked` = identifier or calculated (changes are ignored or checked on import). Excel sheet protection is not a security boundary and is not used. */
export type HeadKind = 'edit' | 'locked' | 'plain';
/** One data validation for a column (rows below the header). `formula` is in Excel syntax: a literal `"a,b"` or a named range `Name` for a list. */
export interface Validation { col: number; kind: 'list' | 'whole' | 'decimal' | 'date' | 'custom'; formula?: string; formula2?: string; prompt?: string; error?: string }
/** Native Excel usability of a sheet: frozen header, filter, column widths, coloured header, drop-downs and checks, highlight of empty mandatory cells. */
export interface SheetView { freeze?: boolean; filter?: boolean; widths?: number[]; heads?: HeadKind[]; validations?: Validation[]; mandatory?: number[]; formulas?: CellFormula[] }
/** A live formula of one column. `formula` is written for Excel row 2; `{r}` stands for the row number. `rows[i]` says whether data row i gets it. */
export interface CellFormula { col: number; formula: string; rows: boolean[] }
export interface NamedRange { name: string; ref: string }

const VALIDATION_ROWS = 500; // validated rows below the last used row, so that new objects typed into Excel are checked, too
function viewXml(rows: string[][], v: SheetView | undefined) {
  if (!v) return { before: '', after: '' };
  const last = Math.max(rows.length, 1) + VALIDATION_ROWS;
  const cols = v.widths?.length ? `<cols>${v.widths.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('')}</cols>` : '';
  const pane = v.freeze ? '<sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>' : '';
  const width = Math.max(...rows.map((r) => r.length), 1);
  const filter = v.filter && rows.length && !tableable(rows, v) ? `<autoFilter ref="A1:${colName(width - 1)}${rows.length}"/>` : '';
  const cf = (v.mandatory ?? []).map((c, i) => `<conditionalFormatting sqref="${colName(c)}2:${colName(c)}${last}"><cfRule type="expression" dxfId="0" priority="${i + 1}"><formula>LEN(TRIM(${colName(c)}2))=0</formula></cfRule></conditionalFormatting>`).join('');
  const dv = (v.validations ?? []).map((x) => {
    const range = `${colName(x.col)}2:${colName(x.col)}${last}`;
    const op = x.kind === 'list' || x.kind === 'custom' ? '' : ' operator="between"';
    return `<dataValidation type="${x.kind}"${op} allowBlank="1" showInputMessage="${x.prompt ? 1 : 0}" showErrorMessage="1"${x.error ? ` errorTitle="Ungültiger Wert" error="${escape(x.error.slice(0, 255))}"` : ''}${x.prompt ? ` promptTitle="Eingabe" prompt="${escape(x.prompt.slice(0, 255))}"` : ''} sqref="${range}">`
      + `<formula1>${escape(x.formula ?? '')}</formula1>${x.formula2 ? `<formula2>${escape(x.formula2)}</formula2>` : ''}</dataValidation>`;
  }).join('');
  return { before: pane + cols, after: filter + cf + (dv ? `<dataValidations count="${(v.validations ?? []).length}">${dv}</dataValidations>` : '') };
}

function definedNames(sheets: { name: string; rows: string[][]; view?: SheetView }[], names: NamedRange[]) {
  const filters = sheets.map((s, i) => (s.view?.filter && s.rows.length && !tableable(s.rows, s.view) ? `<definedName name="_xlnm._FilterDatabase" localSheetId="${i}" hidden="1">'${s.name.replace(/'/g, "''")}'!$A$1:$${colName(Math.max(...s.rows.map((r) => r.length), 1) - 1)}$${s.rows.length}</definedName>` : '')).join('');
  const all = names.map((n) => `<definedName name="${escape(n.name)}">${escape(n.ref)}</definedName>`).join('');
  return filters || all ? `<definedNames>${filters}${all}</definedNames>` : '';
}

/** A workbook with several sheets. `types` (per column) makes numbers, dates, currency and percentages native Excel cells; the header row is always text. */
export function workbook(sheets: { name: string; rows: string[][]; types?: CellType[]; view?: SheetView }[], names: NamedRange[] = []): Buffer {
  const ns = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
  const rel = 'http://schemas.openxmlformats.org/package/2006/relationships';
  const office = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
  const type = 'application/vnd.openxmlformats-officedocument.spreadsheetml';
  const files: Record<string, string> = {
    '[Content_Types].xml': `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="${type}.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="${type}.styles+xml"/>`
      + sheets.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="${type}.worksheet+xml"/>`).join('')
      + sheets.filter((s) => tableable(s.rows, s.view)).map((_, i) => `<Override PartName="/xl/tables/table${i + 1}.xml" ContentType="${type}.table+xml"/>`).join('') + '</Types>',
    '_rels/.rels': `<Relationships xmlns="${rel}"><Relationship Id="rId1" Type="${office}/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
    'xl/workbook.xml': `<workbook xmlns="${ns}" xmlns:r="${office}"><sheets>` + sheets.map((s, i) => `<sheet name="${escape(s.name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('') + '</sheets>' + definedNames(sheets, names) + (sheets.some((s) => s.view?.formulas?.length) ? '<calcPr fullCalcOnLoad="1"/>' : '') + '</workbook>',
    'xl/_rels/workbook.xml.rels': `<Relationships xmlns="${rel}">` + sheets.map((_, i) => `<Relationship Id="rId${i + 1}" Type="${office}/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('') + `<Relationship Id="rId${sheets.length + 1}" Type="${office}/styles" Target="styles.xml"/></Relationships>`,
  };
  let tables = 0;
  sheets.forEach((s, i) => {
    const v = viewXml(s.rows, s.view);
    let part = '';
    if (tableable(s.rows, s.view)) {
      const id = ++tables;
      files[`xl/tables/table${id}.xml`] = tableXml(id, s.rows, s.view!);
      files[`xl/worksheets/_rels/sheet${i + 1}.xml.rels`] = `<Relationships xmlns="${rel}"><Relationship Id="rId1" Type="${office}/table" Target="../tables/table${id}.xml"/></Relationships>`;
      part = '<tableParts count="1"><tablePart r:id="rId1"/></tableParts>';
    }
    files[`xl/worksheets/sheet${i + 1}.xml`] = `<worksheet xmlns="${ns}" xmlns:r="${office}">${v.before}<sheetData>${typedRows(s.rows, s.types, s.view)}</sheetData>${v.after}${part}</worksheet>`;
  });
  files['xl/styles.xml'] = STYLES;
  return zip(files);
}

export function xlsx(rows: string[][]): Buffer {
  const ns = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
  const rel = 'http://schemas.openxmlformats.org/package/2006/relationships';
  const office = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
  const data = sheetRows(rows);
  return zip({
    '[Content_Types].xml': '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>',
    '_rels/.rels': `<Relationships xmlns="${rel}"><Relationship Id="rId1" Type="${office}/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
    'xl/workbook.xml': `<workbook xmlns="${ns}" xmlns:r="${office}"><sheets><sheet name="ProzessTracking" sheetId="1" r:id="rId1"/></sheets></workbook>`,
    'xl/_rels/workbook.xml.rels': `<Relationships xmlns="${rel}"><Relationship Id="rId1" Type="${office}/worksheet" Target="worksheets/sheet1.xml"/></Relationships>`,
    'xl/worksheets/sheet1.xml': `<worksheet xmlns="${ns}"><sheetData>${data}</sheetData></worksheet>`,
  });
}
