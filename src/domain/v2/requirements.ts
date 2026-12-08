// Requirements dialog (docs/v3/ki-definition.md parts G and H): questions, validated answers, origin, status and traceability.
// Pure domain code; the service stores the dialog.
export const WORK_MODES = ['HELP', 'PROJECT_ANALYSIS', 'DATA_ANALYSIS', 'PROJECT_CREATE', 'PROCESS_CREATE', 'HYBRID_CREATE', 'AGILE_CREATE', 'TEMPLATE_CREATE', 'PROJECT_CHANGE', 'PROCESS_CHANGE', 'FIELD_CONFIGURATION', 'RULE_CONFIGURATION', 'RESOURCE_PLANNING', 'DOCUMENTATION', 'EXPORT', 'REPORTING'] as const;
export const ANSWER_TYPES = ['text', 'longtext', 'single', 'multi', 'yesno', 'integer', 'decimal', 'date', 'daterange', 'duration', 'percent', 'list', 'group', 'project', 'template', 'resource'] as const;
const CHOICES = ['single', 'project', 'template', 'resource'];
export const PRIORITIES = ['REQUIRED', 'RECOMMENDED', 'OPTIONAL', 'DERIVED'] as const;
export const ORIGINS = ['USER_EXPLICIT', 'USER_CONFIRMED', 'TEMPLATE', 'AI_DERIVED', 'DEFAULT', 'SYSTEM'] as const;
export type Status = 'OPEN' | 'ANSWERED' | 'ASSUMED' | 'SKIPPED' | 'CONFLICTING' | 'VALIDATED' | 'MAPPED' | 'IMPLEMENTED' | 'VERIFIED' | 'UNSUPPORTED';
export type State = 'NEW' | 'REQUIREMENTS_OPEN' | 'ANSWERS_RECEIVED' | 'REQUIREMENTS_VALIDATED' | 'DRAFT_GENERATED' | 'DRAFT_INVALID' | 'READY_FOR_REVIEW' | 'COMMITTED' | 'CANCELLED';
const NEXT: Record<State, State[]> = {
  NEW: ['REQUIREMENTS_OPEN', 'DRAFT_GENERATED', 'DRAFT_INVALID', 'CANCELLED'],
  REQUIREMENTS_OPEN: ['ANSWERS_RECEIVED', 'REQUIREMENTS_VALIDATED', 'DRAFT_GENERATED', 'DRAFT_INVALID', 'CANCELLED'],
  ANSWERS_RECEIVED: ['REQUIREMENTS_OPEN', 'REQUIREMENTS_VALIDATED', 'DRAFT_GENERATED', 'DRAFT_INVALID', 'CANCELLED'],
  REQUIREMENTS_VALIDATED: ['REQUIREMENTS_OPEN', 'ANSWERS_RECEIVED', 'DRAFT_GENERATED', 'DRAFT_INVALID', 'CANCELLED'],
  DRAFT_GENERATED: ['READY_FOR_REVIEW', 'REQUIREMENTS_OPEN', 'ANSWERS_RECEIVED', 'DRAFT_INVALID', 'CANCELLED'],
  DRAFT_INVALID: ['DRAFT_GENERATED', 'REQUIREMENTS_OPEN', 'ANSWERS_RECEIVED', 'CANCELLED'],
  READY_FOR_REVIEW: ['COMMITTED', 'DRAFT_GENERATED', 'DRAFT_INVALID', 'REQUIREMENTS_OPEN', 'ANSWERS_RECEIVED', 'CANCELLED'],
  COMMITTED: [], CANCELLED: [],
};

export interface Requirement {
  id: string; category: string; question: string; background: string; type: (typeof ANSWER_TYPES)[number]; options: string[]; default: string;
  priority: (typeof PRIORITIES)[number]; showIf?: { question: string; equals: string[] }; notBefore?: string; min?: number; max?: number;
  status: Status; answer: string; origin: (typeof ORIGINS)[number]; revision: number; affects: string[];
  /** columns of a repeatable group */ columns?: string[];
  history?: { revision: number; answer: string; status: Status; origin: string }[];
}
export interface Operation { id: number; kind: string; ok: boolean; at: string; detail: string }
export interface Dialog { operations?: Operation[]; id: string; title: string; mode: (typeof WORK_MODES)[number]; state: State; revision: number; updatedAt: string; project?: string; requirements: Requirement[]; /** revisions of the draft, newest last */ drafts: { revision: number; input: unknown; summary: Record<string, string[]> }[] }

const fail = (m: string): never => { throw new Error('Anforderungen: ' + m); };
const text = (v: unknown, max: number) => String(v ?? '').trim().slice(0, max);
export const newDialog = (id: string, title: string, mode: Dialog['mode'], now: string): Dialog => ({ id, title: text(title, 120) || 'Anforderungen', mode, state: 'NEW', revision: 0, updatedAt: now, requirements: [], drafts: [] });

