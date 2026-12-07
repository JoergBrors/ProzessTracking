// Schedule tracking (Epic #5): actual dates, remaining duration, forecast, variance, total/free float, fixed target dates and milestones.
// Pure domain code. Nothing here writes cells; actuals, the original plan and baselines are inputs and are never recalculated.
import type { ProjectData } from '../model.js';
import { satisfied } from '../rules.js';
import { planOf } from './planning.js';
import { validDate, workingDates } from './schedule.js';

export interface Actual { start?: string; end?: string; /** remaining working days of a started object */ remaining?: number; /** fixed target date for the end */ target?: string }
export interface Milestone {
  id: string; name: string; owner: string; due: string;
  /** agreed date; `due` may be re-planned, the baseline stays */
  baseline?: string;
  /** date it was reached */
  actual?: string;
  objects: string[]; blocks: string[];
  /** process step names that must be satisfied for every object; without them the objects must have an actual end */
  steps: string[];
  /** free-text approval criterion; it needs the explicit confirmation `approved` */
  criteria?: string; approved?: boolean;
  /** former baselines, oldest first; written by the app when the baseline is changed */
  revisions?: { baseline: string; replaced: string }[];
}
export interface Tracking {
  statusDate: string;
  entries: Record<string, Actual>;
  /** object id to [start, end] of the first plan that was tracked; never overwritten */
  original: Record<string, [string, string]>;
  milestones: Milestone[];
}
export const TRACK_LIMITS = { milestones: 500, objects: 20000, days: 3650, text: 200, criteria: 1000 };
export const emptyTracking = (statusDate: string): Tracking => ({ statusDate, entries: {}, original: {}, milestones: [] });
export const isEmptyTracking = (t: Tracking | undefined) => !t || (!Object.keys(t.entries).length && !Object.keys(t.original).length && !t.milestones.length);

export function validateTracking(input: unknown, objects: Set<string>, blocks: Set<string>): Tracking {
  const t = input as Tracking;
  const fail = (m: string): never => { throw new Error('Ungültige Terminverfolgung: ' + m); };
  const record = (v: unknown) => !!v && typeof v === 'object' && !Array.isArray(v);
  const date = (v: unknown, what: string) => { if (typeof v !== 'string' || !validDate(v)) fail(`${what}: „${v}“ ist kein Datum (JJJJ-MM-TT)`); };
  if (!record(t) || !record(t.entries) || !record(t.original) || !Array.isArray(t.milestones)) return fail('Format');
  date(t.statusDate, 'Stichtag');
  const entries = Object.entries(t.entries);
  if (entries.length > TRACK_LIMITS.objects || Object.keys(t.original).length > TRACK_LIMITS.objects || t.milestones.length > TRACK_LIMITS.milestones) fail('zu viele Einträge');
  for (const [o, a] of entries) {
    if (!objects.has(o)) fail(`Objekt ${o} gibt es nicht`);
    if (!record(a)) fail(`Objekt ${o}`);
    for (const k of ['start', 'end', 'target'] as const) if (a[k] !== undefined) date(a[k], `Objekt ${o}`);
    if (a.end !== undefined && a.start === undefined) fail(`Objekt ${o}: Ist-Ende ohne Ist-Start`);
    if (a.end !== undefined && a.end < a.start!) fail(`Objekt ${o}: Ist-Ende liegt vor dem Ist-Start`);
    if (a.start !== undefined && a.start > t.statusDate) fail(`Objekt ${o}: Ist-Start liegt nach dem Stichtag`);
    if (a.end !== undefined && a.end > t.statusDate) fail(`Objekt ${o}: Ist-Ende liegt nach dem Stichtag`);
    if (a.remaining !== undefined && (!Number.isInteger(a.remaining) || a.remaining < 0 || a.remaining > TRACK_LIMITS.days)) fail(`Objekt ${o}: Restdauer muss eine ganze Zahl von 0 bis ${TRACK_LIMITS.days} sein`);
  }
  for (const [o, d] of Object.entries(t.original)) {
    if (!objects.has(o) || !Array.isArray(d) || d.length !== 2) fail(`Ursprungsplan ${o}`);
    date(d[0], `Ursprungsplan ${o}`); date(d[1], `Ursprungsplan ${o}`);
  }
  const ids = new Set<string>();
  for (const m of t.milestones) {
    if (!m || typeof m.id !== 'string' || !/^[A-Za-z0-9_-]{1,40}$/.test(m.id)) fail('Meilenstein-ID');
    if (ids.has(m.id)) fail(`Meilenstein ${m.id} kommt mehrfach vor`);
    ids.add(m.id);
    if (typeof m.name !== 'string' || !m.name.trim() || m.name.length > TRACK_LIMITS.text || typeof m.owner !== 'string' || m.owner.length > TRACK_LIMITS.text) fail(`Meilenstein ${m.id}: Name oder Verantwortlicher`);
    date(m.due, `Meilenstein ${m.id}`);
    if (m.baseline !== undefined) date(m.baseline, `Meilenstein ${m.id}`);
    if (m.actual !== undefined) date(m.actual, `Meilenstein ${m.id}`);
    if (m.actual !== undefined && m.actual > t.statusDate) fail(`Meilenstein ${m.id}: Ist-Datum liegt nach dem Stichtag`);
    if (m.approved !== undefined && typeof m.approved !== 'boolean') fail(`Meilenstein ${m.id}: Bestätigung muss ja oder nein sein`);
    if (m.revisions !== undefined && (!Array.isArray(m.revisions) || m.revisions.some((r) => !r || typeof r.baseline !== 'string' || typeof r.replaced !== 'string'))) fail(`Meilenstein ${m.id}: Baseline-Verlauf`);
    if (![m.objects, m.blocks, m.steps].every((l) => Array.isArray(l) && l.every((x) => typeof x === 'string'))) fail(`Meilenstein ${m.id}: Format`);
    for (const o of m.objects) if (!objects.has(o)) fail(`Meilenstein ${m.id}: Objekt ${o} gibt es nicht`);
    for (const b of m.blocks) if (!blocks.has(b)) fail(`Meilenstein ${m.id}: Themenblock ${b} gibt es nicht`);
    if (m.criteria !== undefined && (typeof m.criteria !== 'string' || m.criteria.length > TRACK_LIMITS.criteria)) fail(`Meilenstein ${m.id}: Abnahmekriterium`);
  }
  return t;
}

