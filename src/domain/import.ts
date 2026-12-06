// Import mapping ported from the PoC.
import { colName } from './columns.js';
import { STATUS, type Kind, type ProjectData } from './model.js';
import { validate } from './validate.js';
import { canonical, norm } from './values.js';

export interface SheetData { name: string; records: { number: number; values: string[] }[] }
export interface Prepared {
  headers: string[]; originals: string[]; indices: number[]; rows: string[][]; rowNumbers: number[];
  name: string; headerRow: number; subheaderRow: number; dataStart: number;
}
export type Role = 'data' | 'id' | 'label' | 'step' | 'ignore';
export interface Definition { name: string; role: Role; kind?: Kind }
const lower = (s: string) => s.toLocaleLowerCase('de-DE');

function uniqueHeaders(raw: string[], indices: number[]): string[] {
  const used = new Set<string>();
  return raw.map((v, i) => {
    const base = String(v ?? '').trim() || 'Spalte ' + colName(indices[i]!);
    let name = base, n = 2;
    while (used.has(lower(name))) name = base + ' (' + n++ + ')';
    used.add(lower(name));
    return name;
  });
}

export function prepareSheet(sheet: SheetData, headerRow: number, subheaderRow = 0, dataStart = Math.max(headerRow, subheaderRow) + 1): Prepared {
  const header = headerRow === 0 ? [] : sheet.records.find((r) => r.number === headerRow)?.values;
  if (!header) throw Error('Prozesszeile nicht gefunden.');
  if (subheaderRow && (headerRow === 0 || subheaderRow <= headerRow)) throw Error('Unterprozesszeile muss nach der Prozesszeile liegen.');
  const sub = subheaderRow ? sheet.records.find((r) => r.number === subheaderRow)?.values : [];
  if (!sub) throw Error('Unterprozesszeile nicht gefunden.');
  if (!Number.isInteger(dataStart) || dataStart <= Math.max(headerRow, subheaderRow) || dataStart > 1048576) throw Error('Erste Datenzeile muss nach den Kopfzeilen liegen (max. 1.048.576).');
  const data = sheet.records.filter((r) => r.number >= dataStart);
  if (data.length > 10000) throw Error('Maximal 10.000 Objekte nach der Kopfzeile.');
  const n = Math.max(header.length, sub.length, ...data.map((r) => r.values.length));
  const indices = Array.from({ length: n }, (_, i) => i).filter((i) => String(header[i] ?? '').trim() || String(sub[i] ?? '').trim() || data.some((r) => String(r.values[i] ?? '').trim()));
  if (!indices.length) throw Error('Keine befüllten Spalten ab Prozesszeile gefunden.');
  let group = '';
  const names = Array.from({ length: n }, (_, i) => {
    const top = String(header[i] ?? '').trim(), bottom = String(sub[i] ?? '').trim();
    if (top) group = top;
    return subheaderRow && bottom ? (group && group.toLowerCase() !== bottom.toLowerCase() ? group + ' / ' + bottom : bottom) : top;
  });
  const originals = indices.map((i) => names[i]!);
  return {
    headers: uniqueHeaders(originals, indices), originals, indices,
    rows: data.map((r) => indices.map((i) => String(r.values[i] ?? ''))), rowNumbers: data.map((r) => r.number),
    name: sheet.name, headerRow, subheaderRow, dataStart,
  };
}

export function suggestRoles(p: Prepared): { roles: Role[]; generateId: boolean } {
  const id = p.headers.findIndex((h) => /^(objekt[- _]?id|kunden[- _]?(id|nummer|nr\.?)|gebäude[- _]?id|id|adress[- _]?id|tracking[- _]?id)$/i.test(h));
  const label = p.headers.findIndex((h, i) => i !== id && /^(gebäude|adresse|kunde|kundenname|name|anschrift|objekt|standort)$/i.test(h));
  const roles = p.headers.map((h, i): Role => {
    if (i === id) return 'id';
    if (i === label) return 'label';
    if (/^(ort|plz|postleitzahl|stadt|straße|strasse|staße|haus[\s-]*nummer(?:[\s-]*zusatz)?|telefon|e-mail|email|kontaktperson|vorname|nachname|kundennummer|bemerkung|notiz)$/i.test(h)) return 'data';
    if (p.headerRow === 0) {
      const values = p.rows.map((r) => r[i]!).filter((v) => v.trim()).slice(0, 30);
      return values.length && values.every((v) => STATUS.includes(norm(v))) ? 'step' : 'data';
    }
    return 'step';
  });
  return { roles, generateId: id < 0 };
}

