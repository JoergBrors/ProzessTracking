// V2 phase E: hierarchy (work breakdown structure, "Themenblöcke") and dependencies between objects. Pure domain code.
// Objects are referenced by their object id (the ID column); object ids are never changed after creation, so references stay valid.
import { validateTracking, type Tracking } from './tracking.js';
import { validateManagement, type Management } from './management.js';
import { LINK_TYPES } from './contract.js';

export interface Block { id: string; name: string; parent?: string }
export interface Link { from: string; to: string; type: string; lag: number }
/** How dates are planned: project start, which columns hold the duration and the date, the working calendar. */
export interface PlanConfig {
  start: string;
  /** Column with the duration in working days (empty = default duration). 0 makes an object a milestone. */
  durationCol: number | null;
  /** Column with a date: "not before" for tasks, the fixed date for milestones. */
  dateCol: number | null;
  defaultDays: number;
  /** Deadline rules ("N days before a date") count working days of this calendar instead of calendar days. */
  deadlineWorkdays?: boolean;
  /** 1 = Monday … 7 = Sunday */
  workdays: number[];
  holidays: string[];
}
export const defaultPlan = (start: string): PlanConfig => ({ start, durationCol: null, dateCol: null, defaultDays: 1, workdays: [1, 2, 3, 4, 5], holidays: [] });

/** Scrum: time-boxed sprints; an object belongs to at most one sprint, objects without one form the backlog. */
export interface Sprint { id: string; goal: string; start: string; end: string }
/** Kanban: columns are the values of one status column; a column may have a WIP limit and may count as done. */
export const LANE_KINDS = ['wartend', 'aktiv', 'blockiert'] as const;
/** `kind` says what the column means for the flow figures; `done` marks the finished columns. Without `kind` the first column waits, the others are active. */
export interface BoardColumn { name: string; wip?: number; done?: boolean; kind?: (typeof LANE_KINDS)[number] }
/** One recorded change of a board status; written by the repository, never shortened. */
export interface StatusEvent { object: string; col: number; before: string; after: string; at: string; id?: string; revision?: number; source?: string }
export interface Board { statusCol: number; columns: BoardColumn[] }
export interface Agile { sprints: Sprint[]; sprintOf: Record<string, string>; board?: Board }
export const emptyAgile = (): Agile => ({ sprints: [], sprintOf: {} });
export const AGILE_LIMITS = { sprints: 200, columns: 20, wip: 999, text: 200 };

/** Report sections an audience can receive. */
export const SECTIONS = ['Kennzahlen', 'Objekte', 'Termine', 'Meilensteine', 'Sprints', 'Board', 'Risiken'] as const;
export type Section = typeof SECTIONS[number];
/**
 * An audience (addressee profile): which sections and which fields an Excel report contains, and for which topic block.
 * This limits the content of a generated file (data minimization); it is not an access control.
 */
export interface Audience { id: string; name: string; sections: Section[]; /** Columns shown in the report; the object id and name are always included. */ fields: number[]; block?: string }
export const LEVELS = ['Niedrig', 'Mittel', 'Hoch'] as const;
export interface Risk { id: string; risk: string; probability: string; impact: string; measure: string; owner: string }
export const REPORT_LIMITS = { audiences: 50, risks: 500, text: 300 };

export interface Relations {
  v: 1;
  audiences?: Audience[];
  risks?: Risk[];
  /** Phases L–O: teams, delegation profiles, resources, budget, baselines, agile settings. */
  mgmt?: Management;
  plan?: PlanConfig;
  agile?: Agile;
  /** Actual dates, forecast inputs and project milestones. */
  tracking?: Tracking;
  statusLog?: StatusEvent[];
  blocks: Block[];
  /** Object id to block id. An object is in at most one block. */
  blockOf: Record<string, string>;
  links: Link[];
}
export const emptyRelations = (): Relations => ({ v: 1, blocks: [], blockOf: {}, links: [] });
export const REL_LIMITS = { blocks: 1000, links: 20000, depth: 10, name: 120, lag: 3650 };

const isId = (s: unknown) => typeof s === 'string' && /^[A-Za-z0-9_-]{1,40}$/.test(s);

/** True if the links contain a cycle (Kahn's algorithm, linear time, no recursion). */
export function hasCycle(links: { from: string; to: string }[]): boolean {
  const next = new Map<string, string[]>(), indegree = new Map<string, number>();
  for (const l of links) {
    (next.get(l.from) ?? next.set(l.from, []).get(l.from)!).push(l.to);
    indegree.set(l.to, (indegree.get(l.to) ?? 0) + 1);
    if (!indegree.has(l.from)) indegree.set(l.from, 0);
  }
  const ready = [...indegree].filter(([, d]) => d === 0).map(([n]) => n);
  let done = 0;
  while (ready.length) {
    const n = ready.pop()!;
    done++;
    for (const m of next.get(n) ?? []) { const d = indegree.get(m)! - 1; indegree.set(m, d); if (d === 0) ready.push(m); }
  }
  return done < indegree.size;
}

