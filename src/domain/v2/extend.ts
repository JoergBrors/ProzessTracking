// Project Builder (epic #19): adds work packages, dependencies and resources to an existing project. Only adds, never removes or
// overwrites values. Pure domain code.
import type { ProjectData } from '../model.js';
import { addColumn, addObject, applyRules, hasConditionalCycle, layoutFields } from '../schema-ops.js';
import { validate } from '../validate.js';
import { recomputeRow, withDefaults } from './definitions.js';
import { addAgile, addDefinitions, addLayout, changeDefinitions } from './extend-setup.js';
import { gateFrom, gateText } from './gates.js';
import { COST_KINDS } from './management.js';
import { validDate } from './schedule.js';
import { emptyTracking } from './tracking.js';
import { emptyRelations, hasCycle, REL_LIMITS, type Relations } from './relations.js';

export interface ExtensionLine { kind: 'Feld' | 'Regel' | 'Arbeitspaket' | 'Vorgänger' | 'Ressource' | 'Zuordnung' | 'Quelle' | 'Meilenstein' | 'Kosten' | 'Feldtyp' | 'Layout' | 'Board' | 'Sprint' | 'Hinweis'; object: string; text: string }
export const EXTEND_LIMITS = { tasks: 200, assignments: 500 };
const fail = (m: string): never => { throw new Error('Erweiterung: ' + m); };
const text = (v: unknown, name: string, max: number): string => (typeof v === 'string' && v.trim() && v.length <= max ? v.trim() : fail(`${name} fehlt oder ist länger als ${max} Zeichen`));
const array = (v: unknown, name: string, max: number): any[] => (v === undefined ? [] : Array.isArray(v) && v.length <= max ? v : fail(`${name}: höchstens ${max} Einträge`));
function only(o: unknown, keys: string[], name: string) {
  if (!o || typeof o !== 'object' || Array.isArray(o)) fail(name + ': Format');
  for (const k of Object.keys(o as object)) if (!keys.includes(k)) fail(`${name}: unbekannte Angabe ${k}`);
}

/** Assigns resources by name; unknown names are created without capacity, rate or hours (nothing is known about them). */
export function assignResources(rel: Relations, object: string, names: unknown, lines: ExtensionLine[] = []): string[] {
  const wanted = array(names, 'Ressourcen', 20).map((n) => text(n, 'Name der Ressource', 200));
  if (!wanted.length) return [];
  const mgmt = (rel.mgmt ??= {}), resources = (mgmt.resources ??= []), assignments = (mgmt.assignments ??= []);
  return wanted.map((name) => {
    let r = resources.find((x) => x.name.toLocaleLowerCase('de-DE') === name.toLocaleLowerCase('de-DE'));
    if (!r) {
      let n = resources.length + 1;
      while (resources.some((x) => x.id === 'RS' + n)) n++;
      resources.push(r = { id: 'RS' + n, name, capacity: 0, rate: 0 });
      lines.push({ kind: 'Ressource', object: '', text: `${name} neu angelegt (Kapazität und Satz offen)` });
    }
    if (!assignments.some((a) => a.object === object && a.resource === r!.id)) {
      assignments.push({ object, resource: r.id, hours: 0 });
      lines.push({ kind: 'Zuordnung', object, text: r.name });
    }
    return r.name;
  });
}

