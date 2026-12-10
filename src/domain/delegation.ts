// Merging a returned delegation workbook: three-way comparison of handed-out, current and returned values.
import { deletedReason } from './trash.js';
import type { Created } from './model.js';
import type { ProjectData } from './model.js';
import { checkCell, checkRow, dependencyProblems, recomputeRow, type Definitions } from './v2/definitions.js';
import { accept as acceptIds, checkReturned, parseId } from './v2/numbering.js';
import { canChange, gateDescription, violations } from './rules.js';
import { canonical, kindOf } from './values.js';
import { sameForm } from './v2/kinds.js';

export const MARKER = 'ProzessTracking-Delegation';
/** The hidden sheet that remembers what was handed out. */
export const META_SHEET = '_Ursprung';

export interface Returned {
  project: string;
  /** Id of the delegation, as written into the file. Only a key: what it stands for comes from the stored baseline. */
  delegation: string;
  /** Names of the fields that were open for input. */
  columns: string[];
  /** [object id, value per column], as handed out and as returned. */
  original: string[][];
  entry: string[][];
  /** Set when numbers were reserved for this delegation: new objects may come back with these ids. */
  reservation?: { delegation: string; counter: string };
  /** hidden row key per entry line ('' for rows of existing objects) */
  keys?: string[];
  /** from the stored baseline: keys of the empty rows, objects already created, objects whose identity changed */
  fresh?: string[];
  open?: boolean;
  stale?: string[];
}
/** Hidden column that identifies the rows for new objects. */
export const ROW_KEY = '_Zeilenschlüssel';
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

/**
 * Replaces everything the file claims about the delegation by the baseline stored when it was handed out: which objects, which fields were
 * editable, the handed-out values and the reservation. The file only contributes the values that were entered.
 */
export function trusted(data: ProjectData, r: Returned): Returned {
  const base = r.delegation ? data.issued?.find((i) => i.id === r.delegation) : undefined;
  if (!base) throw Error('Diese Delegationsdatei wurde von diesem Projekt nicht ausgegeben oder stammt aus einer älteren Programmversion. Bitte die Delegation neu ausgeben.');
  if (base.state === 'failed') throw Error('Diese Delegation wurde nie ausgegeben (die Datei konnte nicht gespeichert werden). Bitte neu ausgeben.');
  const at = base.columns.map((c) => r.columns.indexOf(c));
  if (at.some((i) => i < 0)) throw Error('Die Spalten der Delegationsdatei wurden verändert.');
  // a row that already became an object stays that object, even if its id was overwritten in the file
  const made = new Map((base.created ?? []).filter((c) => c.key).map((c) => [c.key!, c.id]));
  return {
    project: r.project, delegation: base.id, columns: base.columns,
    original: base.objects.map((o, i) => [o, ...(base.base ?? base.values)[i]!]),
    entry: r.entry.map((l, n) => [made.get(r.keys?.[n] ?? '') ?? l[0]!, ...at.map((i) => l[i + 1] ?? '')]),
    ...(r.keys ? { keys: r.keys } : {}), ...(base.fresh ? { fresh: base.fresh } : {}), ...(base.open ? { open: true } : {}),
    ...(base.reservation ? { reservation: base.reservation } : {}),
  };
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
  const keyAt = header.indexOf(ROW_KEY);
  const lines = entry.filter((r) => r.number > 1);
  return {
    ...(keyAt > 0 ? { keys: lines.map((r) => String(r.values[keyAt] ?? '')) } : {}),
    project: String(at(2)[1] ?? ''), delegation: String(at(1)[2] ?? ''), columns,
    ...(at(2)[2] && at(2)[3] ? { reservation: { delegation: String(at(2)[2]), counter: String(at(2)[3]) } } : {}),
    original: meta.filter((r) => r.number > 3).map((r) => line(r.values, columns.map((_, i) => i + 1))),
    entry: lines.map((r) => line(r.values, positions)),
  };
}

/**
 * Compares every returned cell and applies the selected changes to a copy of the data.
 * `accept` null means: every safe change. Conflicts are applied only if named.
 */
