// Delegation management (Phase L): object selection, derived status, overdue, progress. Pure rules, no I/O.
import type { Interim, Issued, ProjectData } from '../model.js';

/** Adds one read-back to the log; the number and length of lines are limited. */
export function logInterim(list: Interim[] | undefined, at: string, applied: string[], open: string[]): Interim[] {
  const cut = (lines: string[]) => {
    const short = lines.map((l) => l.slice(0, 200));
    return short.length > 50 ? [...short.slice(0, 49), `… und ${short.length - 49} weitere`] : short;
  };
  return [...(list ?? []), { at, applied: cut(applied), open: cut(open) }].slice(-100);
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

export const isOverdue = (i: Issued, today: string): boolean => !!i.due && i.due < today && derive(i) !== 'Abgeschlossen' && derive(i) !== 'Vollständig zurück' && derive(i) !== 'Widerrufen' && i.state !== 'failed';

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

export interface DelegationRow { id: string; at: string; recipient: string; description: string; due: string; status: DerivedStatus; overdue: boolean; total: number; returned: number; profile: string; interims: Interim[] }

export function overview(data: ProjectData, today: string): DelegationRow[] {
  return (data.issued ?? []).map((i) => ({ id: i.id, at: i.at, recipient: i.recipient ?? '', description: i.description ?? '', due: i.due ?? '', status: derive(i), overdue: isOverdue(i, today), ...progress(i), profile: i.profile ?? '', interims: i.interims ?? [] }))
    .sort((a, b) => b.at.localeCompare(a.at));
}
