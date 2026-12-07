import type { Gate, ProjectData, Step } from './model.js';
import { dateKey, daysBetween, kindOf, numberValue, stepStatus, todayKey, validValue } from './values.js';

type Row = string[];
const cell = (r: Row, i: number | null | undefined) => (i === null || i === undefined ? undefined : r[i]);

export function gateActive(g: Gate, r: Row, today = todayKey()): boolean {
  if (g.whenDate === null || g.whenDate === undefined) return true;
  const d = dateKey(r[g.whenDate]);
  return !!d && daysBetween(today, d) <= (g.days ?? 0);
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
  return base + (g.whenDate == null ? '' : ' (ab ' + g.days + ' Kalendertagen vor ' + s.headers[g.whenDate] + ')');
}

export function satisfied(s: ProjectData, r: Row, c: number): boolean {
  const t = s.steps.find((t) => t.col === c);
  const x = stepStatus(t, r[c]);
  return x === 'Erledigt' || (!t!.required && x === 'Nicht erforderlich');
}

export const unmet = (s: ProjectData, r: Row, t: Step) => t.deps.filter((c) => !satisfied(s, r, c));

export function missingReasons(s: ProjectData, r: Row, t: Step, today = todayKey()): string[] {
  const reasons = unmet(s, r, t).map((c) => s.headers[c] + ' muss erledigt sein');
  for (const g of t.gates || []) if (gateActive(g, r, today) && !gatePass(s, r, g)) reasons.push(gateDescription(s, g));
  return reasons;
}

/** A step that has not been started and whose predecessor step is not done yet: it cannot be filled in so far. */
export function waiting(s: ProjectData, r: Row, c: number, today = todayKey()): boolean {
  const t = s.steps.find((t) => t.col === c);
  if (!t || stepStatus(t, r[c]) !== 'Offen') return false;
  return unmet(s, r, t).length > 0 || (t.gates || []).some((g) => g.op === 'done' && gateActive(g, r, today) && !gatePass(s, r, g));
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
      if (gateActive(g, r, today) && !gatePass(s, r, g)) v.push(t.col + ':gate:' + i);
    });
  }
  return v;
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

export function metrics(s: ProjectData, r: Row, today = todayKey()) {
  const req = s.steps.filter((t) => t.required);
  const basis = req.length ? req : s.steps;
  const completed = basis.filter((t) => satisfied(s, r, t.col)).length;
  const progress = Math.round((completed / basis.length) * 100);
  const remaining = basis.filter((t) => !satisfied(s, r, t.col));
  const errors = violations(s, r, today);
  const blocked = errors.length > 0 || (remaining.length > 0 && remaining.every((t) => missingReasons(s, r, t, today).length > 0));
  const complete = completed === basis.length && !errors.length;
  const status = complete ? 'Abgeschlossen' : blocked ? 'Blockiert' : s.steps.some((t) => stepStatus(t, r[t.col]) !== 'Offen') ? 'In Bearbeitung' : 'Offen';
  return { progress, status };
}
