// Merging a returned delegation workbook: three-way comparison of handed-out, current and returned values.
import type { ProjectData } from './model.js';
import { canChange, gateDescription, violations } from './rules.js';
import { canonical, kindOf } from './values.js';

export const MARKER = 'ProzessTracking-Delegation';
/** The hidden sheet that remembers what was handed out. */
export const META_SHEET = '_Ursprung';

export interface Returned {
  project: string;
  /** Names of the fields that were open for input. */
  columns: string[];
  /** [object id, value per column], as handed out and as returned. */
  original: string[][];
  entry: string[][];
}
export interface Change {
  key: string; objectId: string; column: string; before: string; handedOut: string; after: string;
  /** apply: safe; conflict: changed on both sides; rejected: not possible. */
  state: 'apply' | 'conflict' | 'rejected'; reason: string;
}

/** Describes only the violations this change would add. */
function newReasons(data: ProjectData, before: string[], after: string[]): string[] {
  const old = new Set(violations(data, before));
  return [...new Set(violations(data, after).filter((v) => !old.has(v)).map((v) => {
    const [col, kind, n] = v.split(':');
    const step = data.steps.find((t) => t.col === Number(col))!;
    const name = data.headers[step.col]!;
    if (kind === 'dep') return name + ' braucht: ' + data.headers[Number(n)] + ' erledigt';
    if (kind === 'gate') return name + ' braucht: ' + gateDescription(data, step.gates![Number(n)]!);
    return kind === 'pflicht' ? name + ' ist ein Pflichtschritt' : name + ': ungültiger Wert';
  }))].slice(0, 3);
}

/** Reads the parts of a workbook; the first row of each sheet record list carries its Excel row number. */
export function parseReturned(entry: { number: number; values: string[] }[], meta: { number: number; values: string[] }[]): Returned {
  const at = (n: number) => meta.find((r) => r.number === n)?.values ?? [];
  if (at(1)[0] !== MARKER || at(1)[1] !== '1') throw Error('Das ist keine Delegationsdatei von ProzessTracking.');
  const columns = at(3).slice(1).map((v) => String(v ?? ''));
  const width = columns.length;
  const line = (values: string[], index: number[]) => [String(values[0] ?? ''), ...index.map((i) => String(values[i] ?? ''))];
  const header = entry.find((r) => r.number === 1)?.values ?? [];
  const positions = columns.map((name) => header.findIndex((h) => h === name));
  if (!width || positions.some((p) => p < 1)) throw Error('Spaltenüberschriften im Blatt „Erfassung“ wurden verändert.');
  return {
    project: String(at(2)[1] ?? ''), columns,
    original: meta.filter((r) => r.number > 3).map((r) => line(r.values, columns.map((_, i) => i + 1))),
    entry: entry.filter((r) => r.number > 1).map((r) => line(r.values, positions)),
  };
}

/**
 * Compares every returned cell and applies the selected changes to a copy of the data.
 * `accept` null means: every safe change. Conflicts are applied only if named.
 */
export function merge(data: ProjectData, returned: Returned, accept: string[] | null): { changes: Change[]; rows: string[][]; applied: number } {
  const rows = data.rows.map((r) => r.slice());
  const rowOf = new Map(rows.map((r, i) => [r[data.id]!.trim(), i]));
  const handed = new Map(returned.original.map((r) => [r[0]!.trim(), r]));
  const changes: Change[] = [];
  const pending: { change: Change; row: number; col: number }[] = [];
  const seen = new Set<string>();
  for (const line of returned.entry) {
    const objectId = line[0]!.trim();
    if (!objectId) continue;
    returned.columns.forEach((column, i) => {
      const key = objectId + '\u0000' + column;
      const col = data.headers.indexOf(column);
      const step = data.steps.find((t) => t.col === col);
      const kind = step ? kindOf(step) : 'text';
      const norm = (v: string) => (step ? canonical(kind, v) : v);
      const origin = handed.get(objectId);
      const row = rowOf.get(objectId);
      const after = norm(line[i + 1] ?? ''), handedOut = norm(origin?.[i + 1] ?? '');
      const change: Change = { key, objectId, column, before: row === undefined || col < 0 ? '' : rows[row]![col]!, handedOut, after, state: 'rejected', reason: '' };
      if (!origin) change.reason = 'Objekt wurde nicht delegiert.';
      else if (after === handedOut) return; // the delegate did not touch it
      else if (seen.has(key)) change.reason = 'Objekt steht mehrfach in der Datei.';
      else if (row === undefined) change.reason = 'Objekt gibt es im Projekt nicht mehr.';
      else if (col < 0 || col === data.id) change.reason = 'Feld gibt es im Projekt nicht mehr.';
      else if (norm(change.before) === after) return; // already the same
      else {
        change.state = norm(change.before) === handedOut ? 'apply' : 'conflict';
        if (change.state === 'conflict') change.reason = 'Der Wert wurde inzwischen auch im Projekt geändert.';
        if (accept ? accept.includes(key) : change.state === 'apply') pending.push({ change, row, col });
      }
      seen.add(key);
      changes.push(change);
    });
  }
  // Predecessors may arrive in the same file: repeat as long as something becomes possible.
  let applied = 0;
  for (let progress = true; progress;) {
    progress = false;
    for (let i = pending.length - 1; i >= 0; i--) {
      const { change, row, col } = pending[i]!;
      if (!canChange(data, rows[row]!, col, change.after)) continue;
      rows[row]![col] = change.after;
      pending.splice(i, 1);
      applied++;
      progress = true;
    }
  }
  for (const { change, row, col } of pending) {
    const next = rows[row]!.slice();
    next[col] = change.after;
    change.state = 'rejected';
    change.reason = 'Regel verletzt: ' + (newReasons(data, rows[row]!, next).join(' · ') || 'Wert nicht zulässig.');
  }
  return { changes, rows, applied };
}
