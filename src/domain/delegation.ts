// Merging a returned delegation workbook: three-way comparison of handed-out, current and returned values.
import type { ProjectData } from './model.js';
import { checkCell, recomputeRow, withDefaults, type Definitions } from './v2/definitions.js';
import { accept as acceptIds, checkReturned, parseId } from './v2/numbering.js';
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
  /** Set when numbers were reserved for this delegation: new objects may come back with these ids. */
  reservation?: { delegation: string; counter: string };
}
/** Label of the change that creates a new object from a reserved number. */
export const NEW_OBJECT = '(neues Objekt)';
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
    ...(at(2)[2] && at(2)[3] ? { reservation: { delegation: String(at(2)[2]), counter: String(at(2)[3]) } } : {}),
    original: meta.filter((r) => r.number > 3).map((r) => line(r.values, columns.map((_, i) => i + 1))),
    entry: entry.filter((r) => r.number > 1).map((r) => line(r.values, positions)),
  };
}

/**
 * Compares every returned cell and applies the selected changes to a copy of the data.
 * `accept` null means: every safe change. Conflicts are applied only if named.
 */
export function merge(data: ProjectData, returned: Returned, accept: string[] | null): { changes: Change[]; rows: string[][]; applied: number; defs?: Definitions } {
  const rows = data.rows.map((r) => r.slice());
  const rowOf = new Map(rows.map((r, i) => [r[data.id]!.trim(), i]));
  const handed = new Map(returned.original.map((r) => [r[0]!.trim(), r]));
  const changes: Change[] = [];
  const pending: { change: Change; row: number; col: number }[] = [];
  const seen = new Set<string>();
  for (const line of returned.entry) {
    const objectId = line[0]!.trim();
    if (!objectId) continue;
    if (!handed.has(objectId) && returned.reservation && (!rowOf.has(objectId) || alreadyTaken(data, returned.reservation, objectId))) continue; // reserved number: handled below, or taken in an earlier return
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
  const created = newObjects(data, returned, accept, rows, changes);
  return { changes, rows, applied: applied + created.applied, ...(created.defs ? { defs: created.defs } : {}) };
}

function alreadyTaken(data: ProjectData, res: { delegation: string; counter: string }, id: string): boolean {
  const counter = data.defs?.counters.find((c) => c.id === res.counter);
  const seq = counter ? parseId(counter.schema, id)?.seq : undefined;
  return seq !== undefined && !!counter!.reservations.find((r) => r.delegation === res.delegation)?.used.includes(seq);
}

/** New objects that came back with a reserved number: the id must lie in the block reserved for this delegation and must not exist yet. */
function newObjects(data: ProjectData, returned: Returned, accept: string[] | null, rows: string[][], changes: Change[]): { applied: number; defs?: Definitions } {
  const res = returned.reservation, defs = data.defs;
  const counter = defs?.counters.find((c) => c.id === res?.counter);
  if (!res || !defs || !counter) return { applied: 0 };
  const existing = new Set(rows.map((r) => r[data.id]!.trim()));
  const wanted = returned.entry.filter((l) => l[0]!.trim() && !existing.has(l[0]!.trim()) && !returned.original.some((o) => o[0]!.trim() === l[0]!.trim()));
  const filled = wanted.filter((l) => l.slice(1).some((v) => v.trim() !== '')); // an unused reserved number is not an object
  const problems = checkReturned(counter, res.delegation, filled.map((l) => l[0]!.trim()), existing);
  const taken: string[] = [];
  for (const line of filled) {
    const id = line[0]!.trim(), key = id + ' ' + NEW_OBJECT;
    const row = Array<string>(data.headers.length).fill('');
    row[data.id] = id;
    const reasons = problems.filter((p) => p.startsWith(id + ':')).map((p) => p.slice(id.length + 2));
    returned.columns.forEach((name, i) => {
      const col = data.headers.indexOf(name), raw = line[i + 1] ?? '';
      if (col < 0 || col === data.id) return;
      const checked = checkCell(defs, data.headers, row, col, raw);
      if (checked.ok) row[col] = checked.value; else reasons.push(checked.error);
    });
    const done = recomputeRow(defs, withDefaults(defs, row));
    const change: Change = { key, objectId: id, column: NEW_OBJECT, before: '', handedOut: '', after: done.filter((v, c) => c !== data.id && v).join(' · '), state: reasons.length ? 'rejected' : 'apply', reason: reasons.join('; ') };
    changes.push(change);
    if (!reasons.length && (accept ? accept.includes(key) : true)) { rows.push(done); taken.push(id); }
  }
  return taken.length ? { applied: taken.length, defs: { ...defs, counters: defs.counters.map((c) => (c.id === counter.id ? { ...c, ...acceptIds(c, res.delegation, taken) } : c)) } } : { applied: 0 };
}
