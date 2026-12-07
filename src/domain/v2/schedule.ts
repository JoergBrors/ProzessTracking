// V2 phase F: scheduling with dependencies between objects (critical path method) on a working-day calendar. Pure domain code.
// Times are working-day indices: day 0 is the first working day on or after the project start; an object occupies [start, start + duration).
// Link types (lag in working days): EA end→start, AA start→start, EE end→end, AE start→end.
import type { Link } from './relations.js';

export interface Calendar { workdays: number[]; holidays: string[] }
export interface Task { id: string; days: number; /** Earliest start (date), or the fixed date of a milestone (days = 0). */ notBefore?: string }
export interface Planned {
  id: string; start: string; end: string; startIndex: number; endIndex: number; float: number; critical: boolean; late: boolean; notes: string[];
}
export interface Plan { rows: Planned[]; projectEnd: string; problems: string[]; critical: string[] }

export const HORIZON = 6000; // working days (more than 20 years)
const DAY = 86400000;
const isoOf = (t: number) => new Date(t).toISOString().slice(0, 10);
export const validDate = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s + 'T00:00:00Z')) && isoOf(Date.parse(s + 'T00:00:00Z')) === s;

/** The working dates from `start` on, `HORIZON` of them. Weekday numbers: 1 = Monday … 7 = Sunday. */
export function workingDates(start: string, cal: Calendar): string[] {
  const off = new Set(cal.holidays), out: string[] = [];
  for (let t = Date.parse(start + 'T00:00:00Z'); out.length < HORIZON && t < Date.parse(start + 'T00:00:00Z') + 40000 * DAY; t += DAY) {
    const d = new Date(t), wd = d.getUTCDay() === 0 ? 7 : d.getUTCDay(), iso = isoOf(t);
    if (cal.workdays.includes(wd) && !off.has(iso)) out.push(iso);
  }
  return out;
}

/** Index of the first working day on or after `date` (0 if it lies before the start); -1 beyond the horizon. */
export function indexOnOrAfter(dates: string[], date: string): number {
  let lo = 0, hi = dates.length;
  while (lo < hi) { const mid = (lo + hi) >> 1; if (dates[mid]! < date) lo = mid + 1; else hi = mid; }
  return lo >= dates.length ? -1 : lo;
}

/** Forward and backward pass. Returns an error text in `problems` for cycles or a horizon overflow; never throws for bad input. */
export function schedule(tasks: Task[], links: Link[], start: string, cal: Calendar): Plan {
  const problems: string[] = [];
  const dates = workingDates(start, cal);
  const byId = new Map(tasks.map((t) => [t.id, t]));
  const ls = links.filter((l) => byId.has(l.from) && byId.has(l.to));
  const incoming = new Map<string, Link[]>(), outgoing = new Map<string, Link[]>();
  for (const l of ls) { incoming.set(l.to, [...(incoming.get(l.to) ?? []), l]); outgoing.set(l.from, [...(outgoing.get(l.from) ?? []), l]); }

  // topological order (Kahn); a cycle leaves tasks out
  const degree = new Map(tasks.map((t) => [t.id, incoming.get(t.id)?.length ?? 0]));
  const order: string[] = [];
  const queue = tasks.filter((t) => degree.get(t.id) === 0).map((t) => t.id);
  while (queue.length) {
    const id = queue.shift()!;
    order.push(id);
    for (const l of outgoing.get(id) ?? []) { degree.set(l.to, degree.get(l.to)! - 1); if (degree.get(l.to) === 0) queue.push(l.to); }
  }
  if (order.length !== tasks.length) return { rows: [], projectEnd: '', problems: ['Die Abhängigkeiten enthalten einen Zyklus; es kann kein Termin berechnet werden.'], critical: [] };

  const notes = new Map<string, string[]>(tasks.map((t) => [t.id, []]));
  const earliest = new Map<string, number>(), deadline = new Map<string, number>();
  for (const t of tasks) {
    if (!t.notBefore) continue;
    const i = indexOnOrAfter(dates, t.notBefore);
    if (i < 0) { problems.push(`${t.id}: Termin ${t.notBefore} liegt außerhalb des Planungszeitraums.`); continue; }
    earliest.set(t.id, i);
    if (t.days === 0) deadline.set(t.id, i); // a milestone with a fixed date must not be later than that date
  }

  const es = new Map<string, number>();
  for (const id of order) {
    const t = byId.get(id)!;
    let s = earliest.get(id) ?? 0;
    for (const l of incoming.get(id) ?? []) {
      const p = byId.get(l.from)!, ps = es.get(l.from)!, pe = ps + p.days;
      const need = l.type === 'EA' ? pe + l.lag : l.type === 'AA' ? ps + l.lag : l.type === 'EE' ? pe + l.lag - t.days : ps + l.lag - t.days;
      if (need > s) s = need;
    }
    es.set(id, Math.max(0, s));
  }
  const end = Math.max(0, ...tasks.map((t) => es.get(t.id)! + t.days));
  if (end >= dates.length) return { rows: [], projectEnd: '', problems: ['Der Plan reicht über den Planungszeitraum hinaus.'], critical: [] };

  const lf = new Map<string, number>();
  for (const id of [...order].reverse()) {
    const t = byId.get(id)!;
    let f = Math.min(end, deadline.get(id) ?? Infinity);
    for (const l of outgoing.get(id) ?? []) {
      const j = byId.get(l.to)!, jf = lf.get(l.to)!, js = jf - j.days;
      const limit = l.type === 'EA' ? js - l.lag : l.type === 'AA' ? js - l.lag + t.days : l.type === 'EE' ? jf - l.lag : jf - l.lag + t.days;
      if (limit < f) f = limit;
    }
    lf.set(id, f);
  }

  const rows: Planned[] = order.map((id) => {
    const t = byId.get(id)!, s = es.get(id)!, e = s + t.days, float = lf.get(id)! - e;
    const dl = deadline.get(id);
    const late = dl !== undefined && s > dl;
    if (late) notes.get(id)!.push(`Fester Termin ${t.notBefore} wird um ${s - dl!} Arbeitstag(e) verfehlt.`);
    else if (float < 0) notes.get(id)!.push(`Negativer Puffer (${float} Arbeitstage): ein späterer Termin ist nicht zu halten.`);
    return { id, startIndex: s, endIndex: e, start: dates[s]!, end: dates[Math.max(s, t.days === 0 ? s : e - 1)]!, float, critical: float <= 0, late, notes: notes.get(id)! };
  });
  return { rows, projectEnd: dates[Math.max(0, end - 1)]!, problems, critical: rows.filter((r) => r.critical).map((r) => r.id) };
}
