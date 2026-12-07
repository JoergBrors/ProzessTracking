// Management data of phases L–O that is stored with the relations (`rel.mgmt`): teams, delegation profiles, resources, assignments, budget,
// plan baselines and agile settings. Pure rules and calculations; Excel sheets for the master workbook live here too.
import type { ProjectData } from '../model.js';

export type Mode = 'omit' | 'read' | 'write';
export interface Team { id: string; name: string; members: string }
export interface DelegationProfile { id: string; name: string; /** by field name, so a profile survives column changes */ modes: Record<string, Mode> }
export interface Resource { id: string; name: string; /** hours available in total */ capacity: number; /** cost per hour */ rate: number;
  /** hours per working day (part time); needed for the utilisation over time */ perDay?: number; /** own working weekdays, 1 = Monday, e.g. "1;2;3" */ days?: string }
export interface Assignment { object: string; resource: string; /** planned hours */ hours: number; actual?: number; /** remaining effort; default planned minus actual */ remaining?: number }
export interface Absence { resource: string; from: string; to: string; reason?: string }
export const COST_KINDS = ['Material', 'Extern', 'Sonstiges'];
export interface BudgetLine { id: string; name: string; planned: number; actual: number; baseline?: number; committed?: number; /** still expected costs; default planned minus actual and committed */ remaining?: number; kind?: string; object?: string; block?: string }
export interface Baseline { id: string; name: string; at: string; /** object id to [start, end] */ dates: Record<string, [string, string]> }
export interface AgileSettings { /** column that holds story points */ pointsCol?: number; /** sprint id to capacity (points) */ capacity: Record<string, number>; owner?: string; master?: string }
export interface Management {
  teams?: Team[]; profiles?: DelegationProfile[]; resources?: Resource[]; assignments?: Assignment[]; absences?: Absence[]; budget?: BudgetLine[]; baselines?: Baseline[]; agile?: AgileSettings;
}
export const MGMT_LIMITS = { items: 500, baselines: 20, baselineObjects: 20000, text: 200, number: 1e12 };
const isId = (s: unknown) => typeof s === 'string' && /^[A-Za-z0-9_-]{1,40}$/.test(s);
const date = (s: unknown) => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && new Date(s + 'T00:00:00Z').toISOString().slice(0, 10) === s;
const num = (n: unknown) => typeof n === 'number' && Number.isFinite(n) && n >= 0 && n <= MGMT_LIMITS.number;
const text = (s: unknown, n = MGMT_LIMITS.text) => typeof s === 'string' && s.length <= n;

export const isEmptyManagement = (m: Management | undefined) => !m || !Object.values(m).some((v) => (Array.isArray(v) ? v.length : !!v));