export type State = 'abgeschlossen' | 'läuft' | 'offen';
export interface Forecast {
  id: string; state: State;
  planStart: string; planEnd: string; plannedDays: number;
  originalStart: string; originalEnd: string; baselineStart: string; baselineEnd: string;
  actualStart: string; actualEnd: string; actualDays: number | null; remainingDays: number;
  start: string; end: string; target: string;
  /** working days the forecast end lies after the baseline end (without baseline: after the original, else the plan) */
  variance: number;
  float: number; freeFloat: number; notes: string[];
}
export interface ForecastPlan { rows: Forecast[]; projectEnd: string; problems: string[] }

/** Number of working days up to and including `date` (= exclusive end index of a task ending that day). */
const through = (dates: string[], date: string) => { let lo = 0, hi = dates.length; while (lo < hi) { const m = (lo + hi) >> 1; if (dates[m]! <= date) lo = m + 1; else hi = m; } return lo; };

/** Forecast of all objects at the status date. Null without planning configuration. */
export function forecastOf(data: ProjectData): ForecastPlan | null {
  const plan = planOf(data), cfg = data.rel?.plan, t = data.rel?.tracking;
  if (!plan || !cfg) return null;
  if (!plan.rows.length) return { rows: [], projectEnd: '', problems: plan.problems };
  const entries = t?.entries ?? {}, status = t?.statusDate ?? cfg.start;
  const first = Object.values(entries).reduce((m, a) => (a.start && a.start < m ? a.start : m), cfg.start);
  const dates = workingDates(first, { workdays: cfg.workdays, holidays: cfg.holidays });
  const before = (d: string) => { const n = through(dates, d); return dates[n - 1] === d ? n - 1 : n; };
  const links = (data.rel?.links ?? []);
  const incoming = new Map<string, typeof links>(), outgoing = new Map<string, typeof links>();
  for (const l of links) { (incoming.get(l.to) ?? incoming.set(l.to, []).get(l.to)!).push(l); (outgoing.get(l.from) ?? outgoing.set(l.from, []).get(l.from)!).push(l); }
  const baseline = data.rel?.mgmt?.baselines?.at(-1)?.dates ?? {};
  const byId = new Map(plan.rows.map((r) => [r.id, r]));
  // plan.rows are already in topological order
  const es = new Map<string, number>(), ee = new Map<string, number>(), notes = new Map<string, string[]>();
  const planDays = (id: string) => byId.get(id)!.endIndex - byId.get(id)!.startIndex;
  const statusIndex = t ? before(status) : 0;
  // the date column: earliest start of a task, fixed date of a milestone - it holds with and without predecessors
  const rowOf = new Map(data.rows.map((r) => [r[data.id]!.trim(), r]));
  const dated = (id: string) => { const v = cfg.dateCol === null ? '' : (rowOf.get(id)?.[cfg.dateCol] ?? '').trim(); return validDate(v) ? v : ''; };
  const targetOf = (id: string) => entries[id]?.target ?? (planDays(id) === 0 ? dated(id) : '');
  for (const p of plan.rows) {
    const a = entries[p.id] ?? {}, days = planDays(p.id), note: string[] = [];
    notes.set(p.id, note);
    // earliest start / end from the links
    let minStart = 0, minEnd = 0;
    for (const l of incoming.get(p.id) ?? []) {
      if (!es.has(l.from)) continue;
      const v = (l.type === 'EA' || l.type === 'EE' ? ee.get(l.from)! : es.get(l.from)!) + l.lag;
      if (l.type === 'EA' || l.type === 'AA') minStart = Math.max(minStart, v); else minEnd = Math.max(minEnd, v);
    }
    let s: number, e: number;
    if (a.start) {
      s = before(a.start);
      if (s < minStart) note.push('Begonnen, bevor die Abhängigkeit es erlaubt.');
      e = a.end ? Math.max(s, through(dates, a.end)) : Math.max(s, statusIndex, minEnd - (a.remaining ?? days)) + (a.remaining ?? days);
      if (a.end && through(dates, a.end) < minEnd) note.push('Abgeschlossen, bevor die Abhängigkeit es erlaubt.');
      if (!a.end && a.remaining === undefined) note.push('Keine Restdauer erfasst; es gilt die geplante Dauer ab Stichtag.');
    } else {
      // not started: not before the status date, not before the planned earliest date
      const own = dated(p.id) ? before(dated(p.id)) : before(cfg.start);
      s = Math.max(own, statusIndex, minStart, minEnd - days);
      e = s + days;
    }
    es.set(p.id, s); ee.set(p.id, e);
  }
  const end = Math.max(...plan.rows.map((p) => ee.get(p.id)!));
  if (end >= dates.length) return { rows: [], projectEnd: '', problems: [...plan.problems, 'Die Prognose reicht über den Planungszeitraum hinaus.'] };
  const lf = new Map<string, number>();
  for (const p of [...plan.rows].reverse()) {
    const len = ee.get(p.id)! - es.get(p.id)!, target = targetOf(p.id);
    let f = target ? Math.min(end, through(dates, target)) : end;
    for (const l of outgoing.get(p.id) ?? []) {
      const jf = lf.get(l.to);
      // a started successor no longer limits through its start, but still through its open end
      const to = entries[l.to];
      if (jf === undefined || to?.end || (to?.start && (l.type === 'EA' || l.type === 'AA'))) continue;
      const js = jf - (ee.get(l.to)! - es.get(l.to)!);
      f = Math.min(f, l.type === 'EA' ? js - l.lag : l.type === 'AA' ? js - l.lag + len : l.type === 'EE' ? jf - l.lag : jf - l.lag + len);
    }
    lf.set(p.id, f);
  }
  const dateAt = (i: number) => dates[Math.max(0, i)] ?? '';
  const rows: Forecast[] = plan.rows.map((p) => {
    const a = entries[p.id] ?? {}, s = es.get(p.id)!, e = ee.get(p.id)!, note = notes.get(p.id)!;
    const state: State = a.end ? 'abgeschlossen' : a.start ? 'läuft' : 'offen';
    const start = a.start ?? dateAt(s), finish = a.end ?? dateAt(e > s ? e - 1 : s);
    const original = t?.original[p.id], base = baseline[p.id];
    const reference = base?.[1] ?? original?.[1] ?? p.end;
    const target = targetOf(p.id);
    if (target && finish > target) note.push(`Fester Zieltermin ${target} wird verfehlt.`);
    let free = end - e;
    for (const l of outgoing.get(p.id) ?? []) {
      if (!es.has(l.to) || entries[l.to]?.start) continue;
      const have = (l.type === 'EA' || l.type === 'AA' ? es.get(l.to)! : ee.get(l.to)!) - ((l.type === 'EA' || l.type === 'EE' ? e : s) + l.lag);
      free = Math.min(free, have);
    }
    const done = state === 'abgeschlossen';
    return {
      id: p.id, state, planStart: p.start, planEnd: p.end, plannedDays: planDays(p.id),
      originalStart: original?.[0] ?? '', originalEnd: original?.[1] ?? '', baselineStart: base?.[0] ?? '', baselineEnd: base?.[1] ?? '',
      actualStart: a.start ?? '', actualEnd: a.end ?? '', actualDays: done ? through(dates, a.end!) - before(a.start!) : null,
      remainingDays: done ? 0 : a.start ? a.remaining ?? planDays(p.id) : planDays(p.id),
      start, end: finish, target, variance: through(dates, finish) - through(dates, reference),
      float: done ? 0 : lf.get(p.id)! - e, freeFloat: done ? 0 : Math.max(0, free), notes: note,
    };
  });
  return { rows, projectEnd: rows.reduce((m, r) => (r.end > m ? r.end : m), ''), problems: plan.problems };
}

