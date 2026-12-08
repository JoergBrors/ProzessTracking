// Project Builder (epic #19): turns a project draft into a project. Deterministic; nothing is invented here.
// What the draft does not say stays empty or is listed as an assumption. Pure domain code.
import type { ProjectData } from '../model.js';
import { validate } from '../validate.js';
import { addPlanning, assignResources, dayNames, weekdays, type ExtensionLine } from './extend.js';
import { defaultPlan, emptyRelations, hasCycle, LEVELS, REL_LIMITS, type Relations } from './relations.js';

export interface DraftTask { key: string; title: string; phase: string; /** working days; 0 = milestone; missing = unknown */ days?: number; dependsOn?: string[]; resources?: string[] }
export interface DraftRisk { risk: string; probability: string; impact: string; measure?: string }
export interface Draft { name: string; goal: string; tasks: DraftTask[]; risks?: DraftRisk[]; questions?: string[]; assumptions?: string[]; milestones?: unknown[]; costs?: unknown[]; workdays?: number[] }
export const DRAFT_LIMITS = { tasks: 200, risks: 50, notes: 30, days: 365 };

const fail = (m: string): never => { throw new Error('Entwurf: ' + m); };
function text(v: unknown, name: string, max: number, optional = false): string {
  if (optional && v === undefined) return '';
  if (typeof v !== 'string' || (!optional && !v.trim()) || v.length > max) fail(`${name} fehlt oder ist länger als ${max} Zeichen`);
  return (v as string).trim();
}
function list(v: unknown, name: string, max: number, min = 0): any[] {
  if (v === undefined && !min) return [];
  if (!Array.isArray(v) || v.length < min || v.length > max) fail(`${name}: ${min} bis ${max} Einträge`);
  return v as any[];
}
function only(o: unknown, keys: string[], name: string) {
  if (!o || typeof o !== 'object' || Array.isArray(o)) fail(name + ': Format');
  for (const k of Object.keys(o as object)) if (!keys.includes(k)) fail(`${name}: unbekannte Angabe ${k}`);
}

export interface BuiltDraft {
  name: string; goal: string; data: ProjectData;
  tasks: { id: string; title: string; phase: string; days: string; after: string[]; resources: string[] }[];
  risks: { risk: string; probability: string; impact: string; measure: string }[];
  /** milestones and cost lines in words */
  planning: ExtensionLine[];
  questions: string[]; assumptions: string[];
}