export function validateManagement(input: unknown, objects: Set<string>, columns: number | undefined, sprints: Set<string>): Management {
  const m = input as Management;
  const fail = (s: string): never => { throw new Error('Ungültige Verwaltungsdaten: ' + s); };
  if (!m || typeof m !== 'object' || Array.isArray(m)) return fail('Format');
  const list = <T>(v: T[] | undefined, name: string): T[] => { if (v === undefined) return []; if (!Array.isArray(v) || v.length > MGMT_LIMITS.items) fail(name + ': Format oder zu viele Einträge'); return v; };
  const unique = (ids: string[], name: string) => { if (new Set(ids).size !== ids.length) fail(name + ': Kennung doppelt'); };
  const teams = list(m.teams, 'Teams'); for (const t of teams) if (!t || !isId(t.id) || !text(t.name) || !t.name.trim() || !text(t.members, 2000)) fail('Team'); unique(teams.map((t) => t.id), 'Teams');
  const profiles = list(m.profiles, 'Profile');
  for (const p of profiles) if (!p || !isId(p.id) || !text(p.name, 80) || !p.name.trim() || !p.modes || typeof p.modes !== 'object' || Array.isArray(p.modes)
    || Object.entries(p.modes).length > 250 || Object.entries(p.modes).some(([k, v]) => k.length > 120 || !['omit', 'read', 'write'].includes(v))) fail('Delegationsprofil');
  unique(profiles.map((p) => p.id), 'Profile');
  const resources = list(m.resources, 'Ressourcen'); for (const r of resources) if (!r || !isId(r.id) || !text(r.name) || !r.name.trim() || !num(r.capacity) || !num(r.rate) || (r.perDay !== undefined && !(num(r.perDay) && r.perDay <= 24)) || (r.days !== undefined && !/^[1-7](;[1-7])*$/.test(r.days))) fail('Ressource'); unique(resources.map((r) => r.id), 'Ressourcen');
  const rids = new Set(resources.map((r) => r.id));
  const assignments = list(m.assignments, 'Zuordnung');
  for (const a of assignments) if (!a || !rids.has(a.resource) || !objects.has(a.object) || !num(a.hours) || (a.actual !== undefined && !num(a.actual)) || (a.remaining !== undefined && !num(a.remaining))) fail('Zuordnung (Ressource oder Objekt unbekannt, Stunden ungültig)');
  unique(assignments.map((a) => a.object + '\u0000' + a.resource), 'Zuordnung');
  const budget = list(m.budget, 'Budget'); for (const b of budget) if (!b || !isId(b.id) || !text(b.name) || !b.name.trim() || !num(b.planned) || !num(b.actual) || [b.baseline, b.committed, b.remaining].some((v) => v !== undefined && !num(v))
    || (b.kind !== undefined && !COST_KINDS.includes(b.kind)) || (b.object !== undefined && !objects.has(b.object)) || (b.block !== undefined && !text(b.block, 40))) fail('Budgetposition'); unique(budget.map((b) => b.id), 'Budget');
  for (const a of list(m.absences, 'Abwesenheiten')) if (!a || !rids.has(a.resource) || !date(a.from) || !date(a.to) || a.from > a.to || (a.reason !== undefined && !text(a.reason))) fail('Abwesenheit (Ressource unbekannt oder Zeitraum ungültig)');
  const baselines = list(m.baselines, 'Baselines');
  if (baselines.length > MGMT_LIMITS.baselines) fail('zu viele Baselines');
  for (const b of baselines) {
    if (!b || !isId(b.id) || !text(b.name) || !b.name.trim() || typeof b.at !== 'string' || b.at.length > 40 || !b.dates || typeof b.dates !== 'object' || Array.isArray(b.dates)) fail('Baseline');
    const entries = Object.entries(b.dates);
    if (entries.length > MGMT_LIMITS.baselineObjects) fail('Baseline zu groß');
    for (const [o, d] of entries) if (!objects.has(o) || !Array.isArray(d) || d.length !== 2 || !date(d[0]) || !date(d[1]) || d[0]! > d[1]!) fail(`Baseline „${b.name}“: Objekt ${o}`);
  }
  unique(baselines.map((b) => b.id), 'Baselines');
  if (m.agile !== undefined) {
    const a = m.agile;
    if (!a || typeof a !== 'object' || !a.capacity || typeof a.capacity !== 'object' || Array.isArray(a.capacity) || (a.pointsCol !== undefined && (!Number.isInteger(a.pointsCol) || a.pointsCol < 0 || (columns !== undefined && a.pointsCol >= columns)))
      || (a.owner !== undefined && !text(a.owner)) || (a.master !== undefined && !text(a.master)) || Object.entries(a.capacity).some(([s, c]) => !sprints.has(s) || !num(c))) fail('Agil-Einstellungen');
  }
  return m;
}

// ---------- calculations ----------
export const numberOf = (s: string | undefined): number => { const n = Number(String(s ?? '').replace(',', '.')); return Number.isFinite(n) ? n : 0; };

/** Total story points per object (0 for empty/invalid values). */
export function pointsOf(data: ProjectData): Map<string, number> {
  const col = data.rel?.mgmt?.agile?.pointsCol, out = new Map<string, number>();
  if (col === undefined) return out;
  for (const row of data.rows) { const id = String(row[data.id] ?? '').trim(); if (id) out.set(id, numberOf(row[col])); }
  return out;
}