/** Records the current plan for every object that has no original plan yet. Existing entries stay as they are. */
export function captureOriginal(data: ProjectData, t: Tracking): Tracking {
  const original = { ...t.original };
  for (const r of planOf(data)?.rows ?? []) original[r.id] ??= [r.start, r.end];
  return { ...t, original };
}

/** The original plan is never rewritten; a changed milestone baseline keeps the former one. */
export function keepBaselines(before: Tracking, next: Tracking, today: string): Tracking {
  const former = new Map(before.milestones.map((m) => [m.id, m]));
  return {
    ...next,
    original: { ...next.original, ...before.original },
    milestones: next.milestones.map((m) => {
      const old = former.get(m.id);
      if (!old) return m;
      const revisions = [...(old.revisions ?? []), ...(old.baseline && old.baseline !== m.baseline ? [{ baseline: old.baseline, replaced: today }] : [])];
      return revisions.length ? { ...m, revisions } : m;
    }),
  };
}

export type MilestoneState = 'erreicht' | 'Ist gemeldet, Kriterien offen' | 'bereit zur Abnahme' | 'überfällig' | 'gefährdet' | 'offen';
export interface MilestoneResult { milestone: Milestone; forecast: string; variance: number | null; met: boolean; state: MilestoneState; missing: string[] }