export function suggestKind(header: string): Kind {
  const compact = header.replace(/[\s.-]/g, '');
  return /termin|datum|date/i.test(header) ? 'date' : /team|nummer|kennung/i.test(header) ? 'text' : /freigabe|geeliegtvor/i.test(compact) ? 'approval' : 'status';
}

export function projectFromMapping(p: Prepared, definitions: Definition[], generateId = false): ProjectData {
  const keep = definitions.map((d, i) => ({ ...d, source: i, name: String(d.name).trim() })).filter((d) => d.role !== 'ignore');
  if (keep.some((d) => !d.name)) throw Error('Alle übernommenen Spalten brauchen einen Namen.');
  if (new Set(keep.map((d) => lower(d.name))).size !== keep.length) throw Error('Spaltennamen müssen eindeutig sein. Bitte doppelte Namen ändern.');
  const idCount = keep.filter((d) => d.role === 'id').length;
  if (generateId && idCount !== 0) throw Error('Bei automatischer ID bitte keine Spalte als Objekt-ID zuordnen.');
  if (!generateId && idCount !== 1) throw Error('Eine eindeutige ID-Spalte wählen oder automatische Objekt-ID aktivieren.');
  if (generateId) {
    let name = 'Tracking-ID', n = 2;
    while (keep.some((d) => lower(d.name) === lower(name))) name = 'Tracking-ID (' + n++ + ')';
    keep.unshift({ name, role: 'id', source: -1 });
  }
  if (keep.length > 250) throw Error('Maximal 250 Spalten im Projekt einschließlich automatisch erzeugter ID.');
  if (keep.filter((d) => d.role === 'label').length > 1) throw Error('Höchstens eine Spalte als Anzeigename festlegen.');
  const id = keep.findIndex((d) => d.role === 'id'), labelIndex = keep.findIndex((d) => d.role === 'label');
  const steps = keep.flatMap((d, i) => (d.role === 'step' ? [{ col: i, kind: d.kind || ('status' as Kind), required: true, deps: [], gates: [] }] : []));
  if (!steps.length) throw Error('Mindestens eine Spalte als Prozessschritt festlegen.');
  const seen = new Set<string>();
  const rows = p.rows.map((r, j) => {
    const line = p.rowNumbers[j]!;
    const rawId = generateId ? 'PT-' + String(line).padStart(6, '0') : r[keep[id]!.source]!.trim();
    if (!rawId) throw Error('Excel-Zeile ' + line + ': Objekt-ID fehlt. Bitte ID-Spalte oder Daten prüfen.');
    if (seen.has(rawId)) throw Error('Excel-Zeile ' + line + ': doppelte Objekt-ID ' + rawId + '. Bitte eindeutige ID-Spalte wählen.');
    seen.add(rawId);
    return keep.map((d) => (d.source === -1 ? rawId : d.role === 'step' ? canonical(d.kind || 'status', r[d.source]) : r[d.source]!));
  });
  const maxIndex = Math.max(-1, ...p.indices);
  const excelColumns = keep.map((d) => (d.source === -1 ? { index: maxIndex + 1, header: d.name }
    : { index: p.indices[d.source]!, header: p.headerRow === 0 ? d.name : p.originals[d.source]! }));
  return validate({ version: 1, headers: keep.map((d) => d.name), id, label: labelIndex < 0 ? id : labelIndex, steps, rows, excelColumns });
}