/** True if adding the edge from → to would close a cycle (to already reaches from). */
export function wouldCycle(links: { from: string; to: string }[], from: string, to: string): boolean {
  if (from === to) return true;
  const next = new Map<string, string[]>();
  for (const l of links) next.set(l.from, [...(next.get(l.from) ?? []), l.to]);
  const seen = new Set<string>();
  const stack = [to];
  while (stack.length) {
    const n = stack.pop()!;
    if (n === from) return true;
    if (seen.has(n)) continue;
    seen.add(n);
    stack.push(...(next.get(n) ?? []));
  }
  return false;
}

/** Depth of a block (top level = 1). */
export function depthOf(blocks: Block[], id: string): number {
  let d = 0;
  for (let b = blocks.find((x) => x.id === id); b && d <= REL_LIMITS.depth + 1; b = b.parent ? blocks.find((x) => x.id === b!.parent) : undefined) d++;
  return d;
}

/** Throws an Error with a readable message for the first problem; `objectIds` are the ids of all objects of the project. */
export function validateRelations(input: unknown, objectIds: Iterable<string>, columns?: number): Relations {
  const r = input as Relations;
  const fail = (m: string): never => { throw new Error('Ungültige Struktur: ' + m); };
  if (!r || r.v !== 1 || !Array.isArray(r.blocks) || !Array.isArray(r.links) || !r.blockOf || typeof r.blockOf !== 'object' || Array.isArray(r.blockOf)) return fail('Format');
  if (r.blocks.length > REL_LIMITS.blocks || r.links.length > REL_LIMITS.links) fail('zu viele Einträge');
  const known = new Set(objectIds);
  if (r.plan !== undefined) validatePlan(r.plan, columns);
  if (r.agile !== undefined) validateAgile(r.agile, known, columns);
  if (r.audiences !== undefined || r.risks !== undefined) validateReporting(r, columns);
  if (r.mgmt !== undefined) validateManagement(r.mgmt, known, columns, new Set((r.agile?.sprints ?? []).map((s) => s.id)));
  if (r.statusLog !== undefined && (!Array.isArray(r.statusLog) || r.statusLog.some((e) => !e || !Number.isInteger(e.col) || [e.object, e.before, e.after, e.at].some((x) => typeof x !== 'string')))) fail('Statusereignisse');
  if (r.tracking !== undefined) validateTracking(r.tracking, known, new Set(r.blocks.map((b) => b?.id)));
  const ids = new Set<string>();
  for (const b of r.blocks) {
    if (!b || !isId(b.id) || typeof b.name !== 'string' || !b.name.trim() || b.name.length > REL_LIMITS.name || (b.parent !== undefined && !isId(b.parent))) fail('Themenblock');
    if (ids.has(b.id)) fail(`Themenblock ${b.id} kommt mehrfach vor`);
    ids.add(b.id);
  }
  for (const b of r.blocks) {
    if (b.parent !== undefined && !ids.has(b.parent)) fail(`Themenblock „${b.name}“: Obergruppe gibt es nicht`);
    if (depthOf(r.blocks, b.id) > REL_LIMITS.depth) fail(`Themenblock „${b.name}“: zu tief verschachtelt oder zyklisch (höchstens ${REL_LIMITS.depth} Ebenen)`);
  }
  for (const [obj, block] of Object.entries(r.blockOf)) {
    if (!known.has(obj)) fail(`Objekt ${obj} gibt es nicht`);
    if (!ids.has(block as string)) fail(`Objekt ${obj}: Themenblock ${block} gibt es nicht`);
  }
  for (const line of r.mgmt?.budget ?? []) {
    if (line.block !== undefined && !ids.has(line.block)) fail(`Budgetposition ${line.id}: Themenblock ${line.block} gibt es nicht`);
    if (line.block !== undefined && line.object !== undefined) {
      let at: string | undefined = r.blockOf[line.object];
      while (at && at !== line.block) at = r.blocks.find((b) => b.id === at)?.parent;
      if (!at) fail(`Budgetposition ${line.id}: Objekt ${line.object} gehört nicht zum Themenblock ${line.block}`);
    }
  }
  const seen = new Set<string>();
  const accepted: Link[] = [];
  for (const l of r.links) {
    if (!l || typeof l.from !== 'string' || typeof l.to !== 'string') fail('Abhängigkeit');
    if (!known.has(l.from) || !known.has(l.to)) fail(`Abhängigkeit ${l.from} → ${l.to}: Objekt gibt es nicht`);
    if (!LINK_TYPES.includes(l.type)) fail(`Abhängigkeit ${l.from} → ${l.to}: Typ „${l.type}“ unbekannt`);
    if (!Number.isInteger(l.lag) || Math.abs(l.lag) > REL_LIMITS.lag) fail(`Abhängigkeit ${l.from} → ${l.to}: Versatz muss eine ganze Zahl bis ${REL_LIMITS.lag} sein`);
    const key = l.from + '>' + l.to;
    if (seen.has(key)) fail(`Abhängigkeit ${l.from} → ${l.to} kommt mehrfach vor`);
    seen.add(key);
    accepted.push(l);
  }
  // acyclic: one linear pass; only if there is a cycle, search the first link that closes it (same message as before)
  if (hasCycle(accepted)) {
    let lo = 1, hi = accepted.length; // smallest prefix that contains a cycle
    while (lo < hi) { const mid = (lo + hi) >> 1; if (hasCycle(accepted.slice(0, mid))) hi = mid; else lo = mid + 1; }
    const l = accepted[lo - 1]!;
    fail(`Abhängigkeit ${l.from} → ${l.to} erzeugt einen Zyklus`);
  }
  return r;
}