export function move(d: Dialog, to: State): Dialog {
  if (d.state !== to && !NEXT[d.state].includes(to)) fail(`Übergang ${d.state} → ${to} ist nicht möglich`);
  return { ...d, state: to, revision: d.revision + 1 };
}

export const visible = (d: Dialog, q: Requirement) => !q.showIf || d.requirements.some((x) => x.id === q.showIf!.question && x.answer.split('\n').some((a) => q.showIf!.equals.includes(a)));
export const open = (d: Dialog) => d.requirements.filter((q) => (q.status === 'OPEN' || q.status === 'CONFLICTING') && visible(d, q));

/** Adds questions. A question that exists already is never asked again. */
export function addQuestions(d: Dialog, input: unknown): { dialog: Dialog; added: string[]; known: string[] } {
  if (!Array.isArray(input) || input.length > 30) fail('höchstens 30 Fragen je Schritt');
  const requirements = d.requirements.slice(), added: string[] = [], known: string[] = [];
  for (const x of input as any[]) {
    const id = text(x?.id, 40), question = text(x?.question, 400);
    if (!id || !question) fail('Jede Frage braucht id und question');
    const same = requirements.find((r) => r.id === id || r.question.toLocaleLowerCase('de-DE') === question.toLocaleLowerCase('de-DE'));
    if (same) { known.push(same.id); continue; }
    const type = ANSWER_TYPES.includes(x.type) ? x.type : 'text';
    const options = Array.isArray(x.options) ? x.options.slice(0, 30).map((o: unknown) => text(o, 100)).filter(Boolean) : [];
    if ((CHOICES.includes(type) || type === 'multi') && !options.length) fail(`${id}: Auswahlfragen brauchen options`);
    const columns = Array.isArray(x.columns) ? x.columns.slice(0, 8).map((o: unknown) => text(o, 60)).filter(Boolean) : [];
    if (type === 'group' && !columns.length) fail(`${id}: wiederholbare Gruppen brauchen columns`);
    // what the user has already said is recorded as answered, not asked
    const said = text(x.answer, 2000);
    requirements.push({
      id, question, type, options, ...(columns.length ? { columns } : {}), category: text(x.category, 60) || 'Allgemein', background: text(x.background, 400), default: text(x.default, 200),
      priority: PRIORITIES.includes(x.priority) ? x.priority : 'RECOMMENDED',
      ...(x.showIf?.question ? { showIf: { question: text(x.showIf.question, 40), equals: [x.showIf.equals ?? []].flat().map(String).slice(0, 20) } } : {}),
      ...(x.notBefore ? { notBefore: text(x.notBefore, 40) } : {}), ...(Number.isFinite(x.min) ? { min: x.min } : {}), ...(Number.isFinite(x.max) ? { max: x.max } : {}),
      status: said ? 'ANSWERED' : 'OPEN', answer: said, origin: said ? 'USER_EXPLICIT' : 'AI_DERIVED', revision: 1, affects: [],
    });
    added.push(id);
  }
  let dialog: Dialog = { ...d, requirements };
  if (open(dialog).length) dialog = move(dialog, 'REQUIREMENTS_OPEN');
  return { dialog, added, known };
}

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const realDate = (v: string) => DATE.test(v) && new Date(v + 'T00:00:00Z').toISOString().startsWith(v);
/** Hard errors of an answer; null when it is acceptable. */
export function answerError(q: Requirement, value: string): string | null {
  const parts = value.split('\n').filter(Boolean);
  const range = (n: number) => (q.min !== undefined && n < q.min ? `mindestens ${q.min}` : q.max !== undefined && n > q.max ? `höchstens ${q.max}` : null);
  if (q.type === 'group') return parts.length && parts.every((p) => p.split('|').length === q.columns!.length) ? null : `je Zeile ${q.columns!.join(' | ')}`;
  if (CHOICES.includes(q.type)) return q.options.includes(value) ? null : 'bitte eine der Möglichkeiten wählen oder offen lassen';
  if (q.type === 'multi') return parts.length && parts.every((p) => q.options.includes(p)) ? null : 'bitte aus den Möglichkeiten wählen';
  if (q.type === 'yesno') return ['Ja', 'Nein'].includes(value) ? null : 'Ja oder Nein';
  if (q.type === 'integer' || q.type === 'duration') return /^\d+$/.test(value) ? range(Number(value)) : 'ganze Zahl ab 0';
  if (q.type === 'decimal') return /^-?\d+([.,]\d+)?$/.test(value) ? range(Number(value.replace(',', '.'))) : 'Zahl';
  if (q.type === 'percent') { const n = Number(value.replace(',', '.')); return n >= 0 && n <= 100 ? null : '0 bis 100'; }
  if (q.type === 'date') return realDate(value) ? null : 'Datum JJJJ-MM-TT';
  if (q.type === 'daterange') return parts.length === 2 && parts.every(realDate) ? (parts[0]! <= parts[1]! ? null : 'das Ende liegt vor dem Beginn') : 'Beginn und Ende als JJJJ-MM-TT';
  return value ? null : 'Antwort fehlt';
}

