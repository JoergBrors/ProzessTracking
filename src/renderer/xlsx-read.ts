// XLSX reader ported from the PoC. Runs in the sandboxed renderer: no Node access, no formulas executed.
import { importLimits } from '../domain/v2/limits.js';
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

export interface Workbook { sheets: string[]; read(index: number): SheetData & { formulas: number } }

/** Built-in Excel number formats that show a date. */
const DATE_FORMATS = new Set([14, 15, 16, 17, 18, 19, 20, 21, 22, 45, 46, 47]);
/** Which cell styles (xf index) are date formats: built-in ids or custom formats with date letters outside quotes. */
function dateStyles(styles: Document | null): Set<number> {
  const out = new Set<number>();
  if (!styles) return out;
  const custom = new Map(nodes(styles, 'numFmt').map((n) => [Number(n.getAttribute('numFmtId')), n.getAttribute('formatCode') ?? '']));
  const cellXfs = nodes(styles, 'cellXfs')[0];
  nodes(cellXfs ?? styles, 'xf').forEach((xf, i) => {
    const id = Number(xf.getAttribute('numFmtId') ?? 0), code = (custom.get(id) ?? '').replace(/"[^"]*"|\.|\[[^\]]*\]/g, '');
    if (DATE_FORMATS.has(id) || (custom.has(id) && /[ymd]/i.test(code) && !/^General$/i.test(code))) out.add(i);
  });
  return out;
}
const isoOfSerial = (serial: number) => new Date(Date.UTC(1899, 11, 30) + Math.floor(serial) * 86400000).toISOString().slice(0, 10);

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
  const dates = options.typed && z.has('xl/styles.xml') ? dateStyles(get('xl/styles.xml')) : new Set<number>();
  const shared = z.has('xl/sharedStrings.xml') ? nodes(get('xl/sharedStrings.xml'), 'si').map((si) => nodes(si, 't').map((t) => t.textContent).join('')) : [];
  return {
    sheets: sheets.map((s) => s.getAttribute('name') ?? ''),
    read(index) {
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
          if (nodes(cell, 'f').length) formulas++;
          const v = type === 's' ? shared[Number(value)] ?? '' : type === 'inlineStr' ? nodes(cell, 't').map((t) => t.textContent).join('') : type === 'b' ? (value === '1' ? 'true' : 'false') : value;
          if (!String(v).trim()) continue;
          if (options.typed && (type === null || type === 'n') && /^-?\d+(\.\d+)?([eE][+-]?\d+)?$/.test(String(v).trim())) {
            const serial = Number(v);
            values[column] = dates.has(Number(cell.getAttribute('s') ?? -1)) && serial >= 1 && serial < 2958466 ? isoOfSerial(serial) : String(serial);
            if (column >= 250) throw Error('Maximal 250 befüllte Excel-Spalten.');
            continue;
          }
          if (column >= 250) throw Error('Maximal 250 befüllte Excel-Spalten.');
          values[column] = String(v);
        }
        if (values.some((v) => String(v ?? '').trim())) records.push({ number, values });
        if (records.length > (options.typed ? importLimits.rows : 10050)) throw Error(`Zu viele befüllte Zeilen (max. ${options.typed ? '500.001' : '10.050'} einschließlich Kopfbereich).`);
      }
      if (!records.length) throw Error('Leeres Arbeitsblatt.');
      return { name: sheet.getAttribute('name') ?? '', records, formulas };
    },
  };
}