const german = (iso: string) => iso.split('-').reverse().join('.');
/** Milestones need a stated date and cost lines a stated amount; neither is made up here. `resolve` turns a key or id into an object id. */
export function addPlanning(rel: Relations, input: { milestones?: unknown; costs?: unknown }, resolve: (v: unknown) => string, today: string, lines: ExtensionLine[] = []) {
  for (const m of array(input.milestones, 'Meilensteine', 100)) {
    only(m, ['name', 'due', 'tasks'], 'Meilenstein');
    const name = text(m.name, 'Meilenstein', 200), due = String(m.due ?? '');
    if (!validDate(due)) fail(`Meilenstein ${name}: Datum als JJJJ-MM-TT; ohne genannten Termin ein Arbeitspaket mit Dauer 0 anlegen`);
    const objects = array(m.tasks, 'Pakete des Meilensteins', 500).map(resolve);
    if (!objects.length) fail(`Meilenstein ${name}: mindestens ein Arbeitspaket`);
    const list = (rel.tracking ??= emptyTracking(today)).milestones;
    if (list.some((k) => k.name === name)) fail(`Meilenstein ${name} gibt es schon`);
    let n = list.length + 1;
    while (list.some((k) => k.id === 'M' + n)) n++;
    list.push({ id: 'M' + n, name, owner: '', due, baseline: due, objects, blocks: [], steps: [] });
    lines.push({ kind: 'Meilenstein', object: '', text: `${name} bis ${german(due)} (${objects.join(', ')})` });
  }
  for (const c of array(input.costs, 'Kosten', 200)) {
    only(c, ['name', 'planned', 'kind', 'task'], 'Kosten');
    const name = text(c.name, 'Kostenposition', 200);
    if (!(typeof c.planned === 'number' && c.planned >= 0 && c.planned <= 1e12)) fail(`${name}: Betrag fehlt oder ist ungültig`);
    if (c.kind !== undefined && !COST_KINDS.includes(c.kind)) fail(`${name}: Art ist ${COST_KINDS.join(', ')}`);
    const list = ((rel.mgmt ??= {}).budget ??= []);
    if (list.some((k) => k.name === name)) fail(`Kostenposition ${name} gibt es schon`);
    let n = list.length + 1;
    while (list.some((k) => k.id === 'K' + n)) n++;
    const object = c.task === undefined ? undefined : resolve(c.task);
    list.push({ id: 'K' + n, name, planned: c.planned, actual: 0, ...(c.kind ? { kind: c.kind } : {}), ...(object ? { object } : {}) });
    lines.push({ kind: 'Kosten', object: object ?? '', text: `${name}: ${c.planned.toLocaleString('de-DE')} geplant` });
  }
}

const DAYS = ['Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag', 'Sonntag'];
export const dayNames = (days: number[]) => days.map((d) => DAYS[d - 1]).join(', ');
/** Weekday numbers 1 = Monday … 7 = Sunday. */
export function weekdays(v: unknown): number[] {
  const days = Array.isArray(v) ? [...new Set(v)] as number[] : [];
  if (!days.length || days.some((d) => !Number.isInteger(d) || d < 1 || d > 7)) fail('Arbeitstage sind Zahlen von 1 (Montag) bis 7 (Sonntag)');
  return days.sort((a, b) => a - b);
}

/** Continues the numbering of the project's object ids (AP-026 → AP-027); without a common pattern N-001, N-002 … */
function numbering(used: Set<string>): () => string {
  const parts = [...used].map((id) => /^(.*?)(\d+)$/.exec(id));
  const same = parts.length && parts.every((p) => p && p[1] === parts[0]![1]);
  const prefix = same ? parts[0]![1]! : 'N-', width = same ? Math.max(...parts.map((p) => p![2]!.length)) : 3;
  let n = same ? Math.max(...parts.map((p) => Number(p![2]))) : 0;
  return () => { let id: string; do id = prefix + String(++n).padStart(width, '0'); while (used.has(id)); used.add(id); return id; };
}

/** A field that a new rule reads is shown before its step. Only the input layout changes; columns and values stay. */
function inputFirst(data: ProjectData, added: { step: number; source: number }[], lines: ExtensionLine[]): ProjectData {
  const items = layoutFields(data);
  let moved = false;
  for (const { step, source } of added) {
    if (data.steps.some((s) => s.col === source) || source === data.id || source === data.label) continue;
    const from = items.findIndex((x) => x.col === source), at = items.findIndex((x) => x.col === step);
    if (from < at && items[from]!.group === items[at]!.group) continue;
    const [item] = items.splice(from, 1);
    const target = items.findIndex((x) => x.col === step);
    items.splice(target, 0, { ...item!, group: items[target]!.group });
    lines.push({ kind: 'Layout', object: '', text: `${data.headers[source]} steht vor ${data.headers[step]}` });
    moved = true;
  }
  return moved ? { ...data, layout: items } : data;
}