export type How = 'answer' | 'default' | 'skip' | 'assume';
/** Stores one answer and says which parts of the draft depend on it. */
export function answer(d: Dialog, id: string, value: unknown, how: How = 'answer'): { dialog: Dialog; affected: string[] } {
  const at = d.requirements.findIndex((q) => q.id === id);
  if (at < 0) fail('Diese Frage gibt es nicht: ' + id);
  const q = d.requirements[at]!;
  const given = how === 'default' ? q.default : how === 'skip' ? '' : text(Array.isArray(value) ? value.join('\n') : value, 4000);
  if (how === 'skip' && q.priority === 'REQUIRED') fail(`${id} ist eine Pflichtfrage; bitte beantworten oder als Annahme festlegen`);
  if (how !== 'skip') { const error = answerError(q, given); if (error) fail(`${q.question}: ${error}`); }
  const other = q.notBefore ? d.requirements.find((x) => x.id === q.notBefore)?.answer.split('\n')[0] : undefined;
  const conflicting = how !== 'skip' && !!other && given.split('\n')[0]! < other;
  const next: Requirement = {
    ...q, answer: given, revision: q.revision + 1,
    history: [...(q.history ?? []), { revision: q.revision, answer: q.answer, status: q.status, origin: q.origin }].slice(-10),
    status: how === 'skip' ? 'SKIPPED' : conflicting ? 'CONFLICTING' : how === 'answer' ? 'ANSWERED' : 'ASSUMED',
    origin: how === 'answer' ? 'USER_EXPLICIT' : how === 'default' ? 'DEFAULT' : how === 'assume' ? 'AI_DERIVED' : q.origin,
  };
  const requirements = d.requirements.slice();
  requirements[at] = next;
  let dialog: Dialog = { ...d, requirements };
  dialog = move(dialog, open(dialog).length ? 'REQUIREMENTS_OPEN' : 'ANSWERS_RECEIVED');
  return { dialog, affected: q.answer !== given ? impact(dialog, id).elements : [] };
}

/** Questions and draft elements that depend on a requirement, directly or through follow-up questions. */
export function impact(d: Dialog, id: string): { questions: string[]; elements: string[] } {
  const found = new Set([id]);
  for (let before = 0; before !== found.size;) {
    before = found.size;
    for (const q of d.requirements) if ((q.showIf && found.has(q.showIf.question)) || (q.notBefore && found.has(q.notBefore))) found.add(q.id);
  }
  const elements = [...new Set(d.requirements.filter((q) => found.has(q.id)).flatMap((q) => q.affects))];
  found.delete(id);
  return { questions: [...found], elements };
}

/** Log of the steps of a longer piece of work, so that it can be resumed and checked. */
export function record(d: Dialog, kind: string, ok: boolean, detail: string, now: string): Dialog {
  const operations = d.operations ?? [];
  return { ...d, operations: [...operations, { id: (operations.at(-1)?.id ?? 0) + 1, kind, ok, at: now, detail: detail.slice(0, 300) }].slice(-40) };
}

/** Records which fields, steps, gates or dates implement a requirement. */
export function map(d: Dialog, coverage: { requirement: string; elements: string[] }[], status: 'MAPPED' | 'IMPLEMENTED' | 'VERIFIED'): Dialog {
  const requirements = d.requirements.map((q) => {
    const found = coverage.find((c) => c.requirement === q.id);
    const affects = found ? found.elements : q.affects;
    return affects.length && q.status !== 'OPEN' && q.status !== 'CONFLICTING' && q.status !== 'SKIPPED' ? { ...q, affects, status } : q;
  });
  return { ...d, requirements, revision: d.revision + 1 };
}

/** What differs between two draft revisions, by kind of element. */
export function compare(before: Record<string, string[]>, after: Record<string, string[]>): { kind: string; added: string[]; removed: string[] }[] {
  return [...new Set([...Object.keys(before), ...Object.keys(after)])].map((kind) => {
    const a = before[kind] ?? [], b = after[kind] ?? [];
    return { kind, added: b.filter((x) => !a.includes(x)), removed: a.filter((x) => !b.includes(x)) };
  }).filter((x) => x.added.length || x.removed.length);
}

/** The dialog in a few lines, so that answers survive when the conversation is shortened. */
export function summary(d: Dialog): string {
  const line = (q: Requirement) => `${q.id} ${q.question} → ${q.status === 'OPEN' ? 'offen' : q.status === 'SKIPPED' ? 'übersprungen' : q.answer.replace(/\n/g, ', ')} [${q.status}, ${q.origin}]`;
  return `Anforderungsdialog ${d.id} (${d.mode}, ${d.state}, Entwurfsrevision ${d.drafts.at(-1)?.revision ?? 0}):\n` + d.requirements.map(line).join('\n');
}