export function merge(data: ProjectData, returned: Returned, accept: string[] | null): { changes: Change[]; rows: string[][]; applied: number; created: Created[]; defs?: Definitions } {
  const rows = data.rows.map((r) => r.slice());
  const rowOf = new Map(rows.map((r, i) => [r[data.id]!.trim(), i]));
  const handed = new Map(returned.original.map((r) => [r[0]!.trim(), r]));
  const changes: Change[] = [];
  const pending: { change: Change; row: number; col: number }[] = [];
  const seen = new Set<string>();
  const free = freshLines(returned);
  for (const line of returned.entry) {
    const objectId = line[0]!.trim();
    if (!objectId || (free.has(line) && !handed.has(objectId))) continue; // rows for new objects are handled below
    if (!handed.has(objectId) && usable(data, returned.reservation) && (!rowOf.has(objectId) || alreadyTaken(data, returned.reservation!, objectId))) continue; // reserved number: handled below, or taken in an earlier return
    returned.columns.forEach((column, i) => {
      const key = objectId + '\u0000' + column;
      const col = data.headers.indexOf(column);
      const step = data.steps.find((t) => t.col === col);
      const kind = step ? kindOf(step) : 'text';
      const norm = (v: string) => sameForm(data, col, step ? canonical(kind, v) : v);
      const origin = handed.get(objectId);
      const row = rowOf.get(objectId);
      const after = norm(line[i + 1] ?? ''), handedOut = norm(origin?.[i + 1] ?? '');
      let field: ReturnType<typeof checkCell> | undefined;
      const change: Change = { key, objectId, column, before: row === undefined || col < 0 ? '' : rows[row]![col]!, handedOut, after, state: 'rejected', reason: '' };
      if (returned.stale?.includes(objectId)) { if (after === handedOut) return; change.reason = 'Das Objekt wurde gelöscht und unter derselben ID neu angelegt.'; }
      else if (!origin) change.reason = returned.reservation && row === undefined ? 'Für diese Delegation gibt es keine gültige Nummernreservierung.' : 'Objekt wurde nicht delegiert.';
      else if (after === handedOut) return; // the delegate did not touch it
      else if (seen.has(key)) change.reason = 'Objekt steht mehrfach in der Datei.';
      else if (row === undefined) change.reason = deletedReason(data, objectId) ?? 'Objekt gibt es im Projekt nicht mehr.';
      else if (col < 0 || col === data.id) change.reason = 'Feld gibt es im Projekt nicht mehr.';
      else if (norm(change.before) === after) return; // already the same
      else if (data.defs && (field = checkCell(data.defs, data.headers, withLine(rows[row]!, data.headers, returned.columns, line), col, line[i + 1] ?? '', 'datei')) && !field.ok) change.reason = field.error;
      else {
        if (field?.ok) change.after = field.value;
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
  if (data.defs) for (const r of new Set(changes.filter((c) => c.state !== 'rejected').map((c) => rowOf.get(c.objectId)).filter((r): r is number => r !== undefined))) rows[r] = recomputeRow(data.defs, rows[r]!);
  // a parent taken without its dependent value (or the other way round) must not leave a combination that does not fit
  if (data.defs) for (const change of changes) {
    const row = rowOf.get(change.objectId), col = data.headers.indexOf(change.column);
    if (row === undefined || change.state === 'rejected' || rows[row]![col] !== change.after) continue;
    const former = new Set(dependencyProblems(data.defs, data.headers, data.rows[row]!).map((p) => p.col));
    const bad = dependencyProblems(data.defs, data.headers, rows[row]!).find((p) => !former.has(p.col) && (p.col === col || data.defs!.fields.find((f) => f.col === p.col)?.parent === col));
    if (bad) { rows[row]![col] = data.rows[row]![col]!; change.state = 'rejected'; change.reason = 'Passt nicht zusammen: ' + bad.error; applied--; }
  }
  for (const { change, row, col } of pending) {
    const next = rows[row]!.slice();
    next[col] = change.after;
    change.state = 'rejected';
    change.reason = 'Regel verletzt: ' + (newReasons(data, rows[row]!, next).join(' · ') || 'Wert nicht zulässig.');
  }
  const created = newObjects(data, returned, accept, rows, changes);
  const added = freeObjects(data, returned, accept, rows, changes);
  const all = [...created.created, ...added];
  return { changes, rows, applied: applied + all.length, created: all, ...(created.defs ? { defs: created.defs } : {}) };
}

/** Entry lines that stand in an empty row handed out for a new object and did not become one yet. */
function freshLines(returned: Returned): Map<string[], string> {
  const fresh = new Set(returned.fresh ?? []);
  const handed = new Set(returned.original.map((o) => o[0]!.trim()));
  return new Map(returned.entry.flatMap((line, i): [string[], string][] => {
    const key = returned.keys?.[i] ?? '';
    if (fresh.has(key)) return [[line, key]];
    // an open file: every further row is a new object, recognised again by its id
    return returned.open && !key && !handed.has(line[0]!.trim()) ? [[line, '']] : [];
  }));
}

/** A new row from the file, checked like every other entry: types, lists, mandatory fields and process rules. */
function buildRow(data: ProjectData, returned: Returned, line: string[]): { row: string[]; reasons: string[] } {
  const row = Array<string>(data.headers.length).fill('');
  row[data.id] = line[0]!.trim();
  returned.columns.forEach((name, i) => {
    const col = data.headers.indexOf(name), step = data.steps.find((t) => t.col === col);
    if (col >= 0 && col !== data.id) row[col] = step ? canonical(kindOf(step), line[i + 1] ?? '') : line[i + 1] ?? '';
  });
  const checked = data.defs ? checkRow(data.defs, data.headers, row, data.id, 'datei', new Set(returned.columns.map((n) => data.headers.indexOf(n)))) : { row, errors: [] as string[] };
  const reasons = [...checked.errors];
  if (violations(data, checked.row).length) reasons.push('Die Werte verletzen Prozessregeln (Vorgänger oder Voraussetzungen).');
  return { row: checked.row, reasons };
}

/** New objects entered in the empty rows: the delegate gives the object id. */
function freeObjects(data: ProjectData, returned: Returned, accept: string[] | null, rows: string[][], changes: Change[]): Created[] {
  const done: Created[] = [], inFile = new Set<string>();
  const handed = new Set(returned.original.map((o) => o[0]!.trim()));
  let n = 0;
  for (const [line, rowKey] of freshLines(returned)) {
    n++;
    const id = line[0]!.trim();
    if (handed.has(id) || (!id && !line.slice(1).some((v) => v.trim()))) continue; // already created, or an unused row
    const { row, reasons } = buildRow(data, returned, line);
    let doubt = '';
    const existing = rows.find((r) => r[data.id]!.trim() === id);
    if (!id) reasons.unshift('Die Objekt-ID fehlt.');
    else if (id.length > 200) reasons.unshift('Die Objekt-ID ist zu lang.');
    else if (inFile.has(id)) reasons.unshift('Dublette: Die ID steht mehrfach in der Datei.');
    else if (existing) reasons.unshift('Dublette: Ein Objekt mit dieser ID gibt es schon im Projekt.');
    if (rows.length >= 10_000) reasons.unshift('Ein Projekt fasst höchstens 10.000 Objekte.');
    const deleted = id ? deletedReason(data, id) : undefined;
    if (deleted) reasons.unshift(deleted);
    inFile.add(id);
    const label = data.label !== data.id ? row[data.label]!.trim() : '';
    const same = label ? rows.find((r) => r[data.label]!.trim().toLowerCase() === label.toLowerCase()) : undefined;
    if (same) doubt = `Mögliche Dublette: gleicher Name wie ${same[data.id]}. Bitte bewusst auswählen.`;
    const key = (id || 'Zeile ' + n) + '\u0000' + NEW_OBJECT + (changes.some((c) => c.objectId === id && c.column === NEW_OBJECT) ? '\u0000' + n : '');
    const state: Change['state'] = reasons.length ? 'rejected' : doubt ? 'conflict' : 'apply';
    changes.push({ key, objectId: id || '(ohne ID)', column: NEW_OBJECT, before: '', handedOut: '', after: row.filter((v, c) => c !== data.id && v).join(' · '), state, reason: reasons.join('; ') || doubt });
    if (state !== 'rejected' && (accept ? accept.includes(key) : state === 'apply')) { rows.push(row); done.push({ id, ...(rowKey ? { key: rowKey } : {}) }); }
  }
  return done;
}

/** The row as the file would have it, so that a dependent value is checked against its new parent. */
function withLine(row: string[], headers: string[], columns: string[], line: string[]): string[] {
  const out = row.slice();
  columns.forEach((name, i) => { const c = headers.indexOf(name); if (c >= 0) out[c] = line[i + 1] ?? ''; });
  return out;
}

/** True if the reservation named by the baseline still exists in the project's number range. */
function usable(data: ProjectData, res: { delegation: string; counter: string } | undefined): boolean {
  return !!res && !!data.defs?.counters.find((c) => c.id === res.counter)?.reservations.some((r) => r.delegation === res.delegation);
}

function alreadyTaken(data: ProjectData, res: { delegation: string; counter: string }, id: string): boolean {
  const counter = data.defs?.counters.find((c) => c.id === res.counter);
  const seq = counter ? parseId(counter.schema, id)?.seq : undefined;
  return seq !== undefined && !!counter!.reservations.find((r) => r.delegation === res.delegation)?.used.includes(seq);
}

/** New objects that came back with a reserved number: the id must lie in the block reserved for this delegation and must not exist yet. */
function newObjects(data: ProjectData, returned: Returned, accept: string[] | null, rows: string[][], changes: Change[]): { created: Created[]; defs?: Definitions } {
  const res = returned.reservation, defs = data.defs;
  const counter = defs?.counters.find((c) => c.id === res?.counter);
  const existing = new Set(rows.map((r) => r[data.id]!.trim()));
  const free = freshLines(returned);
  const wanted = returned.entry.filter((l) => !free.has(l) && l[0]!.trim() && !existing.has(l[0]!.trim()) && !returned.original.some((o) => o[0]!.trim() === l[0]!.trim()));
  const filled = wanted.filter((l) => l.slice(1).some((v) => v.trim() !== '')); // an unused reserved number is not an object
  if (!res || !defs || !counter || !usable(data, res)) {
    // No (valid) reservation: every new object is rejected visibly, nothing is created and nothing vanishes silently.
    const seenIds = new Set<string>();
    for (const line of filled) {
      const id = line[0]!.trim();
      if (seenIds.has(id) || changes.some((c) => c.objectId === id)) continue;
      seenIds.add(id);
      changes.push({ key: id + ' ' + NEW_OBJECT, objectId: id, column: NEW_OBJECT, before: '', handedOut: '', after: line.slice(1).filter(Boolean).join(' · '), state: 'rejected', reason: 'Für diese Delegation gibt es keine gültige Nummernreservierung.' });
    }
    return { created: [] };
  }
  const problems = checkReturned(counter, res.delegation, filled.map((l) => l[0]!.trim()), existing);
  const general = problems.filter((p) => !filled.some((l) => p.startsWith(l[0]!.trim() + ':')));
  const taken: string[] = [];
  for (const line of filled) {
    const id = line[0]!.trim(), key = id + ' ' + NEW_OBJECT;
    const row = Array<string>(data.headers.length).fill('');
    row[data.id] = id;
    const reasons = [...general, ...problems.filter((p) => p.startsWith(id + ':')).map((p) => p.slice(id.length + 2))];
    returned.columns.forEach((name, i) => {
      const col = data.headers.indexOf(name);
      if (col >= 0 && col !== data.id) row[col] = line[i + 1] ?? '';
    });
    const checked = checkRow(defs, data.headers, row, data.id, 'datei', new Set(returned.columns.map((n) => data.headers.indexOf(n)))), done = checked.row;
    reasons.push(...checked.errors);
    if (violations(data, done).length) reasons.push('Die Werte verletzen Prozessregeln (Vorgänger oder Voraussetzungen).');
    const deleted = deletedReason(data, id);
    if (deleted) reasons.unshift(deleted);
    const change: Change = { key, objectId: id, column: NEW_OBJECT, before: '', handedOut: '', after: done.filter((v, c) => c !== data.id && v).join(' · '), state: reasons.length ? 'rejected' : 'apply', reason: reasons.join('; ') };
    changes.push(change);
    if (!reasons.length && (accept ? accept.includes(key) : true)) { rows.push(done); taken.push(id); }
  }
  const keyOf = (id: string) => returned.keys?.[returned.entry.findIndex((l) => l[0]!.trim() === id)];
  const created = taken.map((id): Created => ({ id, ...(keyOf(id) ? { key: keyOf(id)! } : {}) }));
  return taken.length ? { created, defs: { ...defs, counters: defs.counters.map((c) => (c.id === counter.id ? { ...c, ...acceptIds(c, res.delegation, taken) } : c)) } } : { created: [] };
}
