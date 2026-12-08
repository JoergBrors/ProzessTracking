// Generic project builder (epic #19, docs/v3/ki-definition.md part K): one definition of fields, process steps and rules, applied to
// many objects. Uses the application's own model, definitions, rules and validation; nothing is interpreted a second time.
import { STATUS, type Kind, type ProjectData, type Step } from '../model.js';
import { violations } from '../rules.js';
import { hasConditionalCycle } from '../schema-ops.js';
import { validate } from '../validate.js';
import { validValue } from '../values.js';
import { checkCell, recomputeRow, withDefaults } from './definitions.js';
import { addAgile, addDefinitions } from './extend-setup.js';
import { addPlanning, assignResources, weekdays, type ExtensionLine } from './extend.js';
import { gateFrom, gateText } from './gates.js';
import { defaultPlan, emptyRelations, hasCycle, LEVELS, type Relations } from './relations.js';

export const PROJECT_TYPES = ['classic', 'process', 'agile', 'hybrid', 'template'] as const;
export const DESIGN_LIMITS = { fields: 250, objects: 1000, risks: 50, notes: 60 };

export interface DesignField {
  width?: 'half' | 'wide'; name: string; role?: 'id' | 'label' | 'data' | 'step'; group?: string; help?: string; allowed?: string;
  type?: string; mandatory?: boolean; values?: string[]; regex?: unknown; formula?: string; numbering?: unknown;
  kind?: Kind; required?: boolean; after?: string[]; gates?: unknown[];
}
export interface Design {
  resources?: { name: string; capacity?: number; rate?: number; perDay?: number; days?: string }[];
  overrides?: Record<string, Record<string, string>>;
  name: string; type: (typeof PROJECT_TYPES)[number]; goal: string; fields: DesignField[];
  objects?: { values: Record<string, string>; phase?: string; resources?: string[] }[];
  generate?: { count: number; prefix: string; label: string; phases?: { name: string; size: number }[]; values?: Record<string, { cycle?: string[]; from?: string; stepDays?: number; every?: number }> };
  links?: { from: string; to: string }[]; milestones?: unknown[]; costs?: unknown[]; risks?: { risk: string; probability: string; impact: string; measure?: string }[];
  board?: unknown; sprints?: unknown[]; workdays?: number[]; deadlineWorkdays?: boolean; durationField?: string;
  assumptions?: string[]; questions?: string[]; unsupported?: string[]; coverage?: { requirement: string; elements: string[] }[]; demo?: boolean;
}

const fail = (m: string): never => { throw new Error('Entwurf: ' + m); };
const text = (v: unknown, name: string, max: number): string => (typeof v === 'string' && v.trim() && v.length <= max ? v.trim() : fail(`${name} fehlt oder ist länger als ${max} Zeichen`));
const array = (v: unknown, name: string, max: number): any[] => (v === undefined ? [] : Array.isArray(v) && v.length <= max ? v : fail(`${name}: höchstens ${max} Einträge`));
function only(o: unknown, keys: string[], name: string) {
  if (!o || typeof o !== 'object' || Array.isArray(o)) fail(name + ': Format');
  for (const k of Object.keys(o as object)) if (!keys.includes(k)) fail(`${name}: unbekannte Angabe ${k}`);
}
const addDays = (iso: string, days: number) => new Date(Date.parse(iso + 'T00:00:00Z') + days * 86_400_000).toISOString().slice(0, 10);

export interface BuiltDesign {
  name: string; type: Design['type']; goal: string; data: ProjectData;
  preview: {
    name: string; type: Design['type']; goal: string; objects: number; demo: boolean;
    fields: { name: string; group: string; type: string; mandatory: boolean; values: string; help: string }[];
    steps: { name: string; group: string; required: boolean; after: string[]; gates: string[] }[];
    sample: string[][]; headers: string[]; planning: ExtensionLine[]; risks: { risk: string; probability: string; impact: string }[];
    assumptions: string[]; questions: string[]; unsupported: string[]; coverage: { requirement: string; elements: string[] }[];
    /** existing values that break the rules (intended in demos) */ violations: number;
  };
}

