// Rules for looking at the history and for taking a single entered value back.
import type { HistoryEntry } from './history.js';

export interface HistoryFilter { page?: number; size?: number; from?: string; to?: string; object?: string; field?: string; event?: string; revision?: string; query?: string }
export const PAGE_SIZES = [25, 50, 100];

/** Newest first, filtered and cut to one page. Dates are local calendar days (JJJJ-MM-TT). */
export function pageHistory(list: HistoryEntry[], filter: HistoryFilter, dayOf: (iso: string) => string) {
  const word = (v: unknown) => String(v ?? '').slice(0, 200).trim().toLocaleLowerCase('de-DE');
  const has = (text: string, part: string) => !part || text.toLocaleLowerCase('de-DE').includes(part);
  const object = word(filter.object), field = word(filter.field), query = word(filter.query), revision = word(filter.revision), event = String(filter.event ?? '');
  const found = list.filter((e) => (!filter.from || dayOf(e.at) >= filter.from) && (!filter.to || dayOf(e.at) <= filter.to)
    && has(e.object, object) && has(e.field, field) && (!event || e.event === event) && (!revision || String(e.revision) === revision)
    && has([e.object, e.field, e.event, e.before, e.after].join('\n'), query)).reverse();
  const size = PAGE_SIZES.includes(filter.size as number) ? filter.size as number : 50;
  const pages = Math.max(1, Math.ceil(found.length / size));
  const page = Math.min(pages, Math.max(1, Math.floor(Number(filter.page) || 1)));
  return { entries: found.slice((page - 1) * size, page * size), found: found.length, total: list.length, page, pages, size, events: [...new Set(list.map((e) => e.event))].sort() };
}

/**
 * Why an entry cannot be taken back as far as the history alone tells, or null. Only values entered in this app, with the
 * identity of object and field, and without any later write to the same cell qualify. Equal values alone never do.
 */
export function rollbackBlock(list: HistoryEntry[], at: number): string | null {
  const e = list[at];
  if (!e) return 'Eintrag nicht gefunden.';
  if (!e.full) return 'Eintrag einer früheren Version oder aus einer Excel-Datei: Die Werte sind möglicherweise unvollständig.';
  if (!e.local || !e.id) return 'Nur dokumentiert: Zurücksetzen lassen sich nur Werte, die in dieser App eingegeben wurden.';
  if (!e.objectId || !e.fieldId) return 'Objekt oder Feld sind nicht eindeutig zuzuordnen.';
  for (const later of list.slice(at + 1)) {
    if (later.barrier) return `Seitdem wurden Werte gesammelt umgestellt („${later.event}“).`;
    if (!later.full) return 'Seitdem gibt es Einträge, die sich keinem Feld sicher zuordnen lassen.';
    const same = later.objectId && later.fieldId ? later.objectId === e.objectId && later.fieldId === e.fieldId : later.object === e.object && later.field === e.field;
    if (same) return `Dieses Feld wurde danach erneut geändert (Revision ${later.revision}).`;
  }
  return null;
}
