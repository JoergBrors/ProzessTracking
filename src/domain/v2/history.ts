// Change history of a project: who/what/when on the level of single values. Stored next to the project (meta "hist:<uuid>"), part of the master workbook.
// Local single-user data: there is no user name. Values are the same ones the project holds, so the history is as confidential as the project.
export interface HistoryEntry { revision: number; at: string; event: string; object: string; field: string; before: string; after: string; /** set by the app: before and after are stored completely (older entries were cut at 500 characters) */ full?: boolean;
  id?: string; /** identities of the project the entry was written in */ objectId?: string; fieldId?: string;
  /** a value entered here, which may be taken back */ local?: boolean; rollbackOf?: string; /** values were rewritten without one entry per value */ barrier?: boolean }
export const HISTORY_LIMIT = 2000;
export const HISTORY_LIMITS = [2000, 5000, 10000, 20000];
const HISTORY_MAX = 20000;
export const HISTORY_HEADER = ['Revision', 'Ereignis', 'Objekt', 'Zeitpunkt', 'Feld', 'Vorher', 'Nachher'];
const clip = (s: string, n: number) => (s.length > n ? s.slice(0, n - 1) + '…' : s);

export const entry = (revision: number, event: string, object: string, field = '', before = '', after = '', at = new Date().toISOString()): HistoryEntry =>
  ({ revision, at, event: clip(event, 80), object: clip(object, 200), field: clip(field, 200), before, after, full: true });

/** Appends, newest last; beyond the limit the oldest entries are dropped. Only writing limits: reading never drops entries. */
export const append = (list: HistoryEntry[], add: HistoryEntry[], limit = HISTORY_LIMIT): HistoryEntry[] => [...list, ...add].slice(-limit);

/** For entries from elsewhere: kept for reading, never a basis for taking a value back. */
export const untrusted = (list: HistoryEntry[]): HistoryEntry[] => list.map(({ local: _l, objectId: _o, fieldId: _f, ...e }) => e);

/** Reads stored or imported history strictly: anything malformed is dropped, never repaired. */
export function parseHistory(input: unknown): HistoryEntry[] {
  if (!Array.isArray(input)) return [];
  return input.filter((e): e is HistoryEntry => !!e && typeof e === 'object' && Number.isInteger(e.revision) && ['at', 'event', 'object', 'field', 'before', 'after'].every((k) => typeof e[k] === 'string'));
}

export const historyRows = (list: HistoryEntry[]): string[][] => list.map((e) => [String(e.revision), e.event, e.object, e.at, e.field, e.before, e.after]);

/** Rows of the sheet `Historie` (without header); older files have only the first three columns. */
export function historyFromRows(rows: string[][]): HistoryEntry[] {
  return parseHistory(rows.filter((r) => r.some((c) => String(c ?? '').trim())).map((r) => ({
    revision: Number(r[0]), event: String(r[1] ?? ''), object: String(r[2] ?? ''), at: String(r[3] ?? ''), field: String(r[4] ?? ''), before: String(r[5] ?? ''), after: String(r[6] ?? ''),
  }))).slice(-HISTORY_MAX);
}
