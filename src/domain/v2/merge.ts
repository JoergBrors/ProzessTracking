// Merge of an externally edited master workbook into the existing project (three-way: state at the last export, current project, edited file).
// Only values of existing objects and new objects are merged. Structure and configuration changes are reported, never applied silently.
import { merge, NEW_OBJECT, type Change, type Returned } from '../delegation.js';
import type { ProjectData } from '../model.js';
import { deletedReason } from '../trash.js';
import { violations } from '../rules.js';
import { checkRow, type Definitions } from './definitions.js';
import { parseId } from './numbering.js';

/** The values of all objects when the master file was last written. */
export interface MergeBase { revision: number; headers: string[]; rows: string[][] }

export interface MergePlan { changes: Change[]; rows: string[][]; applied: number; defs?: Definitions; notes: string[] }

/** `file`: rows of the sheet Arbeitspakete without the header, in the project's column order. */
export function planMerge(data: ProjectData, base: MergeBase, file: string[][], accept: string[] | null): MergePlan {
  const idOf = (r: string[]) => (r[data.id] ?? '').trim();
  const notes: string[] = [];
  const baseById = new Map(base.rows.map((r) => [idOf(r), r]));
  const known = new Set(data.rows.map(idOf));
  const columns = data.headers.map((_, c) => c).filter((c) => c !== data.id);
  const cells = (r: string[]) => columns.map((c) => r[c] ?? '');
  const seenIds = new Set<string>();
  // existing objects: three-way per cell, with the same rules as a returned delegation (process rules, conflicts, typed checks)
  const returned: Returned = {
    project: '', delegation: '', columns: columns.map((c) => data.headers[c]!),
    original: [...baseById].filter(([id]) => known.has(id)).map(([id, r]) => [id, ...cells(r)]),
    entry: file.filter((r) => baseById.has(idOf(r)) && known.has(idOf(r)) && !seenIds.has(idOf(r)) && seenIds.add(idOf(r))).map((r) => [idOf(r), ...cells(r)]),
  };
  const result = merge(data, returned, accept);
  const changes = result.changes;
  const inFile = new Set(file.map(idOf));
  for (const id of baseById.keys()) if (known.has(id) && !inFile.has(id)) notes.push(`${id}: fehlt in der Datei und bleibt im Projekt erhalten (es wird nie still gelöscht)`);
  for (const id of inFile) if (!known.has(id) && baseById.has(id) && deletedReason(data, id)) notes.push(`${id}: wurde im Projekt gelöscht und wird nicht neu angelegt`);
  // new objects: in the file, neither in the project nor in the base
  const rows = result.rows;
  let defs = result.defs ?? data.defs;
  const dups = new Set<string>();
  for (const r of file) {
    const id = idOf(r);
    if (!id || known.has(id) || baseById.has(id)) continue;
    if (dups.has(id)) { changes.push({ key: id + ' ' + NEW_OBJECT, objectId: id, column: NEW_OBJECT, before: '', handedOut: '', after: '', state: 'rejected', reason: 'Die ID steht mehrfach in der Datei.' }); continue; }
    dups.add(id);
    const reasons: string[] = [];
    const row = Array<string>(data.headers.length).fill('');
    row[data.id] = id;
    if (defs) {
      columns.forEach((c) => { row[c] = r[c] ?? ''; });
      const checked = checkRow(defs, data.headers, row, data.id, 'datei');
      checked.row.forEach((v, c) => { row[c] = v; });
      reasons.push(...checked.errors);
      const counter = defs.counters.find((k) => k.id === defs!.fields.find((f) => f.col === data.id)?.counter);
      const parsed = counter ? parseId(counter.schema, id) : null;
      const block = counter && parsed ? counter.reservations.find((x) => parsed.seq >= x.from && parsed.seq <= x.to) : undefined;
      if (block) reasons.push(`Die Nummer liegt in der Reservierung für ${block.delegation}; neue Objekte dafür kommen über die Delegation.`);
      else if (counter && !parsed) reasons.push('Die ID passt nicht zum Nummernkreis.');
    } else columns.forEach((c) => { row[c] = r[c] ?? ''; });
    const deleted = deletedReason(data, id);
    if (deleted) reasons.unshift(deleted);
    if (violations(data, row).length) reasons.push('Die Werte verletzen Prozessregeln (Vorgänger oder Voraussetzungen).');
    const key = id + ' ' + NEW_OBJECT;
    const ok = !reasons.length;
    changes.push({ key, objectId: id, column: NEW_OBJECT, before: '', handedOut: '', after: columns.map((c) => row[c]).filter(Boolean).join(' · '), state: ok ? 'apply' : 'rejected', reason: reasons.join('; ') });
    if (ok && (accept ? accept.includes(key) : true)) {
      rows.push(row);
      result.applied++;
      // the main counter must never issue this number again
      if (defs) {
        const counter = defs.counters.find((k) => k.id === defs!.fields.find((f) => f.col === data.id)?.counter);
        const parsed = counter ? parseId(counter.schema, id) : null;
        if (counter && parsed && parsed.seq > counter.last) defs = { ...defs, counters: defs.counters.map((k) => (k.id === counter.id ? { ...k, last: parsed.seq, ...(parsed.year !== undefined ? { year: parsed.year } : {}) } : k)) };
      }
    }
  }
  return { changes, rows, applied: result.applied, ...(defs && defs !== data.defs ? { defs } : result.defs ? { defs: result.defs } : {}), notes };
}
