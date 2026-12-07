// Utilisation over time: the remaining effort of every assignment is spread evenly over the forecast working days of its object.
import type { ProjectData } from '../model.js';
import { remainingHours } from './management.js';
import { forecastOf } from './tracking.js';

export type Period = 'Tag' | 'Woche' | 'Monat';
export interface Utilisation { resource: string; period: string; demand: number; capacity: number; over: boolean; /** days of the period with more demand than the daily hours */ overDays: number }
export interface Capacity { rows: Utilisation[]; problems: string[] }

const DAY = 86400000;
const weekday = (iso: string) => new Date(iso + 'T00:00:00Z').getUTCDay() || 7;
/** ISO 8601 week, e.g. 2027-W01. */
export function isoWeek(iso: string): string {
  const d = new Date(iso + 'T00:00:00Z');
  d.setUTCDate(d.getUTCDate() + 4 - (d.getUTCDay() || 7));
  return `${d.getUTCFullYear()}-W${String(Math.ceil(((d.getTime() - Date.UTC(d.getUTCFullYear(), 0, 1)) / DAY + 1) / 7)).padStart(2, '0')}`;
}
const periodOf = (iso: string, p: Period) => (p === 'Tag' ? iso : p === 'Woche' ? isoWeek(iso) : iso.slice(0, 7));

export function capacityOf(data: ProjectData, period: Period): Capacity {
  const m = data.rel?.mgmt, cfg = data.rel?.plan, plan = forecastOf(data), problems: string[] = [];
  if (!cfg || !plan?.rows.length) return { rows: [], problems: ['Für die Auslastung über die Zeit braucht das Projekt eine Terminplanung.'] };
  const objects = new Map(plan.rows.map((r) => [r.id, r]));
  const holidays = new Set(cfg.holidays), status = data.rel?.tracking?.statusDate ?? '';
  const rows: Utilisation[] = [];
  for (const r of m?.resources ?? []) {
    const mine = (m?.assignments ?? []).filter((a) => a.resource === r.id && remainingHours(a) > 0);
    if (!mine.length) continue;
    if (r.perDay === undefined) { problems.push(`${r.name}: Stunden je Arbeitstag fehlen.`); continue; }
    // a resource works on its own weekdays, but never outside the project calendar
    const days = r.days ? r.days.split(';').map(Number).filter((d) => cfg.workdays.includes(d)) : cfg.workdays;
    const absent = (m?.absences ?? []).filter((a) => a.resource === r.id);
    const free = (d: string) => days.includes(weekday(d)) && !holidays.has(d) && !absent.some((a) => d >= a.from && d <= a.to);
    const demand = new Map<string, number>();
    for (const a of mine) {
      const o = objects.get(a.object);
      if (!o) continue;
      if (o.state === 'abgeschlossen') { problems.push(`${r.name}: ${a.object} ist abgeschlossen, es stehen aber noch ${remainingHours(a)} Reststunden an.`); continue; }
      const from = o.start > status ? o.start : status, open: string[] = [];
      for (let t = Date.parse(from + 'T00:00:00Z'), end = Date.parse(o.end + 'T00:00:00Z'); t <= end && open.length < 6000; t += DAY) {
        const d = new Date(t).toISOString().slice(0, 10);
        if (free(d)) open.push(d);
      }
      if (!open.length) { problems.push(`${r.name}: für ${a.object} bleibt kein verfügbarer Tag (${remainingHours(a)} Stunden ungedeckt).`); continue; }
      for (const d of open) demand.set(d, (demand.get(d) ?? 0) + remainingHours(a) / open.length);
    }
    if (!demand.size) continue;
    const dates = [...demand.keys()].sort(), wanted = new Set(dates.map((d) => periodOf(d, period)));
    // capacity of the whole period, not only of the days with demand
    const capacity = new Map<string, number>();
    for (let t = Date.parse(dates[0]! + 'T00:00:00Z') - 31 * DAY, end = Date.parse(dates.at(-1)! + 'T00:00:00Z') + 31 * DAY; t <= end; t += DAY) {
      const d = new Date(t).toISOString().slice(0, 10), p = periodOf(d, period);
      if (wanted.has(p) && free(d)) capacity.set(p, (capacity.get(p) ?? 0) + r.perDay);
    }
    const total = new Map<string, number>(), crowded = new Map<string, number>();
    for (const [d, h] of demand) if (h > r.perDay + 0.005) crowded.set(periodOf(d, period), (crowded.get(periodOf(d, period)) ?? 0) + 1);
    for (const [d, h] of demand) total.set(periodOf(d, period), (total.get(periodOf(d, period)) ?? 0) + h);
    for (const p of [...total.keys()].sort()) {
      const h = Math.round(total.get(p)! * 100) / 100, c = capacity.get(p) ?? 0;
      rows.push({ resource: r.name, period: p, demand: h, capacity: c, over: h > c + 0.005 || crowded.has(p), overDays: crowded.get(p) ?? 0 });
    }
  }
  return { rows, problems };
}