export interface BurndownPoint { date: string; remaining: number; ideal: number }
/** Burndown of one sprint: points not done at the end of each day; only the current state is known, so the line is the ideal line plus today's remaining value. */
export function burndown(total: number, done: number, start: string, end: string, today: string): BurndownPoint[] {
  const days: string[] = [];
  for (let t = Date.parse(start + 'T00:00:00Z'); t <= Date.parse(end + 'T00:00:00Z') && days.length < 400; t += 86400000) days.push(new Date(t).toISOString().slice(0, 10));
  if (!days.length) return [];
  return days.map((date, i) => ({ date, ideal: Math.round((total * (1 - (days.length === 1 ? 1 : i / (days.length - 1)))) * 100) / 100, remaining: date <= today ? (date === today || date === days[days.length - 1] ? total - done : total) : NaN }))
    .map((p) => ({ ...p, remaining: Number.isNaN(p.remaining) ? NaN : p.remaining }));
}

export interface Load { resource: Resource; hours: number; capacity: number; over: boolean; cost: number; objects: string[] }
export function loads(m: Management | undefined): Load[] {
  return (m?.resources ?? []).map((r) => {
    const mine = (m?.assignments ?? []).filter((a) => a.resource === r.id), hours = mine.reduce((s, a) => s + a.hours, 0);
    return { resource: r, hours, capacity: r.capacity, over: hours > r.capacity, cost: Math.round(hours * r.rate * 100) / 100, objects: mine.map((a) => a.object) };
  });
}
/** 3x3 matrix cell counts: rows = impact (high first), columns = probability (low to high). */
export const LEVEL_ORDER = ['Niedrig', 'Mittel', 'Hoch'];
export function riskMatrix(risks: { id: string; probability: string; impact: string }[]): string[][][] {
  const grid: string[][][] = [0, 1, 2].map(() => [0, 1, 2].map(() => []));
  for (const r of risks) grid[2 - LEVEL_ORDER.indexOf(r.impact)]![LEVEL_ORDER.indexOf(r.probability)]!.push(r.id);
  return grid;
}

export interface BaselineDiff { object: string; baseStart: string; baseEnd: string; start: string; end: string; shiftDays: number }
const dayDiff = (a: string, b: string) => Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / 86400000);
export function compareBaseline(b: Baseline, current: { id: string; start: string; end: string }[]): BaselineDiff[] {
  return current.filter((c) => b.dates[c.id]).map((c) => ({ object: c.id, baseStart: b.dates[c.id]![0], baseEnd: b.dates[c.id]![1], start: c.start, end: c.end, shiftDays: dayDiff(b.dates[c.id]![1], c.end) }))
    .sort((x, y) => Math.abs(y.shiftDays) - Math.abs(x.shiftDays) || x.object.localeCompare(y.object));
}

export interface Costs {
  scope: string;
  /** budget lines (non-personnel): plan budget, baseline budget, actual */
  planned: number; baseline: number; actual: number; committed: number;
  /** personnel costs from the assignments: rate × planned, actual and remaining hours */
  staffPlan: number; staffActual: number; staffRemaining: number;
  /** remaining costs of lines and personnel */
  remaining: number;
  expected: number; variance: number; material: number; external: number; other: number;
}
/**
 * The one cost calculation. Personnel costs come only from assignments, budget lines are non-personnel costs, so nothing is counted twice.
 * Expected total = actual + committed + remaining of the lines + actual and remaining personnel costs; variance = plan budget − expected.
 */
