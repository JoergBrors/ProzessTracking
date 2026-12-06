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

export function zip(files: Record<string, string>): Buffer {
  const parts: Buffer[] = [], central: Buffer[] = [];
  let offset = 0;
  for (const [name, text] of Object.entries(files)) {
    const n = Buffer.from(name), data = Buffer.from(text), sum = crc32(data);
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
const S_TEXT = 1, S_DATE = 2, S_CUR = 3, S_PCT = 4, S_NUM = 5, S_QUOTE = 6;
const STYLES = `<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">`
  + `<numFmts count="3"><numFmt numFmtId="164" formatCode="yyyy\-mm\-dd"/><numFmt numFmtId="165" formatCode="#,##0.00\ &quot;€&quot;"/><numFmt numFmtId="166" formatCode="0.0#\ &quot;%&quot;"/></numFmts>`
  + `<fonts count="1"><font><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border/></borders>`
  + `<cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="7"><xf/><xf numFmtId="49" applyNumberFormat="1"/><xf numFmtId="164" applyNumberFormat="1"/><xf numFmtId="165" applyNumberFormat="1"/><xf numFmtId="166" applyNumberFormat="1"/><xf numFmtId="0"/><xf numFmtId="49" applyNumberFormat="1" quotePrefix="1"/></cellXfs></styleSheet>`;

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
  if ((type === 'n' || type === 'cur' || type === 'pct') && /^-?\d+(\.\d+)?$/.test(v) && v.replace(/^-/, '').replace('.', '').replace(/^0+(?=\d)/, '').length <= 15 && !/^-?0\d/.test(v)) {
    return `<c r="${ref}" s="${type === 'cur' ? S_CUR : type === 'pct' ? S_PCT : S_NUM}"><v>${v}</v></c>`;
  }
  return text(/^[=+\-@\t\r]/.test(v) ? S_QUOTE : type === 's' ? S_TEXT : 0);
}
const typedRows = (rows: string[][], types?: CellType[]) => rows.map((r, i) => `<row r="${i + 1}">` + r.map((v, j) => cellXml(`${colName(j)}${i + 1}`, v, i === 0 ? undefined : types?.[j])).join('') + '</row>').join('');

/** A workbook with several sheets. `types` (per column) makes numbers, dates, currency and percentages native Excel cells; the header row is always text. */
export function workbook(sheets: { name: string; rows: string[][]; types?: CellType[] }[]): Buffer {
  const ns = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
  const rel = 'http://schemas.openxmlformats.org/package/2006/relationships';
  const office = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
  const type = 'application/vnd.openxmlformats-officedocument.spreadsheetml';
  const files: Record<string, string> = {
    '[Content_Types].xml': `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="${type}.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="${type}.styles+xml"/>`
      + sheets.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="${type}.worksheet+xml"/>`).join('') + '</Types>',
    '_rels/.rels': `<Relationships xmlns="${rel}"><Relationship Id="rId1" Type="${office}/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
    'xl/workbook.xml': `<workbook xmlns="${ns}" xmlns:r="${office}"><sheets>` + sheets.map((s, i) => `<sheet name="${escape(s.name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('') + '</sheets></workbook>',
    'xl/_rels/workbook.xml.rels': `<Relationships xmlns="${rel}">` + sheets.map((_, i) => `<Relationship Id="rId${i + 1}" Type="${office}/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('') + `<Relationship Id="rId${sheets.length + 1}" Type="${office}/styles" Target="styles.xml"/></Relationships>`,
  };
  sheets.forEach((s, i) => (files[`xl/worksheets/sheet${i + 1}.xml`] = `<worksheet xmlns="${ns}"><sheetData>${typedRows(s.rows, s.types)}</sheetData></worksheet>`));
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