export function buildDraft(input: unknown, today: string): BuiltDraft {
  only(input, ['name', 'goal', 'tasks', 'risks', 'questions', 'assumptions', 'milestones', 'costs', 'workdays'], 'Projekt');
  const d = input as Draft;
  const name = text(d.name, 'Name', 120), goal = text(d.goal, 'Ziel', 1000);
  const tasks = list(d.tasks, 'Arbeitspakete', DRAFT_LIMITS.tasks, 1) as DraftTask[];
  const ids = new Map<string, string>();
  tasks.forEach((t, i) => {
    only(t, ['key', 'title', 'phase', 'days', 'dependsOn', 'resources'], 'Arbeitspaket');
    const key = text(t.key, 'Kennung', 40);
    if (ids.has(key)) fail(`Kennung ${key} kommt mehrfach vor`);
    ids.set(key, 'AP-' + String(i + 1).padStart(3, '0'));
    if (t.days !== undefined && !(Number.isInteger(t.days) && t.days >= 0 && t.days <= DRAFT_LIMITS.days)) fail(`${key}: Dauer sind 0 bis ${DRAFT_LIMITS.days} ganze Arbeitstage`);
  });
  // the draft's own keys do not exist in the project: texts that mention them get the object ids. Only keys with a digit, so no word is hit.
  const own = [...ids.keys()].filter((k) => /\d/.test(k)).sort((a, b) => b.length - a.length).map((k) => k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  const mention = own.length ? new RegExp(`(?<![\\p{L}\\p{N}_-])(${own.join('|')})(?![\\p{L}\\p{N}_])`, 'gu') : null;
  const named = (s: string) => (mention ? s.replace(mention, (k) => ids.get(k)!) : s);
  const rel: Relations = emptyRelations();
  const phases = new Map<string, string>();
  const rows: string[][] = [], shown: BuiltDraft['tasks'] = [];
  for (const t of tasks) {
    const id = ids.get(t.key.trim())!, title = named(text(t.title, 'Titel', 200)), phase = text(t.phase, 'Phase', REL_LIMITS.name);
    if (!phases.has(phase)) { phases.set(phase, 'P' + (phases.size + 1)); rel.blocks.push({ id: phases.get(phase)!, name: phase }); }
    rel.blockOf[id] = phases.get(phase)!;
    const after = [...new Set((list(t.dependsOn, 'Vorgänger', 50) as unknown[]).map((k) => ids.get(String(k).trim()) ?? fail(`${t.key}: Vorgänger ${String(k)} gibt es nicht`)))];
    for (const from of after) rel.links.push({ from, to: id, type: 'EA', lag: 0 });
    const days = t.days === undefined ? '' : String(t.days);
    rows.push([id, title, days, 'Offen']);
    shown.push({ id, title, phase, days, after, resources: assignResources(rel, id, t.resources) });
  }
  if (hasCycle(rel.links)) fail('Die Vorgänger bilden einen Kreis');
  const risks = (list(d.risks, 'Risiken', DRAFT_LIMITS.risks) as DraftRisk[]).map((r) => {
    only(r, ['risk', 'probability', 'impact', 'measure'], 'Risiko');
    if (![r.probability, r.impact].every((v) => (LEVELS as readonly string[]).includes(v))) fail('Risiko: Wahrscheinlichkeit und Auswirkung sind Niedrig, Mittel oder Hoch');
    return { risk: named(text(r.risk, 'Risiko', 300)), probability: r.probability, impact: r.impact, measure: named(text(r.measure, 'Maßnahme', 300, true)) };
  });
  if (risks.length) rel.risks = risks.map((r, i) => ({ id: 'R' + (i + 1), ...r, owner: 'offen' }));
  const notes = (v: unknown, n: string) => (list(v, n, DRAFT_LIMITS.notes) as unknown[]).map((x) => named(text(x, n, 500)));
  const questions = notes(d.questions, 'Offene Fragen'), assumptions = notes(d.assumptions, 'Annahmen');
  const workdays = d.workdays === undefined ? [1, 2, 3, 4, 5] : weekdays(d.workdays);
  const unknown = shown.filter((t) => !t.days).length;
  if (unknown) questions.push(`Dauer fehlt bei ${unknown} Arbeitspaketen; die Planung rechnet dort mit 1 Arbeitstag.`);
  assumptions.push(`Planbeginn ${today.split('-').reverse().join('.')} (Tag der Erstellung), Arbeitstage ${dayNames(workdays)} ohne Feiertage.`);
  const planning: ExtensionLine[] = [];
  addPlanning(rel, d, (v) => ids.get(String(v).trim()) ?? fail(`Arbeitspaket ${String(v)} gibt es nicht`), today, planning);
  rel.plan = { ...defaultPlan(today), durationCol: 2, workdays };
  const section = (title: string, items: string[]) => (items.length ? `\n\n${title}:\n` + items.map((x) => '- ' + x).join('\n') : '');
  const data = validate({
    version: 1, headers: ['Objekt-ID', 'Arbeitspaket', 'Dauer (AT)', 'Status'], id: 0, label: 1, steps: [{ col: 3, required: true, deps: [] }], rows, rel,
    help: { intro: (goal + section('Offene Fragen', questions) + section('Annahmen', assumptions)).slice(0, 8000), fields: [{ col: 2, text: 'Geschätzte Dauer in Arbeitstagen. 0 steht für einen Meilenstein.', values: '' }] },
  });
  return { name, goal, data, tasks: shown, risks, planning, questions, assumptions };
}