export function costsOf(data: ProjectData): Costs[] {
  const m = data.rel?.mgmt, blocks = data.rel?.blocks ?? [], blockOf = data.rel?.blockOf ?? {};
  const lines = m?.budget ?? [], rate = new Map((m?.resources ?? []).map((r) => [r.id, r.rate]));
  const r2 = (n: number) => Math.round(n * 100) / 100;
  const sum = (scope: string, bs: BudgetLine[], as: Assignment[]): Costs => {
    const c: Costs = { scope, planned: 0, baseline: 0, actual: 0, committed: 0, staffPlan: 0, staffActual: 0, staffRemaining: 0, remaining: 0, expected: 0, variance: 0, material: 0, external: 0, other: 0 };
    for (const b of bs) {
      const committed = b.committed ?? 0, remaining = b.remaining ?? Math.max(0, b.planned - b.actual - committed), expected = b.actual + committed + remaining;
      c.planned += b.planned; c.baseline += b.baseline ?? b.planned; c.actual += b.actual; c.committed += committed; c.remaining += remaining; c.expected += expected;
      c[b.kind === 'Material' ? 'material' : b.kind === 'Extern' ? 'external' : 'other'] += expected;
    }
    for (const a of as) {
      const price = rate.get(a.resource) ?? 0, done = price * (a.actual ?? 0), open = price * remainingHours(a);
      c.staffPlan += price * a.hours; c.staffActual += done; c.staffRemaining += open; c.remaining += open; c.expected += done + open;
    }
    c.variance = c.planned - c.expected;
    for (const k of Object.keys(c) as (keyof Costs)[]) if (k !== 'scope') (c[k] as number) = r2(c[k] as number);
    return c;
  };
  const all = m?.assignments ?? [];
  const out = [sum('Projekt', lines, all)];
  for (const block of blocks) {
    const inside = new Set([block.id]);
    for (let grew = true; grew;) { grew = false; for (const b of blocks) if (b.parent && inside.has(b.parent) && !inside.has(b.id)) { inside.add(b.id); grew = true; } }
    const has = (o: string | undefined) => o !== undefined && inside.has(blockOf[o] ?? '');
    const bs = lines.filter((l) => (l.block && inside.has(l.block)) || has(l.object)), as = all.filter((a) => has(a.object));
    if (bs.length || as.length) out.push(sum('Themenblock ' + block.name, bs, as));
  }
  for (const o of [...new Set([...lines.flatMap((l) => (l.object ? [l.object] : [])), ...all.map((a) => a.object)])]) out.push(sum('Objekt ' + o, lines.filter((l) => l.object === o), all.filter((a) => a.object === o)));
  return out;
}
/** Project totals, the same numbers as the first row of `costsOf`. */
export const budgetOf = (data: ProjectData): Costs => costsOf(data)[0]!;
export const remainingHours = (a: Assignment) => a.remaining ?? Math.max(0, a.hours - (a.actual ?? 0));

