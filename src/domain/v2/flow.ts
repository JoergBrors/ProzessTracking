// Kanban flow figures, calculated only from recorded status changes. Nothing is derived from the current state alone.
import type { ProjectData } from '../model.js';
import { isoWeek } from './capacity.js';
import { HISTORY_LIMIT, type HistoryEntry } from './history.js';

export interface FlowRow {
  object: string;
  /** first recorded status change, first change into a working column, last change into a done column (empty: not recorded) */
  first: string; started: string; finished: string;
  leadDays: number | null; cycleDays: number | null; blockedDays: number; /** how often it left a done column again */ reopened: number; /** days since work started, for open objects */ ageDays: number | null;
}
export interface Flow { rows: FlowRow[]; throughput: [string, number][]; averageLead: number | null; averageCycle: number | null; truncated: boolean }
export type FlowEvent = Pick<HistoryEntry, 'object' | 'field' | 'before' | 'after' | 'at'>;

const days = (a: string, b: string) => Math.round(((Date.parse(b) - Date.parse(a)) / 86400000) * 10) / 10;
const average = (v: (number | null)[]) => { const n = v.filter((x): x is number => x !== null); return n.length ? Math.round((n.reduce((a, b) => a + b, 0) / n.length) * 10) / 10 : null; };

/** Null without a board. The meaning of a column is configured (`kind`), never read from its name. A reopened object counts again when it is finished again. */
export function flowOf(data: ProjectData, history: FlowEvent[], now: string): Flow | null {
  const board = data.rel?.agile?.board;
  if (!board?.columns.length) return null;
  const field = data.headers[board.statusCol];
  const waiting = new Set(board.columns.filter((c, i) => c.kind === 'wartend' || (!c.kind && i === 0 && !c.done)).map((c) => c.name));
  const done = new Set(board.columns.filter((c) => c.done).map((c) => c.name));
  const blocked = new Set(board.columns.filter((c) => c.kind === 'blockiert').map((c) => c.name));
  const events = new Map<string, FlowEvent[]>();
  for (const e of history) if (e.field === field && e.object) (events.get(e.object) ?? events.set(e.object, []).get(e.object)!).push(e);
  const rows: FlowRow[] = [], weeks = new Map<string, number>();
  for (const [object, list] of events) {
    list.sort((a, b) => a.at.localeCompare(b.at));
    let started = '', finished = '', blockedSince = '', blockedDays = 0, reopened = 0;
    for (const e of list) {
      if (blockedSince && !blocked.has(e.after)) { blockedDays += days(blockedSince, e.at); blockedSince = ''; }
      if (!blockedSince && blocked.has(e.after)) blockedSince = e.at;
      if (done.has(e.before) && !done.has(e.after)) reopened++;
      if (!started && !waiting.has(e.after) && board.columns.some((c) => c.name === e.after)) started = e.at;
      if (done.has(e.after)) { if (!done.has(e.before)) finished = e.at; } else finished = '';
    }
    if (blockedSince) blockedDays += days(blockedSince, now);
    const first = list[0]!.at;
    if (finished) { const w = isoWeek(finished.slice(0, 10)); weeks.set(w, (weeks.get(w) ?? 0) + 1); }
    rows.push({ object, first, started, finished, leadDays: finished ? days(first, finished) : null, cycleDays: finished && started ? days(started, finished) : null,
      blockedDays: Math.round(blockedDays * 10) / 10, reopened, ageDays: !finished && started ? days(started, now) : null });
  }
  return { rows, throughput: [...weeks].sort(), averageLead: average(rows.map((r) => r.leadDays)), averageCycle: average(rows.map((r) => r.cycleDays)), truncated: history.length >= HISTORY_LIMIT };
}
