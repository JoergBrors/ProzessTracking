// Delegation management (Phase L): object selection, derived status, overdue, progress. Pure rules, no I/O.
import type { Issued, ProjectData, ReturnLine, ReturnRound } from '../model.js';
import { metrics } from '../rules.js';

/** All read-backs; entries of the earlier test build come first, with their text as reason. */
export function history(i: Issued): ReturnRound[] {
  if (i.returns) return i.returns;
  return (i.interims ?? []).map((z, n) => ({ no: n + 1, at: z.at, hash: '', lines: [
    ...z.applied.map((t): ReturnLine => ({ object: '', field: '', before: '', after: '', result: 'übernommen', reason: t })),
    ...z.open.map((t): ReturnLine => ({ object: '', field: '', before: '', after: '', result: 'nicht übernommen', reason: t }))] }));
}

/**
 * Why a returned file looks older than what was read in last: its content equals an earlier read-back, or the file was saved before one
 * that is already in. A copy that is older but was never read in and carries a newer time stamp cannot be recognised.
 */
export function olderReturn(i: Issued, hash: string, modified?: string): string | undefined {
  const rounds = history(i), last = rounds[rounds.length - 1];
  if (!last || last.hash === hash) return undefined;
  const same = rounds.find((z) => z.hash === hash);
  if (same) return `Älterer Rückläufer: gleicher Inhalt wie Rückgabe ${same.no}, danach wurde Rückgabe ${last.no} eingelesen.`;
  const newer = modified ? rounds.find((z) => z.modified && z.modified > modified) : undefined;
  return newer ? `Älterer Rückläufer: Die Datei wurde vor der Datei der Rückgabe ${newer.no} gespeichert.` : undefined;
}

/**
 * Why a single value of a return must be chosen on purpose, or undefined for a clearly new one.
 * Time stamps and known former values are no proof of a version, so every doubtful case counts.
 */
export function doubtfulValue(i: Issued, change: { object: string; field: string; after: string }, modified?: string): string | undefined {
  const rounds = history(i);
  const same = (l: { object: string; field: string }) => l.object === change.object && l.field === change.field;
  if (rounds.some((z) => z.lines.some((l) => same(l) && l.result === 'übernommen' && l.before === change.after))) return 'Reihenfolge unklar: Der Wert stand schon vor einer früher eingelesenen Rückgabe. Bitte bewusst auswählen.';
  const refused = rounds.find((z) => z.lines.some((l) => same(l) && l.result !== 'übernommen' && l.after === change.after));
  if (refused) return `Dieser Wert wurde bei Rückgabe ${refused.no} nicht übernommen. Bitte bewusst auswählen.`;
  const taken = rounds.filter((z) => z.lines.some((l) => same(l) && l.result === 'übernommen'));
  if (taken.length && !(modified && taken.every((z) => z.modified && z.modified < modified))) return 'Reihenfolge unklar: Das Feld wurde schon zurückgemeldet, und die Datei ist nicht nachweislich neuer. Bitte bewusst auswählen.';
  return undefined;
}

export type DerivedStatus = 'Vorbereitet' | 'Fehlgeschlagen' | 'Offen' | 'Teilweise zurück' | 'Vollständig zurück' | 'Abgeschlossen' | 'Widerrufen';

export interface Selection { block?: string; sprint?: string; field?: { col: number; value: string }; ids?: string[] }

/** Row indices chosen by theme block, sprint, field value or explicit ids. Criteria combine with AND. */
export function selectObjects(data: ProjectData, sel: Selection): number[] {
  const rel = data.rel;
  const ids = sel.ids ? new Set(sel.ids) : undefined;
  const sprintSet = sel.sprint ? new Set(Object.entries(rel?.agile?.sprintOf ?? {}).filter(([, s]) => s === sel.sprint).map(([o]) => o)) : undefined;
  const blockSet = sel.block ? new Set(Object.entries(rel?.blockOf ?? {}).filter(([, b]) => b === sel.block).map(([o]) => o)) : undefined;
  const out: number[] = [];
  data.rows.forEach((row, i) => {
    const id = String(row[data.id] ?? '').trim();
    if (!id) return;
    if (ids && !ids.has(id)) return;
    if (blockSet && !blockSet.has(id)) return;
    if (sprintSet && !sprintSet.has(id)) return;
    if (sel.field && String(row[sel.field.col] ?? '') !== sel.field.value) return;
    out.push(i);
  });
  return out;
}

/** Open delegations that may already change one of these fields of one of these objects. */
export function overlapping(data: ProjectData, objects: string[], fields: string[]): { id: string; recipient: string; objects: string[]; fields: string[] }[] {
  return (data.issued ?? []).filter((i) => i.status !== 'closed' && i.status !== 'revoked' && i.state !== 'failed')
    .map((i) => ({ id: i.id, recipient: i.recipient ?? '', objects: objects.filter((o) => i.objects.includes(o)), fields: fields.filter((f) => i.columns.includes(f)) }))
    .filter((x) => x.objects.length && x.fields.length);
}

/** Overdue until the delegation is closed or revoked, or everything has come back and is complete. `complete` = finished objects. */
export const isOverdue = (i: Issued, today: string, complete: number): boolean => !!i.due && i.due < today && i.status !== 'closed' && i.status !== 'revoked' && i.state !== 'failed'
  && !(derive(i) === 'Vollständig zurück' && complete >= i.objects.length);

export function derive(i: Issued): DerivedStatus {
  if (i.status === 'revoked') return 'Widerrufen';
  if (i.state === 'failed') return 'Fehlgeschlagen';
  if (i.state === 'prepared') return 'Vorbereitet';
  if (i.status === 'closed') return 'Abgeschlossen';
  const back = progress(i);
  if (back.total && back.returned >= back.total) return 'Vollständig zurück';
  return back.returned ? 'Teilweise zurück' : 'Offen';
}

export function progress(i: Issued): { total: number; returned: number } {
  const set = new Set(i.objects);
  return { total: i.objects.length, returned: (i.returned ?? []).filter((o) => set.has(o)).length };
}

/** A revoked delegation takes no returns. ("prepared" still does – the file may exist; "failed" is refused by the baseline check.) */
export function acceptsReturn(i: Issued): string | undefined {
  if (i.status === 'revoked') return 'Die Delegation wurde widerrufen; Rückgaben werden nicht mehr übernommen.';
  return undefined;
}

export interface DelegationRow { id: string; at: string; recipient: string; description: string; due: string; status: DerivedStatus; overdue: boolean; total: number; returned: number; profile: string; complete: number; returns: ReturnRound[] }

/** Objects of the delegation whose process is complete in the project, whatever has been returned. */
function completed(data: ProjectData, objects: string[]): number {
  const wanted = new Set(objects);
  return data.rows.filter((r) => wanted.has(String(r[data.id] ?? '').trim()) && metrics(data, r).status === 'Abgeschlossen').length;
}

export function overview(data: ProjectData, today: string): DelegationRow[] {
  return (data.issued ?? []).map((i) => ({ id: i.id, at: i.at, recipient: i.recipient ?? '', description: i.description ?? '', due: i.due ?? '', status: derive(i), overdue: isOverdue(i, today, completed(data, i.objects)), ...progress(i), profile: i.profile ?? '', complete: completed(data, i.objects), returns: history(i) }))
    .sort((a, b) => b.at.localeCompare(a.at));
}
