// Template operations ported from the PoC.
import { colName } from './columns.js';
import type { LayoutItem, ProjectData, Step } from './model.js';
import { violations } from './rules.js';
import { validate } from './validate.js';
import { canonical, kindOf } from './values.js';

const copy = (s: ProjectData): ProjectData => JSON.parse(JSON.stringify(s));
const lower = (s: string) => s.toLocaleLowerCase('de-DE');

export function addColumn(s: ProjectData, name: string, role: 'data' | 'step'): ProjectData {
  const n = String(name).trim();
  if (!n) throw Error('Bitte einen Spaltennamen eingeben.');
  if (s.headers.some((h) => lower(h) === lower(n))) throw Error('Dieser Spaltenname ist bereits vorhanden.');
  if (s.headers.length >= 250) throw Error('Maximal 250 Spalten im Projekt.');
  if (!['data', 'step'].includes(role)) throw Error('Ungültige Spaltenfunktion.');
  const next = copy(s), col = next.headers.length;
  next.headers.push(n);
  for (const row of next.rows) row.push(role === 'step' ? 'Offen' : '');
  if (role === 'step') next.steps.push({ col, required: true, deps: [] });
  if (next.excelColumns) {
    const index = Math.max(-1, ...next.excelColumns.map((c) => c.index)) + 1;
    if (index >= 250) throw Error('Keine freie Excel-Spalte innerhalb des Limits.');
    next.excelColumns.push({ index, header: n });
  }
  return validate(next);
}

export function renameFields(s: ProjectData, names: string[]): ProjectData {
  if (!Array.isArray(names) || names.length !== s.headers.length || names.some((n) => typeof n !== 'string')) throw Error('Ungültige Feldnamen.');
  const headers = names.map((n) => n.trim());
  if (headers.some((n) => !n)) throw Error('Jedes Feld braucht eine Bezeichnung.');
  if (new Set(headers.map(lower)).size !== headers.length) throw Error('Feldnamen müssen eindeutig sein. Bitte doppelte Bezeichnungen korrigieren.');
  if (headers.every((h, i) => h === s.headers[i])) return s;
  // Freeze the legacy export schema before renaming display headers.
  return validate({ ...s, headers, excelColumns: s.excelColumns || s.headers.map((header, index) => ({ index, header })) });
}

export function addObject(s: ProjectData, id: string, label: string): ProjectData {
  const key = String(id).trim();
  if (!key) throw Error('Bitte eine Objekt-ID eingeben.');
  if (s.rows.some((r) => r[s.id]!.trim() === key)) throw Error('ID bereits vorhanden.');
  if (s.rows.length >= 10000) throw Error('Maximal 10.000 Objekte.');
  const row = s.headers.map(() => '');
  row[s.id] = key;
  if (s.label !== s.id) row[s.label] = String(label).trim() || key;
  for (const t of s.steps) row[t.col] = kindOf(t) === 'status' ? 'Offen' : '';
  return validate({ ...s, rows: [...s.rows, row] });
}

/** New rules with value conversion on type changes; reports resulting violations for confirmation. */
export function applyRules(s: ProjectData, steps: Step[]): { data: ProjectData; conflicts: number } {
  const next = copy(s);
  next.steps = steps;
  validate(next);
  for (const t of next.steps) {
    const old = s.steps.find((x) => x.col === t.col);
    if (!old) throw Error('Prozessschritte können hier nicht hinzugefügt werden.');
    if (kindOf(old) === kindOf(t)) continue;
    for (const r of next.rows) {
      const v = r[t.col]!;
      r[t.col] = kindOf(old) === 'status' && kindOf(t) !== 'status' && v === 'Offen' ? '' : canonical(kindOf(t), v);
    }
  }
  return { data: next, conflicts: next.rows.reduce((a, r) => a + violations(next, r).length, 0) };
}

/** Finding B2: mutual blocking through conditional "done" gates passes validation; used to warn. */
export function hasConditionalCycle(s: ProjectData): boolean {
  const edges = new Map(s.steps.map((t) => [t.col, [...t.deps, ...(t.gates || []).filter((g) => g.op === 'done').map((g) => g.source)]]));
  const done = new Set<number>(), visiting = new Set<number>();
  const visit = (c: number): boolean => {
    if (visiting.has(c)) return true;
    if (done.has(c)) return false;
    visiting.add(c);
    const found = (edges.get(c) ?? []).some(visit);
    visiting.delete(c);
    done.add(c);
    return found;
  };
  return [...edges.keys()].some(visit);
}

export function defaultGroup(s: ProjectData, col: number): string {
  const h = s.headers[col]!.toLowerCase();
  if (col === s.id || col === s.label || /standort|straße|strasse|staße|haus.?nummer|haus-\s*nummer|anschrift|adresse|postleitzahl|gebäude|^ort$/.test(h)) return 'Objekt & Standort';
  if (/team/.test(h)) return 'Team & Einsatzplanung';
  if (/auskund|begehung/.test(h)) return 'Auskundung';
  if (/gee|bewohner|anmeldung/.test(h)) return 'Genehmigungen & Bewohner';
  if (/rechnung|end.?abnahme|freigabe ksk/.test(h)) return 'Abnahme & Abschluss';
  if (/montage/.test(h)) return 'Montage';
  return s.steps.some((t) => t.col === col) ? 'Prozessschritte' : 'Weitere Stammdaten';
}

export function layoutFields(s: ProjectData): LayoutItem[] {
  const custom = s.layout || [], used = new Set(custom.map((x) => x.col));
  return [...custom.map((x) => ({ ...x })), ...s.headers.flatMap((h, col): LayoutItem[] =>
    used.has(col) ? [] : [{ col, group: defaultGroup(s, col), width: h.length > 42 ? 'wide' : 'half' }])];
}

export const excelPosition = (s: ProjectData, col: number) => colName(s.excelColumns?.[col]?.index ?? col);
