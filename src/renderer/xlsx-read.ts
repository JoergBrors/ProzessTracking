// XLSX reader ported from the PoC. Runs in the sandboxed renderer: no Node access, no formulas executed.
import { importLimits } from '../domain/v2/limits.js';
import { formatKind, numericCell, type CellKind } from '../domain/v2/cells.js';
import type { SheetData } from '../domain/import.js';

const decoder = new TextDecoder('utf-8');
const parse = (s: string) => {
  const d = new DOMParser().parseFromString(s, 'application/xml');
  if (d.querySelector('parsererror') || d.doctype) throw Error('Ungültige XML-Datei');
  return d;
};
const nodes = (d: Document | Element, t: string) => [...d.getElementsByTagNameNS('*', t)];
function colIndex(ref: string) {
  let n = 0;
  for (const c of (ref.match(/^[A-Z]+/) || [''])[0]!) n = n * 26 + c.charCodeAt(0) - 64;
  return n - 1;
}

async function unzip(buffer: ArrayBuffer, budget: number): Promise<Map<string, string>> {
  const a = new Uint8Array(buffer), v = new DataView(buffer);
  let end = -1;
  for (let i = a.length - 22; i >= Math.max(0, a.length - 65557); i--) {
    if (v.getUint32(i, true) === 0x06054b50 && i + 22 + v.getUint16(i + 20, true) === a.length) { end = i; break; }
  }
  if (end < 0) throw Error('Keine gültige XLSX-ZIP-Datei.');
  let p = v.getUint32(end + 16, true), total = 0;
  const count = v.getUint16(end + 10, true), out = new Map<string, string>();
  if (count > 3000) throw Error('Zu viele ZIP-Einträge.');
  for (let i = 0; i < count; i++) {
    if (v.getUint32(p, true) !== 0x02014b50) throw Error('ZIP-Verzeichnis ungültig.');
    const flags = v.getUint16(p + 8, true), method = v.getUint16(p + 10, true), size = v.getUint32(p + 20, true), expected = v.getUint32(p + 24, true);
    const nl = v.getUint16(p + 28, true), extra = v.getUint16(p + 30, true), comment = v.getUint16(p + 32, true), offset = v.getUint32(p + 42, true);
    const name = decoder.decode(a.slice(p + 46, p + 46 + nl));
    p += 46 + nl + extra + comment;
    if (!name.endsWith('.xml') && !name.endsWith('.rels')) continue;
    total += expected;
    if (total > budget || flags & 1) throw Error('ZIP zu groß oder verschlüsselt.');
    if (v.getUint32(offset, true) !== 0x04034b50) throw Error('ZIP-Header ungültig.');
    const start = offset + 30 + v.getUint16(offset + 26, true) + v.getUint16(offset + 28, true);
    if (start + size > a.length) throw Error('ZIP-Eintrag abgeschnitten.');
    let bytes: Uint8Array<ArrayBuffer> = a.slice(start, start + size);
    if (method === 8) {
      const reader = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader();
      const chunks: Uint8Array[] = [];
      let length = 0;
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        length += value.length;
        if (length > expected || length > budget) { await reader.cancel(); throw Error('ZIP-Größenlimit überschritten.'); }
        chunks.push(value);
      }
      bytes = new Uint8Array(length);
      let at = 0;
      for (const chunk of chunks) { bytes.set(chunk, at); at += chunk.length; }
    } else if (method !== 0) throw Error('Nicht unterstützte ZIP-Kompression.');
    if (bytes.length !== expected) throw Error('ZIP-Größe ungültig.');
    out.set(name, decoder.decode(bytes));
  }
  return out;
}

export interface Workbook { /** the file has data validations (drop-downs) */ validations: boolean; sheets: string[]; read(index: number, emptyAllowed?: boolean): SheetData & { formulas: number } }

/** Per cell style (xf index): what its number format means, and the format code. */
function cellStyles(styles: Document | null): { kind: CellKind; code: string }[] {
  if (!styles) return [];
  const custom = new Map(nodes(styles, 'numFmt').map((n) => [Number(n.getAttribute('numFmtId')), n.getAttribute('formatCode') ?? '']));
  const cellXfs = nodes(styles, 'cellXfs')[0];
  return nodes(cellXfs ?? styles, 'xf').map((xf) => {
    const id = Number(xf.getAttribute('numFmtId') ?? 0), code = custom.get(id);
    return { kind: formatKind(id, code), code: code ?? '' };
  });
}