function validateReporting(r: Relations, columns?: number): void {
  const fail = (m: string): never => { throw new Error('Ungültige Berichtseinstellung: ' + m); };
  const audiences = r.audiences ?? [], risks = r.risks ?? [];
  if (!Array.isArray(audiences) || !Array.isArray(risks) || audiences.length > REPORT_LIMITS.audiences || risks.length > REPORT_LIMITS.risks) fail('Format oder zu viele Einträge');
  const blocks = new Set(r.blocks.map((b) => b.id)), ids = new Set<string>(), names = new Set<string>();
  for (const a of audiences) {
    if (!a || !isId(a.id) || typeof a.name !== 'string' || !a.name.trim() || a.name.length > 80) fail('Profil');
    if (ids.has(a.id) || names.has(a.name.trim())) fail(`Profil „${a.name}“ kommt mehrfach vor`);
    ids.add(a.id); names.add(a.name.trim());
    if (!Array.isArray(a.sections) || a.sections.some((s) => !(SECTIONS as readonly string[]).includes(s)) || new Set(a.sections).size !== a.sections.length) fail(`Profil „${a.name}“: Ansichten`);
    if (!Array.isArray(a.fields) || a.fields.length > 250 || a.fields.some((c) => !Number.isInteger(c) || c < 0 || (columns !== undefined && c >= columns)) || new Set(a.fields).size !== a.fields.length) fail(`Profil „${a.name}“: Felder`);
    if (a.block !== undefined && !blocks.has(a.block)) fail(`Profil „${a.name}“: Themenblock gibt es nicht`);
  }
  const rid = new Set<string>();
  for (const k of risks) {
    if (!k || !isId(k.id) || typeof k.risk !== 'string' || !k.risk.trim() || ![k.risk, k.measure, k.owner].every((t) => typeof t === 'string' && t.length <= REPORT_LIMITS.text)) fail('Risiko');
    if (!(LEVELS as readonly string[]).includes(k.probability) || !(LEVELS as readonly string[]).includes(k.impact)) fail(`Risiko ${k.id}: Wahrscheinlichkeit und Auswirkung sind Niedrig, Mittel oder Hoch`);
    if (rid.has(k.id)) fail(`Risiko ${k.id} kommt mehrfach vor`);
    rid.add(k.id);
  }
}

