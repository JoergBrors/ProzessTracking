import type { Gate, ProjectData, Step } from './model.js';
import { dateKey, daysBetween, kindOf, numberValue, stepStatus, todayKey, validValue } from './values.js';

type Row = string[];
const cell = (r: Row, i: number | null | undefined) => (i === null || i === undefined ? undefined : r[i]);

/** Working days after `from` up to and including `to`; stops counting above `max`. */
function workdaysUntil(from: string, to: string, workdays: number[], holidays: string[], max: number): number {
  const free = new Set(holidays);
  let n = 0;
  for (const day = new Date(from + 'T00:00:00Z'); n <= max;) {
    day.setUTCDate(day.getUTCDate() + 1);
    const key = day.toISOString().slice(0, 10);
    if (key > to) break;
    if (workdays.includes(day.getUTCDay() || 7) && !free.has(key)) n++;
  }
  return n;
}

export function gateActive(g: Gate, r: Row, today = todayKey(), s?: ProjectData): boolean {
  if (g.whenDate === null || g.whenDate === undefined) return true;
  const d = dateKey(r[g.whenDate]);
  if (!d) return false;
  const cal = s?.rel?.plan, days = g.days ?? 0;
  return cal?.deadlineWorkdays ? workdaysUntil(today, d, cal.workdays, cal.holidays, days) <= days : daysBetween(today, d) <= days;
}

export function gatePass(s: ProjectData, r: Row, g: Gate): boolean {
  const v = r[g.source];
  const t = s.steps.find((t) => t.col === g.source);
  if (g.op === 'done') return !!t && satisfied(s, r, g.source);
  if (g.op === 'equals') return String(v ?? '').trim().toLocaleLowerCase('de-DE') === String(g.expected ?? '').trim().toLocaleLowerCase('de-DE');
  if (g.op === 'positive') return numberValue(v) > 0;
  if (g.op === 'dateOrder') {
    const a = dateKey(v), b = dateKey(cell(r, g.compare));
    return !!a && !!b && a <= b;
  }
  if (t && kindOf(t) === 'status') return ['In Bearbeitung', 'Erledigt'].includes(v ?? '');
  return String(v ?? '').trim() !== '' && (!t || validValue(kindOf(t), v));
}

export function gateDescription(s: ProjectData, g: Gate): string {
  const name = s.headers[g.source];
  const base = g.op === 'equals' ? name + ' = ' + g.expected
    : g.op === 'done' ? name + ' muss erledigt sein'
    : g.op === 'positive' ? name + ' muss größer 0 sein'
    : g.op === 'dateOrder' ? name + ' spätestens ' + s.headers[g.compare!]
    : name + ' muss ausgefüllt sein';
  return base + (g.whenDate == null ? '' : ' (ab ' + g.days + (s.rel?.plan?.deadlineWorkdays ? ' Arbeitstagen vor ' : ' Kalendertagen vor ') + s.headers[g.whenDate] + ')');
}

export function satisfied(s: ProjectData, r: Row, c: number): boolean {
  const t = s.steps.find((t) => t.col === c);
  const x = stepStatus(t, r[c]);
  return x === 'Erledigt' || (!t!.required && x === 'Nicht erforderlich');
}

export const unmet = (s: ProjectData, r: Row, t: Step) => t.deps.filter((c) => !satisfied(s, r, c));

export function missingReasons(s: ProjectData, r: Row, t: Step, today = todayKey()): string[] {
  const reasons = unmet(s, r, t).map((c) => s.headers[c] + ' muss erledigt sein');
  for (const g of t.gates || []) if (gateActive(g, r, today, s) && !gatePass(s, r, g)) reasons.push(gateDescription(s, g));
  return reasons;
}

export function violations(s: ProjectData, r: Row, today = todayKey()): string[] {
  const v: string[] = [];
  for (const t of s.steps) {
    const value = r[t.col] ?? '';
    const x = stepStatus(t, value), kind = kindOf(t);
    if (t.required && x === 'Nicht erforderlich') v.push(t.col + ':pflicht');
    if (kind !== 'status' && value.trim() && !validValue(kind, value)) v.push(t.col + ':wert');
    const started = kind === 'status' ? ['In Bearbeitung', 'Erledigt'].includes(x) : value.trim() !== '' && !(kind === 'approval' && value === 'Nein');
    if (!started) continue;
    for (const d of unmet(s, r, t)) v.push(t.col + ':dep:' + d);
    (t.gates || []).forEach((g, i) => {
      if (gateActive(g, r, today, s) && !gatePass(s, r, g)) v.push(t.col + ':gate:' + i);
    });
  }
  return v;
}