// ---------- master workbook ----------
export const MGMT_SHEETS: Record<string, string[]> = {
  'Teams': ['Team-ID', 'Name', 'Mitglieder'],
  'Delegationsprofile': ['Profil-ID', 'Name', 'Feldmodi (JSON)'],
  'Ressourcen': ['Ressourcen-ID', 'Name', 'Kapazität (Stunden)', 'Satz je Stunde'],
  'Zuordnung': ['Objekt-ID', 'Ressourcen-ID', 'Stunden'],
  'Budget': ['Budget-ID', 'Position', 'Plan', 'Ist'],
  'Abwesenheiten': ['Ressourcen-ID', 'Von', 'Bis', 'Grund'],
  'Baselines': ['Baseline-ID', 'Name', 'Zeitpunkt', 'Objekt-ID', 'Start', 'Ende'],
  'Agil-Kennzahlen': ['Einstellung', 'Wert'],
  'Sprint-Kapazität': ['Sprint-ID', 'Kapazität (Punkte)'],
};
export const MGMT_TAIL: Record<string, string[]> = {
  'Ressourcen': ['Stunden je Arbeitstag', 'Arbeitstage'],
  'Zuordnung': ['Ist-Stunden', 'Reststunden'],
  'Budget': ['Baseline', 'Obligo', 'Erwarteter Rest', 'Kostenart', 'Objekt-ID', 'Themenblock-ID'],
};
const s = (n: number) => String(n);
const o = (n: number | undefined) => (n === undefined ? '' : String(n));
/** Strict reading: an invalid text becomes NaN and is rejected by the validation; it never turns into 0. */
const strict = (v: string | undefined) => { const t = String(v ?? '').trim(); return /^\d+([.,]\d+)?([eE][+-]?\d+)?$/.test(t) ? Number(t.replace(',', '.')) : NaN; };
const n = (v: string | undefined) => (v === undefined || v.trim() === '' ? undefined : strict(v));
const defined = <T extends object>(x: T): T => Object.fromEntries(Object.entries(x).filter(([, v]) => v !== undefined && v !== '')) as T;
export function managementSheets(data: ProjectData): Record<string, string[][]> {
  const m = data.rel?.mgmt, out: Record<string, string[][]> = {};
  if (!m) return out;
  const put = (name: string, rows: string[][]) => { if (rows.length) out[name] = [[...MGMT_SHEETS[name]!, ...(MGMT_TAIL[name] ?? [])], ...rows]; };
  put('Teams', (m.teams ?? []).map((t) => [t.id, t.name, t.members]));
  put('Delegationsprofile', (m.profiles ?? []).map((p) => [p.id, p.name, JSON.stringify(p.modes)]));
  put('Ressourcen', (m.resources ?? []).map((r) => [r.id, r.name, s(r.capacity), s(r.rate), o(r.perDay), r.days ?? '']));
  put('Abwesenheiten', (m.absences ?? []).map((a) => [a.resource, a.from, a.to, a.reason ?? '']));
  put('Zuordnung', (m.assignments ?? []).map((a) => [a.object, a.resource, s(a.hours), o(a.actual), o(a.remaining)]));
  put('Budget', (m.budget ?? []).map((b) => [b.id, b.name, s(b.planned), s(b.actual), o(b.baseline), o(b.committed), o(b.remaining), b.kind ?? '', b.object ?? '', b.block ?? '']));
  put('Baselines', (m.baselines ?? []).flatMap((b) => Object.entries(b.dates).map(([o, d]) => [b.id, b.name, b.at, o, d[0], d[1]])));
  const a = m.agile;
  if (a) {
    put('Agil-Kennzahlen', [...(a.pointsCol !== undefined ? [['Punktefeld', data.headers[a.pointsCol] ?? '']] : []), ...(a.owner ? [['Product Owner', a.owner]] : []), ...(a.master ? [['Scrum Master', a.master]] : [])]);
    put('Sprint-Kapazität', Object.entries(a.capacity).map(([id, c]) => [id, s(c)]));
  }
  return out;
}
/** Reads the management sheets. `headers` maps the point field name back to its column. */
export function managementFromSheets(body: (sheet: string) => string[][], headers: string[]): Management {
  const m: Management = {};
  const t = body('Teams'); if (t.length) m.teams = t.map(([id, name, members]) => ({ id: id!, name: name!, members: members ?? '' }));
  const p = body('Delegationsprofile'); if (p.length) m.profiles = p.map(([id, name, modes]) => ({ id: id!, name: name!, modes: JSON.parse(modes!) as Record<string, Mode> }));
  const r = body('Ressourcen'); if (r.length) m.resources = r.map(([id, name, capacity, rate, perDay, days]) => defined({ id: id!, name: name!, capacity: strict(capacity), rate: strict(rate), perDay: n(perDay), days }));
  const ab = body('Abwesenheiten'); if (ab.length) m.absences = ab.map(([resource, from, to, reason]) => defined({ resource: resource!, from: from!, to: to!, reason }));
  const z = body('Zuordnung'); if (z.length) m.assignments = z.map(([object, resource, hours, actual, remaining]) => defined({ object: object!, resource: resource!, hours: strict(hours), actual: n(actual), remaining: n(remaining) }));
  const b = body('Budget'); if (b.length) m.budget = b.map(([id, name, planned, actual, baseline, committed, remaining, kind, object, block]) => defined({ id: id!, name: name!, planned: strict(planned), actual: strict(actual), baseline: n(baseline), committed: n(committed), remaining: n(remaining), kind, object, block }));
  const bl = body('Baselines');
  if (bl.length) {
    const map = new Map<string, Baseline>();
    for (const [id, name, at, object, start, end] of bl) { const x = map.get(id!) ?? { id: id!, name: name!, at: at!, dates: {} }; x.dates[object!] = [start!, end!]; map.set(id!, x); }
    m.baselines = [...map.values()];
  }
  const set = Object.fromEntries(body('Agil-Kennzahlen').map(([k, v]) => [k, v ?? '']));
  const cap = body('Sprint-Kapazität');
  if (Object.keys(set).length || cap.length) {
    const col = headers.indexOf(set['Punktefeld'] ?? '');
    m.agile = { capacity: Object.fromEntries(cap.map(([id, c]) => [id!, strict(c)])), ...(col >= 0 ? { pointsCol: col } : {}), ...(set['Product Owner'] ? { owner: set['Product Owner'] } : {}), ...(set['Scrum Master'] ? { master: set['Scrum Master'] } : {}) };
  }
  return m;
}
/** Findings (text) for the contract check; `rows(sheet)` gives records by header. */
export function managementProblems(rows: (sheet: string) => Record<string, string>[], objects: Set<string>, sprints: Set<string>): { sheet: string; code: string; message: string }[] {
  const out: { sheet: string; code: string; message: string }[] = [];
  const bad = (sheet: string, code: string, message: string) => out.push({ sheet, code, message });
  const check = (sheet: string, required: string[], optional: string[] = []) => {
    for (const r of rows(sheet)) for (const col of [...required, ...optional]) {
      const v = String(r[col] ?? '').trim();
      if (v === '' ? required.includes(col) : !(strict(v) <= MGMT_LIMITS.number)) bad(sheet, 'mgmt-number', v === '' ? `${col} fehlt.` : `${col} „${v}“ ist keine Zahl ≥ 0.`);
    }
  };
  check('Ressourcen', ['Kapazität (Stunden)', 'Satz je Stunde'], ['Stunden je Arbeitstag']);
  check('Zuordnung', ['Stunden'], ['Ist-Stunden', 'Reststunden']);
  check('Budget', ['Plan', 'Ist'], ['Baseline', 'Obligo', 'Erwarteter Rest']);
  check('Sprint-Kapazität', ['Kapazität (Punkte)']);
  const rids = new Set(rows('Ressourcen').map((r) => r['Ressourcen-ID']!));
  for (const a of rows('Zuordnung')) {
    if (!objects.has(a['Objekt-ID']!)) bad('Zuordnung', 'mgmt-object', `Objekt ${a['Objekt-ID']} gibt es nicht.`);
    if (!rids.has(a['Ressourcen-ID']!)) bad('Zuordnung', 'mgmt-resource', `Ressource ${a['Ressourcen-ID']} gibt es nicht.`);
  }
  for (const b of rows('Baselines')) {
    if (!objects.has(b['Objekt-ID']!)) bad('Baselines', 'mgmt-object', `Baseline ${b['Baseline-ID']}: Objekt ${b['Objekt-ID']} gibt es nicht.`);
    if (!date(b['Start']) || !date(b['Ende']) || b['Start']! > b['Ende']!) bad('Baselines', 'mgmt-date', `Baseline ${b['Baseline-ID']}: Datum für ${b['Objekt-ID']} ungültig.`);
  }
  for (const c of rows('Sprint-Kapazität')) if (!sprints.has(c['Sprint-ID']!)) bad('Sprint-Kapazität', 'mgmt-sprint', `Sprint ${c['Sprint-ID']} gibt es nicht.`);
  for (const p of rows('Delegationsprofile')) { try { const v = JSON.parse(p['Feldmodi (JSON)']!); if (!v || typeof v !== 'object' || Array.isArray(v) || Object.values(v).some((x) => !['omit', 'read', 'write'].includes(x as string))) throw 0; } catch { bad('Delegationsprofile', 'mgmt-modes', `Profil ${p['Profil-ID']}: Feldmodi sind kein JSON mit omit, read oder write.`); } }
  return out;
}