/** `typed`: dates become ISO text and numbers canonical decimal text (used for master workbooks; the import wizard keeps the raw values). */
export async function openWorkbook(file: File, options: { typed?: boolean } = {}): Promise<Workbook> {
  if (file.size > (options.typed ? importLimits.fileBytes : 20000000)) throw Error(`Maximal ${options.typed ? 160 : 20} MB XLSX.`);
  const z = await unzip(await file.arrayBuffer(), options.typed ? importLimits.xmlBytes : 50000000);
  const get = (p: string) => {
    const text = z.get(p);
    if (text === undefined) throw Error('XLSX-Bestandteil fehlt: ' + p);
    return parse(text);
  };
  const sheets = nodes(get('xl/workbook.xml'), 'sheet');
  if (!sheets.length) throw Error('Kein Tabellenblatt.');
  const rels = nodes(get('xl/_rels/workbook.xml.rels'), 'Relationship');
  const styles = z.has('xl/styles.xml') ? cellStyles(get('xl/styles.xml')) : [];
  const date1904 = ['1', 'true'].includes(nodes(get('xl/workbook.xml'), 'workbookPr')[0]?.getAttribute('date1904') ?? '');
  const shared = z.has('xl/sharedStrings.xml') ? nodes(get('xl/sharedStrings.xml'), 'si').map((si) => nodes(si, 't').map((t) => t.textContent).join('')) : [];
  return {
    sheets: sheets.map((s) => s.getAttribute('name') ?? ''),
    validations: [...z].some(([n, t]) => n.startsWith('xl/worksheets/') && t.includes('<dataValidation')),
    read(index, emptyAllowed = false) {
      const sheet = sheets[index];
      if (!sheet) throw Error('Tabellenblatt nicht verfügbar.');
      const rid = sheet.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'id') || sheet.getAttribute('r:id');
      const rel = rels.find((r) => r.getAttribute('Id') === rid);
      if (!rel || rel.getAttribute('TargetMode') === 'External') throw Error('Arbeitsblatt nicht verfügbar.');
      const target = rel.getAttribute('Target');
      if (!target) throw Error('Arbeitsblatt ohne Dateipfad.');
      const path: string[] = [];
      for (const part of (target.startsWith('/') ? target.slice(1) : 'xl/' + target).split('/')) {
        if (part === '..') path.pop();
        else if (part !== '.') path.push(part);
      }
      const records: SheetData['records'] = [];
      let last = 0, formulas = 0;
      for (const row of nodes(get(path.join('/')), 'row')) {
        const number = Number(row.getAttribute('r')) || last + 1;
        last = number;
        const values: string[] = [];
        let column = -1;
        for (const cell of nodes(row, 'c')) {
          // The reference is optional in OOXML; count on without it (finding B1).
          const ref = cell.getAttribute('r');
          column = ref ? colIndex(ref) : column + 1;
          if (column < 0) continue;
          const type = cell.getAttribute('t'), value = nodes(cell, 'v')[0]?.textContent ?? '';
          if (nodes(cell, 'f').length) {
            formulas++;
            if (options.typed && !nodes(cell, 'v').length) throw Error(`Formel ohne gespeichertes Ergebnis in Zelle ${ref ?? ''}. Bitte die Datei in Excel öffnen und speichern.`);
          }
          if (type === 's' && shared[Number(value)] === undefined) throw Error('Beschädigte Textreferenz in Zelle ' + (ref ?? ''));
          const v = type === 's' ? shared[Number(value)]! : type === 'inlineStr' ? nodes(cell, 't').map((t) => t.textContent).join('') : type === 'b' ? (value === '1' ? 'true' : 'false') : value;
          if (!String(v).trim()) continue;
          if (column >= 250) throw Error('Maximal 250 befüllte Excel-Spalten.');
          if (type === null || type === 'n') {
            const style = styles[Number(cell.getAttribute('s') ?? 0)];
            values[column] = numericCell(String(v), style?.kind ?? 'number', { date1904, typed: !!options.typed, code: style?.code ?? '' });
            continue;
          }
          values[column] = String(v);
        }
        if (values.some((v) => String(v ?? '').trim())) records.push({ number, values });
        if (records.length > (options.typed ? importLimits.rows : 10050)) throw Error(`Zu viele befüllte Zeilen (max. ${options.typed ? '500.001' : '10.050'} einschließlich Kopfbereich).`);
      }
      if (!records.length && !emptyAllowed) throw Error('Leeres Arbeitsblatt.');
      return { name: sheet.getAttribute('name') ?? '', records, formulas };
    },
  };
}

/** The plain text of a Word, PowerPoint or Excel file, read in the window; formulas and macros are not executed. */
export async function officeText(file: File): Promise<string> {
  if (/\.xlsx$/i.test(file.name)) {
    const book = await openWorkbook(file);
    return book.sheets.map((name, i) => '## ' + name + '\n' + book.read(i, true).records.map((r) => Array.from(r.values, (v) => v ?? '').join('\t')).join('\n')).join('\n\n');
  }
  const zip = await unzip(await file.arrayBuffer(), 50000000);
  const parts = /\.docx$/i.test(file.name) ? ['word/document.xml']
    : [...zip.keys()].filter((p) => /^ppt\/slides\/slide\d+\.xml$/.test(p)).sort((a, b) => Number(a.match(/\d+/)![0]) - Number(b.match(/\d+/)![0]));
  if (!parts.length || parts.some((p) => !zip.has(p))) throw Error('Die Office-Datei enthält keinen lesbaren Text.');
  return parts.map((p) => nodes(parse(zip.get(p)!), 'p').map((para) => nodes(para, 't').map((t) => t.textContent).join('')).filter(Boolean).join('\n')).join('\n\n');
}