/** Status of every project milestone. "erreicht" only with an actual date and all criteria met. */
export function milestonesOf(data: ProjectData): MilestoneResult[] {
  const t = data.rel?.tracking;
  if (!t) return [];
  const fc = new Map((forecastOf(data)?.rows ?? []).map((r) => [r.id, r]));
  const rows = new Map(data.rows.map((r) => [r[data.id]!.trim(), r]));
  const blocks = data.rel?.blocks ?? [], blockOf = data.rel?.blockOf ?? {};
  return t.milestones.map((m) => {
    const inside = new Set(m.blocks);
    for (let grew = true; grew;) { grew = false; for (const b of blocks) if (b.parent && inside.has(b.parent) && !inside.has(b.id)) { inside.add(b.id); grew = true; } }
    const objects = [...new Set([...m.objects, ...Object.entries(blockOf).filter(([, b]) => inside.has(b)).map(([o]) => o)])];
    const missing: string[] = [];
    for (const o of objects) {
      const row = rows.get(o);
      if (!row) continue;
      if (!m.steps.length) { if (!t.entries[o]?.end) missing.push(`${o} nicht abgeschlossen`); continue; }
      for (const name of m.steps) {
        const col = data.headers.indexOf(name);
        if (col < 0 || !satisfied(data, row, col)) missing.push(`${o}: ${name} offen`);
      }
    }
    if (m.criteria?.trim() && !m.approved) missing.push('Abnahmekriterium nicht bestätigt');
    if (!objects.length && !m.approved) missing.push('Keine Objekte zugeordnet und nicht bestätigt');
    const met = !missing.length;
    const forecast = m.actual ?? objects.reduce((max, o) => { const end = fc.get(o)?.end ?? ''; return end > max ? end : max; }, '');
    const state: MilestoneState = m.actual ? (met ? 'erreicht' : 'Ist gemeldet, Kriterien offen')
      : m.due < t.statusDate ? 'überfällig' : forecast > m.due ? 'gefährdet' : met ? 'bereit zur Abnahme' : 'offen';
    const reference = m.baseline ?? m.due;
    const variance = forecast ? Math.round((Date.parse(forecast + 'T00:00:00Z') - Date.parse(reference + 'T00:00:00Z')) / 86400000) : null;
    return { milestone: m, forecast, variance, met, state, missing };
  });
}

