// Filters of the object list: by the value of any field, or by the state of a process step.
import { stepState } from './graph.js';
import type { ProjectData } from './model.js';
import { dateKey, kindOf, numberValue, stepStatus } from './values.js';

export type StepOp = 'done' | 'active' | 'blocked' | 'open';
export type FilterOp = 'contains' | 'equals' | 'empty' | 'filled' | StepOp;
export interface RowFilter { col: number; op: FilterOp; value: string }

export const OP_LABELS: Record<FilterOp, string> = {
  contains: 'enthält', equals: 'ist gleich', empty: 'ist leer', filled: 'ist ausgefüllt',
  done: 'Schritt erledigt', active: 'Schritt in Arbeit', blocked: 'Schritt gesperrt', open: 'Schritt offen',
};
const STEP_OPS: FilterOp[] = ['done', 'active', 'blocked', 'open'];

/** The conditions that make sense for this field: the step conditions only for process steps. */
export function opsFor(data: ProjectData, col: number): FilterOp[] {
  const base: FilterOp[] = ['contains', 'equals', 'empty', 'filled'];
  return data.steps.some((t) => t.col === col) ? [...base, ...STEP_OPS] : base;
}

/** The text a field shows in the list. */
export function shownValue(data: ProjectData, row: string[], col: number): string {
  const value = row[col] ?? '';
  const step = data.steps.find((t) => t.col === col);
  return step && kindOf(step) === 'date' ? dateKey(value) ?? value : value;
}

/** A condition that still waits for its value (contains / equals with nothing typed) does not filter yet. */
export function matches(data: ProjectData, row: string[], f: RowFilter): boolean {
  if (f.col < 0 || f.col >= data.headers.length) return true;
  const text = shownValue(data, row, f.col).trim().toLocaleLowerCase('de-DE'), wanted = f.value.trim().toLocaleLowerCase('de-DE');
  switch (f.op) {
    case 'contains': return !wanted || text.includes(wanted);
    case 'equals': return !wanted || text === wanted;
    case 'empty': return text === '';
    case 'filled': return text !== '';
    default: return data.steps.some((t) => t.col === f.col) && stepState(data, row, f.col) === f.op;
  }
}

export const matchesAll = (data: ProjectData, row: string[], filters: RowFilter[]) => filters.every((f) => matches(data, row, f));

const natural = new Intl.Collator('de', { numeric: true, sensitivity: 'base' });
const OBJECT_RANK: Record<string, number> = { Blockiert: 0, Offen: 1, 'In Bearbeitung': 2, Abgeschlossen: 3 };
const STEP_RANK: Record<string, number> = { Offen: 0, 'In Bearbeitung': 1, Erledigt: 2, 'Nicht erforderlich': 3, Ja: 2, Nein: 0 };

/**
 * Sorts the rows of the object list by one column: 'id', 'name', 'progress', 'status' or 'c<column>'.
 * Numbers sort as numbers, dates by day, text naturally ("A-2" before "A-10"); empty cells come last in both directions.
 */
export function sortRows<T extends { r: string[]; i: number; m: { progress: number; status: string } }>(data: ProjectData, rows: T[], key: string, dir: 1 | -1): T[] {
  const value = (x: T): string | number | null => {
    const text = (v: string | undefined) => (v && v.trim() ? v.trim() : null);
    if (key === 'id') return text(x.r[data.id]);
    if (key === 'name') return text(x.r[data.label]);
    if (key === 'progress') return x.m.progress;
    if (key === 'status') return OBJECT_RANK[x.m.status] ?? 9;
    const col = Number(key.slice(1)), raw = text(x.r[col]), step = data.steps.find((t) => t.col === col);
    if (raw === null || !step) return raw;
    const kind = kindOf(step);
    if (kind === 'number') { const n = numberValue(raw); return Number.isFinite(n) ? n : null; }
    if (kind === 'date') return dateKey(raw);
    return kind === 'status' || kind === 'yesno' || kind === 'approval' ? STEP_RANK[stepStatus(step, raw)] ?? STEP_RANK[raw] ?? 9 : raw;
  };
  return rows.map((x) => ({ x, v: value(x) })).sort((a, b) => {
    if (a.v === null || b.v === null) return a.v === b.v ? a.x.i - b.x.i : a.v === null ? 1 : -1;
    const c = typeof a.v === 'number' && typeof b.v === 'number' ? a.v - b.v : natural.compare(String(a.v), String(b.v));
    return c ? c * dir : a.x.i - b.x.i;
  }).map((e) => e.x);
}