/** A field that a step's rules read stands before that step, so that the object is filled from top to bottom. */
function inputFirst(fields: DesignField[]) {
  for (const step of fields.filter((f) => f.role === 'step')) {
    const gates = (Array.isArray(step.gates) ? step.gates : []) as Record<string, unknown>[];
    for (const name of gates.flatMap((g) => [g?.['field'], g?.['compare'], g?.['whenDate']])) {
      const from = fields.findIndex((f) => f.name === name && f.role !== 'step' && f.role !== 'id' && f.role !== 'label'), at = fields.indexOf(step);
      if (from > at) fields.splice(at, 0, ...fields.splice(from, 1));
    }
  }
}

export function buildDesign(input: unknown, today: string): BuiltDesign {
  only(input, ['name', 'type', 'goal', 'fields', 'objects', 'generate', 'links', 'milestones', 'costs', 'risks', 'board', 'sprints', 'workdays', 'deadlineWorkdays', 'durationField', 'assumptions', 'questions', 'unsupported', 'coverage', 'demo', 'resources', 'overrides'], 'Projekt');
  const d = input as Design;
  const name = text(d.name, 'Name', 120), goal = text(d.goal, 'Ziel', 2000);
  if (!PROJECT_TYPES.includes(d.type)) fail('type ist ' + PROJECT_TYPES.join(', '));
  const fields = array(d.fields, 'Felder', DESIGN_LIMITS.fields).map((f) => (f && typeof f === 'object' ? { ...f } : f)) as DesignField[];
  const textInstead: string[] = [];
  for (const f of fields) {
    // what the other entries say clearly is not refused: rules make a step, list values make a choice
    if (f && f.role === undefined && (f.gates?.length || f.after?.length || f.kind || f.required !== undefined)) f.role = 'step';
    if (f?.role === 'step' && f.type === 'Status') delete f.type;
    // a choice without values is meant as a reference field; it becomes text, and the preview says so
    if (f && f.role !== 'step' && ['Einzelauswahl', 'Mehrfachauswahl', 'Status'].includes(f.type ?? '') && !f.values?.length) { f.type = 'Text'; textInstead.push(String(f.name)); }
    if (f && f.role !== 'step' && !f.type && (f.values?.length || f.mandatory)) f.type = f.values?.length ? 'Einzelauswahl' : 'Text';
  }
  if (!fields.some((f) => f?.role === 'id')) fields.unshift({ name: 'Objekt-ID', role: 'id' });
  if (!fields.some((f) => f?.role === 'label')) fields.splice(1, 0, { name: 'Bezeichnung', role: 'label' });
  if (!fields.some((f) => f?.role === 'step')) fields.push({ name: 'Status', role: 'step', required: true });
  for (const f of fields) {
    only(f, ['name', 'role', 'group', 'help', 'allowed', 'type', 'mandatory', 'values', 'regex', 'formula', 'numbering', 'kind', 'required', 'after', 'gates', 'width'], 'Feld');
    if (f.width !== undefined && f.width !== 'half' && f.width !== 'wide') fail(`${f.name}: width ist half oder wide`);
    f.name = text(f.name, 'Feldname', 120);
    if (f.role !== undefined && !['id', 'label', 'data', 'step'].includes(f.role)) fail(`${f.name}: role ist id, label, data oder step`);
    if (f.role !== 'step' && (f.after?.length || f.gates?.length || f.required !== undefined)) fail(`${f.name}: Regeln gehören an einen Prozessschritt (role step)`);
  }
  inputFirst(fields);
  const headers = fields.map((f) => f.name);
  if (new Set(headers).size !== headers.length) fail('Feldnamen müssen eindeutig sein');
  if (fields.filter((f) => f.role === 'id').length > 1 || fields.filter((f) => f.role === 'label').length > 1) fail('Es gibt genau eine Objekt-ID und eine Bezeichnung');
  const col = (v: unknown) => { const i = headers.indexOf(String(v)); return i < 0 ? fail(`Feld ${String(v)} gibt es nicht`) : i; };
  const id = fields.findIndex((f) => f.role === 'id'), label = fields.findIndex((f) => f.role === 'label');
  const steps: Step[] = fields.flatMap((f, i) => {
    if (f.role !== 'step') return [];
    const deps = [...new Set(array(f.after, 'Vorgängerschritte', 100).map(col))];
    const gates = array(f.gates, 'Wertregeln', 30).map((g) => gateFrom(headers, g, fail));
    return [{ col: i, required: f.required !== false, deps, ...(f.kind ? { kind: f.kind } : {}), ...(gates.length ? { gates } : {}) }];
  });
  // once there is a layout it lists every field, so that the shown order is the order of the draft
  const layout = fields.some((f) => f.group || f.width) ? fields.map((f, i) => ({ col: i, group: f.group ? text(f.group, 'Gruppe', 80) : 'Angaben', width: f.width ?? 'half' as const })) : [];
  const helpFields = fields.flatMap((f, i) => (f.help || f.allowed ? [{ col: i, text: String(f.help ?? '').slice(0, 4000), values: String(f.allowed ?? '').slice(0, 4000) }] : []));
  const risks = array(d.risks, 'Risiken', DESIGN_LIMITS.risks).map((r) => {
    only(r, ['risk', 'probability', 'impact', 'measure'], 'Risiko');
    if (![r.probability, r.impact].every((v) => (LEVELS as readonly string[]).includes(v))) fail('Risiko: probability und impact sind ' + LEVELS.join(', '));
    return { risk: text(r.risk, 'Risiko', 300), probability: r.probability as string, impact: r.impact as string, measure: String(r.measure ?? '').slice(0, 300) };
  });
  const notes = (v: unknown, n: string) => array(v, n, DESIGN_LIMITS.notes).map((x) => text(x, n, 500));
  const assumptions = [...notes(d.assumptions, 'Annahmen'), ...textInstead.map((n) => `${n}: ohne Auswahlwerte als Textfeld angelegt`)], questions = notes(d.questions, 'Offene Fragen'), unsupported = notes(d.unsupported, 'Nicht unterstützt');
  const section = (title: string, items: string[]) => (items.length ? `\n\n${title}:\n` + items.map((x) => '- ' + x).join('\n') : '');
  const lines: ExtensionLine[] = [];
  let data: ProjectData = {
    version: 1, headers, id, label, steps, rows: [], ...(layout.length ? { layout } : {}),
    help: { intro: (goal + section('Annahmen', assumptions) + section('Offene Fragen', questions) + section('Nicht unterstützt', unsupported)).slice(0, 8000), fields: helpFields },
  };
  const typed = fields.flatMap((f) => (f.type ? [{ field: f.name, type: f.type, ...(f.mandatory ? { mandatory: true } : {}), ...(f.values?.length ? { values: f.values } : {}), ...(f.regex ? { regex: f.regex } : {}), ...(f.formula ? { formula: f.formula } : {}), ...(f.numbering ? { numbering: f.numbering } : {}) }]
    : f.mandatory || f.values?.length || f.regex || f.formula || f.numbering ? fail(`${f.name}: Typ fehlt`) : []));
  for (let i = 0; i < typed.length; i += 50) data = addDefinitions(data, typed.slice(i, i + 50), lines);

  // objects: listed, or generated from a compact rule, so that thousands of values need no thousands of arguments
  if (d.type === 'template' && (d.objects?.length || d.generate)) fail('Eine Vorlage hat keine Objekte');
  const rel: Relations = emptyRelations();
  const phase = (object: string, phaseName: string) => {
    let block = rel.blocks.find((b) => b.name === phaseName);
    if (!block) rel.blocks.push(block = { id: 'P' + (rel.blocks.length + 1), name: phaseName });
    rel.blockOf[object] = block.id;
  };
  const wanted: { values: Record<string, string>; phase?: string; resources?: string[] }[] = array(d.objects, 'Objekte', DESIGN_LIMITS.objects);
  const all = [...wanted];
  if (d.generate) {
    const g = d.generate;
    only(g, ['count', 'prefix', 'label', 'phases', 'values'], 'Erzeugung');
    if (!Number.isInteger(g.count) || g.count < 1 || g.count + wanted.length > DESIGN_LIMITS.objects) fail(`Erzeugung: insgesamt höchstens ${DESIGN_LIMITS.objects} Objekte`);
    const prefix = text(g.prefix, 'Präfix', 30), title = text(g.label, 'Bezeichnung', 150), width = Math.max(3, String(g.count).length);
    const sizes = array(g.phases, 'Wellen', 100).flatMap((p) => { only(p, ['name', 'size'], 'Welle'); return Array<string>(Math.min(Math.max(0, p.size | 0), DESIGN_LIMITS.objects)).fill(text(p.name, 'Welle', 80)); });
    const rules = Object.entries(g.values ?? {});
    for (const [field, r] of rules) { col(field); only(r, ['cycle', 'from', 'stepDays', 'every'], 'Werteregel ' + field); if (!r.cycle?.length && !/^\d{4}-\d{2}-\d{2}$/.test(r.from ?? '')) fail(`${field}: cycle oder from (JJJJ-MM-TT) angeben`); }
    for (let n = 0; n < g.count; n++) {
      const number = String(n + 1).padStart(width, '0');
      const values: Record<string, string> = { [headers[id]!]: prefix + number, [headers[label]!]: `${title} ${number}` };
      for (const [field, r] of rules) values[field] = r.cycle?.length ? String(r.cycle[n % r.cycle.length]) : addDays(r.from!, Math.floor(n / Math.max(1, r.every ?? 1)) * (r.stepDays ?? 0));
      all.push({ values, ...(sizes[n] ? { phase: sizes[n] } : {}) });
    }
  }
  // master data of resources; assignments of objects refer to them by name
  const master = array(d.resources, 'Ressourcenstamm', 200).map((r, i) => {
    only(r, ['name', 'capacity', 'rate', 'perDay', 'days'], 'Ressource');
    if (r.days !== undefined && !/^[1-7](;[1-7])*$/.test(r.days)) fail('Ressource: days sind Wochentage wie 1;2;3 (1 = Montag)');
    const amount = (v: unknown) => (v === undefined ? 0 : typeof v === 'number' && v >= 0 && v <= 1e9 ? v : fail('Ressource: capacity und rate sind Zahlen ab 0'));
    return { id: 'RS' + (i + 1), name: text(r.name, 'Name der Ressource', 200), capacity: amount(r.capacity), rate: amount(r.rate), ...(r.perDay !== undefined ? { perDay: amount(r.perDay) } : {}), ...(r.days ? { days: r.days as string } : {}) };
  });
  if (master.length) rel.mgmt = { ...rel.mgmt, resources: master };
  const overrides = new Map(Object.entries(d.overrides ?? {}));
  const ids = new Set<string>();
  const rows = all.map((o, n) => {
    only(o, ['values', 'phase', 'resources'], 'Objekt');
    let row: string[] = headers.map((_, i): string => { const step = steps.find((s) => s.col === i); return step && (step.kind ?? 'status') === 'status' ? 'Offen' : ''; });
    row = withDefaults(data.defs, row);
    const own = o.values?.[headers[id]!]?.trim() || 'OBJ-' + String(n + 1).padStart(3, '0');
    const changed = overrides.get(own);
    overrides.delete(own);
    for (const [field, value] of Object.entries({ ...o.values, ...changed })) {
      const c = col(field), step = steps.find((s) => s.col === c);
      const v = String(value);
      if (v.length > 4000) fail(`${field}: Wert zu lang`);
      if (step) {
        const kind = step.kind ?? 'status';
        if (v && (kind === 'status' ? !STATUS.includes(v) : !validValue(kind, v))) fail(`Objekt ${n + 1}, ${field}: Wert ${v} ist nicht zulässig`);
        row[c] = v;
      } else if (data.defs?.fields.some((f) => f.col === c) && v) {
        const checked = checkCell(data.defs, headers, row, c, v);
        if (!checked.ok) fail(`Objekt ${n + 1}, ${field}: ${checked.error}`);
        else row[c] = checked.value;
      } else row[c] = v;
    }
    const key = row[id]!.trim() || 'OBJ-' + String(n + 1).padStart(3, '0');
    if (ids.has(key)) fail(`Objekt-ID ${key} kommt mehrfach vor`);
    ids.add(key);
    row[id] = key;
    if (!row[label]!.trim()) row[label] = key;
    if (o.phase) phase(key, text(o.phase, 'Phase', 80));
    assignResources(rel, key, o.resources, lines);
    return recomputeRow(data.defs, row);
  });
  if (overrides.size) fail(`Objekt ${[...overrides.keys()][0]} gibt es nicht`);
  const resolve = (v: unknown) => (ids.has(String(v)) ? String(v) : fail(`Objekt ${String(v)} gibt es nicht`));
  for (const l of array(d.links, 'Vorgänger', 5000)) { only(l, ['from', 'to'], 'Vorgänger'); rel.links.push({ from: resolve(l.from), to: resolve(l.to), type: 'EA', lag: 0 }); }
  if (hasCycle(rel.links)) fail('Die Vorgänger bilden einen Kreis');
  addPlanning(rel, d, resolve, today, lines);
  if (risks.length) rel.risks = risks.map((r, i) => ({ id: 'R' + (i + 1), ...r, owner: 'offen' }));
  if (d.workdays !== undefined || d.durationField !== undefined || d.deadlineWorkdays) {
    rel.plan = { ...defaultPlan(today), ...(d.workdays ? { workdays: weekdays(d.workdays) } : {}), ...(d.durationField ? { durationCol: col(d.durationField) } : {}), ...(d.deadlineWorkdays ? { deadlineWorkdays: true } : {}) };
  }
  data = { ...data, rows };
  addAgile(data, rel, d, resolve, lines);
  if (rel.blocks.length || rel.links.length || rel.mgmt || rel.tracking || rel.plan || rel.risks || rel.agile) data = { ...data, rel };
  data = validate(data);
  if (hasConditionalCycle(data)) fail('Die Regeln können sich gegenseitig blockieren');
  const coverage = array(d.coverage, 'Abdeckung', 300).map((c) => { only(c, ['requirement', 'elements'], 'Abdeckung'); return { requirement: text(c.requirement, 'Anforderung', 200), elements: array(c.elements, 'Elemente', 100).map((e) => text(e, 'Element', 200)) }; });
  const typeOf = (i: number) => data.defs?.fields.find((f) => f.col === i)?.type ?? (steps.some((s) => s.col === i) ? 'Status' : 'Text');
  return {
    name, type: d.type, goal, data,
    preview: {
      name, type: d.type, goal, objects: rows.length, demo: d.demo === true, headers,
      fields: fields.map((f, i) => ({ name: f.name, group: f.group ?? '', type: typeOf(i), mandatory: !!f.mandatory, values: (f.values ?? []).join(', '), help: f.help ?? '' })),
      steps: steps.map((s) => ({ name: headers[s.col]!, group: fields[s.col]!.group ?? '', required: s.required, after: s.deps.map((c) => headers[c]!), gates: (s.gates ?? []).map((g) => gateText(headers, g)) })),
      sample: rows.slice(0, 10), planning: lines.filter((l) => l.kind === 'Meilenstein' || l.kind === 'Kosten' || l.kind === 'Sprint' || l.kind === 'Board'),
      risks: risks.map(({ risk, probability, impact }) => ({ risk, probability, impact })), assumptions, questions, unsupported, coverage,
      violations: rows.reduce((n, r) => n + violations(data, r, today).length, 0),
    },
  };
}

/** Changes a draft step by step: fields are merged by name, other entries replace the former ones, null removes. */
export function patchDesign(base: unknown, patch: unknown): Record<string, unknown> {
  if (!patch || typeof patch !== 'object' || Array.isArray(patch)) fail('Änderung: Format');
  const { fields, removeFields, ...rest } = patch as Record<string, unknown>;
  const next: Record<string, unknown> = { ...(base as Record<string, unknown>) };
  for (const [k, v] of Object.entries(rest)) { if (v === null) delete next[k]; else next[k] = v; }
  const list = (next['fields'] as DesignField[]).slice();
  for (const f of array(fields, 'Felder', DESIGN_LIMITS.fields) as DesignField[]) {
    const at = list.findIndex((x) => x.name === f.name);
    if (at < 0) list.push(f); else list[at] = { ...list[at], ...f };
  }
  const gone = array(removeFields, 'Zu entfernende Felder', DESIGN_LIMITS.fields).map(String);
  for (const name of gone) if (!list.some((f) => f.name === name)) fail(`Feld ${name} gibt es nicht`);
  next['fields'] = list.filter((f) => !gone.includes(f.name));
  return next;
}