function validateAgile(a: Agile, objects: Set<string>, columns?: number): void {
  const fail = (m: string): never => { throw new Error('Ungültige Agil-Einstellung: ' + m); };
  const date = (s: unknown) => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s + 'T00:00:00Z')) && new Date(Date.parse(s + 'T00:00:00Z')).toISOString().slice(0, 10) === s;
  if (!a || !Array.isArray(a.sprints) || !a.sprintOf || typeof a.sprintOf !== 'object' || Array.isArray(a.sprintOf)) return fail('Format');
  if (a.sprints.length > AGILE_LIMITS.sprints) fail('zu viele Sprints');
  const ids = new Set<string>();
  for (const s of a.sprints) {
    if (!s || !isId(s.id) || typeof s.goal !== 'string' || s.goal.length > AGILE_LIMITS.text) fail('Sprint');
    if (!date(s.start) || !date(s.end)) fail(`Sprint ${s.id}: Start und Ende müssen Daten (JJJJ-MM-TT) sein`);
    if (s.end < s.start) fail(`Sprint ${s.id}: Ende liegt vor dem Start`);
    if (ids.has(s.id)) fail(`Sprint ${s.id} kommt mehrfach vor`);
    ids.add(s.id);
  }
  const sorted = [...a.sprints].sort((x, y) => x.start.localeCompare(y.start));
  for (let i = 1; i < sorted.length; i++) if (sorted[i]!.start <= sorted[i - 1]!.end) fail(`Sprint ${sorted[i - 1]!.id} und ${sorted[i]!.id} überlappen sich`);
  for (const [o, s] of Object.entries(a.sprintOf)) {
    if (!objects.has(o)) fail(`Objekt ${o} gibt es nicht`);
    if (!ids.has(s as string)) fail(`Objekt ${o}: Sprint ${s} gibt es nicht`);
  }
  const b = a.board;
  if (b === undefined) return;
  if (!b || !Number.isInteger(b.statusCol) || b.statusCol < 0 || (columns !== undefined && b.statusCol >= columns) || !Array.isArray(b.columns)) fail('Statusspalte');
  if (!b.columns.length || b.columns.length > AGILE_LIMITS.columns) fail(`1 bis ${AGILE_LIMITS.columns} Spalten`);
  const names = new Set<string>();
  for (const c of b.columns) {
    if (!c || typeof c.name !== 'string' || !c.name.trim() || c.name.length > 60) fail('Spaltenname');
    if (names.has(c.name)) fail(`Spalte „${c.name}“ kommt mehrfach vor`);
    names.add(c.name);
    if (c.kind !== undefined && !LANE_KINDS.includes(c.kind)) fail(`Spalte „${c.name}“: Art unbekannt`);
    if (c.wip !== undefined && (!Number.isInteger(c.wip) || c.wip < 1 || c.wip > AGILE_LIMITS.wip)) fail(`Spalte „${c.name}“: WIP-Limit 1 bis ${AGILE_LIMITS.wip}`);
    if (c.done !== undefined && typeof c.done !== 'boolean') fail('Fertig-Markierung');
  }
}

function validatePlan(p: PlanConfig, columns?: number): void {
  const fail = (m: string): never => { throw new Error('Ungültige Terminplanung: ' + m); };
  const date = (s: unknown) => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s + 'T00:00:00Z')) && new Date(Date.parse(s + 'T00:00:00Z')).toISOString().slice(0, 10) === s;
  const col = (c: unknown) => c === null || (Number.isInteger(c) && (c as number) >= 0 && (columns === undefined || (c as number) < columns));
  if (!p || !date(p.start)) fail('Projektstart ist kein gültiges Datum (JJJJ-MM-TT)');
  if (!col(p.durationCol) || !col(p.dateCol)) fail('Spalte');
  if (!Number.isInteger(p.defaultDays) || p.defaultDays < 0 || p.defaultDays > 3650) fail('Standarddauer 0 bis 3650 Arbeitstage');
  if (!Array.isArray(p.workdays) || !p.workdays.length || p.workdays.some((d) => !Number.isInteger(d) || d < 1 || d > 7) || new Set(p.workdays).size !== p.workdays.length) fail('Arbeitstage');
  if (!Array.isArray(p.holidays) || p.holidays.length > 500 || p.holidays.some((d) => !date(d)) || new Set(p.holidays).size !== p.holidays.length) fail('Feiertage (JJJJ-MM-TT, keine Doppelten, höchstens 500)');
}

/** Outline numbers in the order of `blocks`: "1", "1.1", "2" …; objects get no number. */
export function outline(blocks: Block[]): Map<string, string> {
  const out = new Map<string, string>();
  const walk = (parent: string | undefined, prefix: string) => {
    blocks.filter((b) => b.parent === parent).forEach((b, i) => { const n = prefix ? `${prefix}.${i + 1}` : String(i + 1); out.set(b.id, n); walk(b.id, n); });
  };
  walk(undefined, '');
  return out;
}

/** All blocks below `id` (not including it). */
export function descendants(blocks: Block[], id: string): string[] {
  const out: string[] = [];
  const walk = (p: string) => blocks.filter((b) => b.parent === p).forEach((b) => { out.push(b.id); walk(b.id); });
  walk(id);
  return out;
}

/** Objects in a block, including those in sub-blocks. */
export function objectsIn(r: Relations, id: string): string[] {
  const set = new Set([id, ...descendants(r.blocks, id)]);
  return Object.entries(r.blockOf).filter(([, b]) => set.has(b)).map(([o]) => o);
}

/** Removes a block; its sub-blocks move up one level and its objects become unassigned. */
export function removeBlock(r: Relations, id: string): Relations {
  const gone = r.blocks.find((b) => b.id === id);
  if (!gone) return r;
  return {
    ...r,
    blocks: r.blocks.filter((b) => b.id !== id).map((b) => (b.parent === id ? (gone.parent ? { ...b, parent: gone.parent } : { id: b.id, name: b.name }) : b)),
    blockOf: Object.fromEntries(Object.entries(r.blockOf).filter(([, b]) => b !== id)),
  };
}