export function extendProject(source: ProjectData, input: unknown, today: string): { data: ProjectData; lines: ExtensionLine[] } {
  only(input, ['tasks', 'assignments', 'links', 'milestones', 'costs', 'fields', 'rules', 'workdays', 'definitions', 'layout', 'board', 'sprints', 'definitionChanges', 'removeRules', 'sources'], 'Angaben');
  const x = input as { sources?: unknown; definitionChanges?: unknown; removeRules?: unknown; tasks?: unknown; assignments?: unknown; links?: unknown; milestones?: unknown; costs?: unknown; fields?: unknown; rules?: unknown; workdays?: unknown; definitions?: unknown; layout?: unknown; board?: unknown; sprints?: unknown };
  const tasks = array(x.tasks, 'Arbeitspakete', EXTEND_LIMITS.tasks), assignments = array(x.assignments, 'Zuordnungen', EXTEND_LIMITS.assignments);
  if (tasks.length && source.defs?.fields.some((f) => f.col === source.id && f.counter)) fail('Dieses Projekt vergibt Objekt-IDs aus einem Nummernkreis; neue Objekte bitte unter „Objekte“ anlegen.');
  let data = source;
  const rel: Relations = structuredClone(source.rel ?? emptyRelations());
  const lines: ExtensionLine[] = [];
  const read: { step: number; source: number }[] = [];
  for (const f of array(x.fields, 'Felder', 20)) {
    only(f, ['name', 'role'], 'Feld');
    const name = text(f.name, 'Feldname', 120);
    if (f.role !== 'data' && f.role !== 'step') fail(`${name}: Art ist data oder step`);
    data = addColumn({ ...data, rel: undefined }, name, f.role);
    lines.push({ kind: 'Feld', object: '', text: f.role === 'step' ? `${name} als Pflichtschritt: steht bei allen Objekten auf „Offen“ und senkt den Fortschritt` : `${name} als Datenfeld` });
  }
  data = addLayout(changeDefinitions(addDefinitions({ ...data, rel: undefined }, x.definitions, lines), x.definitionChanges, lines), x.layout, lines);
  // rules are removed before new ones are added, so that a rule can be replaced in one proposal
  for (const r of array(x.removeRules, 'Zu entfernende Regeln', 50)) {
    only(r, ['step', 'after', 'gateField'], 'Regel entfernen');
    const col = data.headers.indexOf(String(r.step)), step = data.steps.find((s) => s.col === col) ?? fail(`${String(r.step)} ist kein Prozessschritt`);
    const deps = array(r.after, 'Vorgängerschritte', 100).map(String);
    const kept = step.deps.filter((d) => !deps.includes(data.headers[d]!));
    const gates = (step.gates ?? []).filter((g) => data.headers[g.source] !== r.gateField);
    if (kept.length === step.deps.length && gates.length === (step.gates ?? []).length) fail(`${String(r.step)}: diese Regel gibt es nicht`);
    const said = [...step.deps.filter((d) => !kept.includes(d)).map((d) => 'nicht mehr nach ' + data.headers[d]), ...(step.gates ?? []).filter((g) => !gates.includes(g)).map((g) => 'entfällt: ' + gateText(data.headers, g))];
    data = { ...data, steps: data.steps.map((s) => (s === step ? { ...s, deps: kept, ...(gates.length ? { gates } : { gates: undefined }) } : s)) };
    lines.push({ kind: 'Regel', object: '', text: `${String(r.step)}: ${said.join(', ')}` });
  }
  const rules = array(x.rules, 'Regeln', 100);
  if (rules.length) {
    const col = (v: unknown) => { const i = data.headers.indexOf(String(v)); return i < 0 ? fail(`Feld ${String(v)} gibt es nicht`) : i; };
    const steps = structuredClone(data.steps);
    for (const r of rules) {
      only(r, ['step', 'required', 'after', 'gates'], 'Regel');
      const step = steps.find((s) => s.col === col(r.step)) ?? fail(`${String(r.step)} ist kein Prozessschritt`);
      const said: string[] = [];
      if (typeof r.required === 'boolean' && r.required !== step.required) { step.required = r.required; said.push(r.required ? 'Pflichtschritt' : 'kein Pflichtschritt mehr'); }
      for (const name of array(r.after, 'Vorgängerschritte', 50)) {
        const from = col(name);
        if (!steps.some((s) => s.col === from)) fail(`${String(name)} ist kein Prozessschritt`);
        if (!step.deps.includes(from)) { step.deps.push(from); said.push('erst nach ' + String(name)); }
      }
      for (const g of array(r.gates, 'Wertregeln', 20)) {
        const gate = gateFrom(data.headers, g, fail);
        for (const source of [gate.source, gate.compare, gate.whenDate]) if (source !== undefined && source !== null) read.push({ step: step.col, source });
        // the same condition on the same source with a deadline replaces the former deadline instead of adding a second one
        const former = (step.gates ??= []).findIndex((k) => k.source === gate.source && k.op === gate.op && k.whenDate === gate.whenDate && k.compare === gate.compare && k.expected === gate.expected);
        if (former >= 0) step.gates[former] = gate;
        else step.gates.push(gate);
        said.push(`${former >= 0 ? 'Frist geändert' : 'nur wenn'}: ${gateText(data.headers, gate)}`);
      }
      if (said.length) lines.push({ kind: 'Regel', object: '', text: `${String(r.step)}: ${said.join(', ')}` });
    }
    const applied = applyRules({ ...data, rel: undefined }, steps);
    if (hasConditionalCycle(applied.data)) fail('Die Regeln können sich gegenseitig blockieren');
    if (applied.conflicts) lines.push({ kind: 'Hinweis', object: '', text: `${applied.conflicts} vorhandene Werte verletzen die neuen Regeln; sie bleiben unverändert.` });
    data = applied.data;
  }
  // ids of deleted objects are never handed out again by a proposal
  const existing = new Set([...source.rows.map((r) => r[source.id]!.trim()), ...(source.trash ?? []).map((t) => t.id)]);
  const next = numbering(new Set(existing)), keys = new Map<string, string>();
  for (const t of tasks) {
    only(t, ['key', 'title', 'phase', 'days', 'dependsOn', 'resources'], 'Arbeitspaket');
    const key = text(t.key, 'Kennung', 40);
    if (keys.has(key) || existing.has(key)) fail(`Kennung ${key} ist schon vergeben`);
    keys.set(key, next());
  }
  const resolve = (v: unknown) => { const k = String(v).trim(); return keys.get(k) ?? (existing.has(k) ? k : fail(`Objekt ${k} gibt es nicht`)); };
  let linked = false;
  for (const t of tasks) {
    const id = keys.get(t.key.trim())!, title = text(t.title, 'Titel', 200);
    data = addObject({ ...data, rel: undefined }, id, title);
    const rows = data.rows.slice(), row = rows[rows.length - 1]!.slice();
    const notes: string[] = [];
    if (t.days !== undefined) {
      if (!(Number.isInteger(t.days) && t.days >= 0 && t.days <= 365)) fail(`${t.key}: Dauer sind 0 bis 365 ganze Arbeitstage`);
      const col = rel.plan?.durationCol;
      if (col === null || col === undefined) lines.push({ kind: 'Hinweis', object: id, text: 'Dauer nicht übernommen: Das Projekt hat kein Dauerfeld.' });
      else { row[col] = String(t.days); notes.push(`${t.days} AT`); }
    }
    rows[rows.length - 1] = recomputeRow(data.defs, withDefaults(data.defs, row));
    data = { ...data, rows };
    if (t.phase !== undefined) {
      const name = text(t.phase, 'Phase', REL_LIMITS.name);
      let block = rel.blocks.find((b) => b.name === name);
      if (!block) {
        let n = rel.blocks.length + 1;
        while (rel.blocks.some((b) => b.id === 'P' + n)) n++;
        rel.blocks.push(block = { id: 'P' + n, name });
      }
      rel.blockOf[id] = block.id;
      notes.unshift(name);
    }
    const after = [...new Set(array(t.dependsOn, 'Vorgänger', 50).map(resolve))];
    for (const from of after) { rel.links.push({ from, to: id, type: 'EA', lag: 0 }); linked = true; }
    if (after.length) notes.push('nach ' + after.join(', '));
    lines.push({ kind: 'Arbeitspaket', object: id, text: [title, ...notes].join(' · ') });
    assignResources(rel, id, t.resources, lines);
  }
  for (const a of assignments) {
    only(a, ['object', 'resources'], 'Zuordnung');
    assignResources(rel, resolve(a.object), a.resources, lines);
  }
  // further predecessors of objects that exist already; links are only added
  for (const l of array(x.links, 'Vorgänger', EXTEND_LIMITS.assignments)) {
    only(l, ['object', 'dependsOn'], 'Vorgänger');
    const to = resolve(l.object);
    const added = [...new Set(array(l.dependsOn, 'Vorgänger', 200).map(resolve))].filter((from) => !rel.links.some((k) => k.from === from && k.to === to));
    for (const from of added) { rel.links.push({ from, to, type: 'EA', lag: 0 }); linked = true; }
    if (added.length) lines.push({ kind: 'Vorgänger', object: to, text: 'zusätzlich nach ' + added.join(', ') });
  }
  addPlanning(rel, x, resolve, today, lines);
  if (x.workdays !== undefined) {
    const days = weekdays(x.workdays);
    if (!rel.plan) fail('Das Projekt hat noch keine Terminplanung; bitte zuerst unter „Termine“ anlegen.');
    if (rel.plan!.workdays.join() !== days.join()) { rel.plan!.workdays = days; lines.push({ kind: 'Regel', object: '', text: 'Arbeitstage: ' + dayNames(days) }); }
  }
  addAgile(data, rel, x, resolve, lines);
  if (linked && hasCycle(rel.links)) fail('Die Vorgänger bilden einen Kreis');
  const used = rel.blocks.length || rel.links.length || rel.mgmt || rel.tracking || source.rel;
  data = inputFirst(data, read, lines);
  const sources = array(x.sources, 'Quellen', 20).map((q) => {
    only(q, ['title', 'url'], 'Quelle');
    const url = text(q.url, 'Adresse', 500);
    if (!/^https:\/\/[^\s]+$/.test(url)) fail('Quelle: nur Adressen mit https');
    return `- ${text(q.title, 'Titel der Quelle', 200)}: ${url} (abgerufen laut Gespräch, vermerkt am ${today})`;
  });
  if (sources.length) {
    const intro = data.help?.intro ?? '', head = intro.includes('\nQuellen:') ? '' : '\n\nQuellen:';
    const added = sources.filter((line) => !intro.includes(line.split(' (abgerufen')[0]!));
    if (added.length) {
      const next = (intro + head + '\n' + added.join('\n')).trim();
      if (next.length > 8000) fail('Die Projektbeschreibung ist voll; Quellen bitte kürzen');
      data = { ...data, help: { fields: data.help?.fields ?? [], intro: next } };
      for (const line of added) lines.push({ kind: 'Quelle', object: '', text: line.slice(2) });
    }
  }
  if (!lines.some((l) => l.kind !== 'Hinweis')) fail('Nichts Neues: Es gäbe keine Änderung.');
  return { data: validate({ ...data, ...(used ? { rel } : {}) }), lines };
}