// ---------- master workbook ----------
export const TRACK_SHEETS: Record<string, string[]> = {
  'Terminverfolgung': ['Objekt-ID', 'Ist-Start', 'Ist-Ende', 'Restdauer', 'Zieltermin', 'Ursprung Start', 'Ursprung Ende'],
  'Projekt-Meilensteine': ['Meilenstein-ID', 'Name', 'Verantwortlich', 'Fällig', 'Baseline', 'Ist', 'Objekte', 'Themenblöcke', 'Prozessschritte', 'Abnahmekriterium', 'Bestätigt', 'Status (berechnet)', 'Prognose (berechnet)', 'Baseline-Verlauf'],
  'Terminstand': ['Einstellung', 'Wert'],
};
const join = (l: string[]) => l.join('; ');
const split = (s: string | undefined) => (s ?? '').split(';').map((x) => x.trim()).filter(Boolean);

export function trackingSheets(data: ProjectData): Record<string, string[][]> {
  const t = data.rel?.tracking;
  if (!t) return {};
  const ids = [...new Set([...Object.keys(t.entries), ...Object.keys(t.original)])];
  const results = milestonesOf(data);
  return {
    'Terminstand': [TRACK_SHEETS['Terminstand']!, ['Stichtag', t.statusDate]],
    'Terminverfolgung': [TRACK_SHEETS['Terminverfolgung']!, ...ids.map((o) => { const a = t.entries[o] ?? {}; return [o, a.start ?? '', a.end ?? '', a.remaining === undefined ? '' : String(a.remaining), a.target ?? '', t.original[o]?.[0] ?? '', t.original[o]?.[1] ?? '']; })],
    'Projekt-Meilensteine': [TRACK_SHEETS['Projekt-Meilensteine']!, ...results.map(({ milestone: m, state, forecast }) => [m.id, m.name, m.owner, m.due, m.baseline ?? '', m.actual ?? '', join(m.objects), join(m.blocks), join(m.steps), m.criteria ?? '', m.approved ? 'ja' : 'nein', state, forecast, (m.revisions ?? []).map((r) => `${r.baseline}@${r.replaced}`).join('; ')])],
  };
}
/** The calculated columns are ignored; they are derived again from the inputs. */
export function trackingFromSheets(body: (sheet: string) => string[][]): Tracking | undefined {
  const statusDate = body('Terminstand').find((r) => r[0] === 'Stichtag')?.[1];
  if (!statusDate) return undefined;
  const t = emptyTracking(statusDate);
  for (const [o, start, end, remaining, target, os, oe] of body('Terminverfolgung')) {
    const a: Actual = { ...(start ? { start } : {}), ...(end ? { end } : {}), ...(remaining ? { remaining: Number(remaining) } : {}), ...(target ? { target } : {}) };
    if (Object.keys(a).length) t.entries[o!] = a;
    if (os && oe) t.original[o!] = [os, oe];
  }
  t.milestones = body('Projekt-Meilensteine').map(([id, name, owner, due, baseline, actual, objects, blocks, steps, criteria, approved, , , history]) => ({
    ...(split(history).length ? { revisions: split(history).map((x) => ({ baseline: x.split('@')[0]!, replaced: x.split('@')[1] ?? '' })) } : {}),
    id: id!, name: name!, owner: owner ?? '', due: due!, ...(baseline ? { baseline } : {}), ...(actual ? { actual } : {}),
    objects: split(objects), blocks: split(blocks), steps: split(steps), ...(criteria ? { criteria } : {}), ...(approved === 'ja' ? { approved: true } : {}),
  }));
  return t;
}