/** What holds objects back, grouped by step and reason, so that thousands of objects are answered in a few lines. */
export function blockedSummary(s: ProjectData, today = todayKey(), samples = 8) {
  const groups = new Map<string, { step: string; reason: string; count: number; objects: string[] }>();
  let blocked = 0;
  const open = s.rows.filter((r) => metrics(s, r, today).status !== 'Abgeschlossen');
  for (const r of open) {
    if (metrics(s, r, today).status === 'Blockiert') blocked++;
    for (const t of s.steps) {
      if (!t.required || satisfied(s, r, t.col)) continue;
      // waiting for the step before is the normal order; the other conditions say what is missing
      for (const g of t.gates ?? []) {
        if (!gateActive(g, r, today, s) || gatePass(s, r, g)) continue;
        const reason = gateDescription(s, g), key = t.col + '|' + reason;
        const group = groups.get(key) ?? groups.set(key, { step: s.headers[t.col]!, reason, count: 0, objects: [] }).get(key)!;
        group.count++;
        if (group.objects.length < samples) group.objects.push(r[s.id]!);
      }
    }
  }
  const all = [...groups.values()].sort((a, b) => b.count - a.count);
  return { objects: s.rows.length, open: open.length, blocked, groups: all.slice(0, 60), further: Math.max(0, all.length - 60) };
}

/** A change is allowed unless it introduces a violation that did not exist before. */
export function canChange(s: ProjectData, r: Row, c: number, value: string, today = todayKey()): boolean {
  const next = r.slice();
  next[c] = value;
  const old = new Set(violations(s, r, today));
  return violations(s, next, today).every((v) => old.has(v));
}

/** Desktop addition: steps with an active, unmet deadline rule whose reference date lies in the past. */
export function overdueSteps(s: ProjectData, r: Row, today = todayKey()): number[] {
  return s.steps.filter((t) => (t.gates || []).some((g) => {
    if (g.whenDate == null) return false;
    const d = dateKey(r[g.whenDate]);
    return !!d && d < today && !gatePass(s, r, g);
  })).map((t) => t.col);
}

const positions = new WeakMap<Row[], { size: number; at: Map<string, number> }>();
/** Predecessor objects (end-to-start links) that are not finished yet. Only shown as "Blockiert"; it does not lock any field. */
export function waitingFor(s: ProjectData, r: Row): string[] {
  const id = r[s.id]?.trim(), links = s.rel?.links.filter((l) => l.to === id && l.type === 'EA');
  if (!links?.length) return [];
  let known = positions.get(s.rows);
  if (!known || known.size !== s.rows.length) positions.set(s.rows, known = { size: s.rows.length, at: new Map(s.rows.map((x, i) => [x[s.id]!.trim(), i])) });
  const required = s.steps.filter((t) => t.required), basis = required.length ? required : s.steps;
  return links.map((l) => l.from).filter((from) => {
    const row = s.rows[known!.at.get(from) ?? -1];
    return !!row && !basis.every((t) => satisfied(s, row, t.col));
  });
}

export function metrics(s: ProjectData, r: Row, today = todayKey()) {
  const req = s.steps.filter((t) => t.required);
  const basis = req.length ? req : s.steps;
  const completed = basis.filter((t) => satisfied(s, r, t.col)).length;
  const progress = Math.round((completed / basis.length) * 100);
  const remaining = basis.filter((t) => !satisfied(s, r, t.col));
  const errors = violations(s, r, today);
  const blocked = errors.length > 0 || waitingFor(s, r).length > 0 || (remaining.length > 0 && remaining.every((t) => missingReasons(s, r, t, today).length > 0));
  const complete = completed === basis.length && !errors.length;
  const status = complete ? 'Abgeschlossen' : blocked ? 'Blockiert' : s.steps.some((t) => stepStatus(t, r[t.col]) !== 'Offen') ? 'In Bearbeitung' : 'Offen';
  return { progress, status };
}
