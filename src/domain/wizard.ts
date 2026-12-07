// Import wizard (pure rules): detects the layout of a "real" Excel sheet (title rows, a row of priorities, a row of types, the header, then data),
// suggests columns, kinds, process steps and rules, and builds the project from the choices the user made step by step.
import type { Kind, LayoutItem, ProjectData, Step } from './model.js';
import { prepareSheet, projectFromMapping, type Definition, type Prepared, type Role, type SheetData } from './import.js';
import { validate } from './validate.js';

const filled = (v: string | undefined) => String(v ?? '').trim() !== '';
const TYPE_WORDS: Record<string, Kind> = { text: 'text', datum: 'date', date: 'date', 'ja/nein': 'yesno', jn: 'yesno', zahl: 'number', number: 'number', status: 'status', freigabe: 'approval' };
const PRIORITY = new Set(['m', 's', 'c', 'w', 'must', 'should', 'could', 'want']);

export interface Detected { header: number; typeRow: number; priorityRow: number; dataStart: number }

/** The header row is the row with the most filled cells among the first rows that is followed by data; rows directly above it that only hold type words or priorities are hints. */
export function detectLayout(sheet: SheetData): Detected {
  const recs = sheet.records.slice(0, 20);
  let header = recs[0]?.number ?? 1, best = -1;
  for (const r of recs) {
    const cells = r.values.filter(filled);
    if (cells.length && cells.every((v) => PRIORITY.has(v.trim().toLowerCase()) || v.trim().toLowerCase() in TYPE_WORDS)) continue; // hint rows are never the header
    const count = cells.length;
    if (count > best && sheet.records.some((x) => x.number > r.number)) { best = count; header = r.number; }
  }
  const at = (n: number) => sheet.records.find((r) => r.number === n)?.values;
  const hint = (n: number, ok: (v: string) => boolean) => { const v = at(n); return !!v && v.some(filled) && v.filter(filled).every(ok); };
  const typeRow = hint(header - 1, (v) => v.trim().toLowerCase() in TYPE_WORDS) ? header - 1 : 0;
  const above = typeRow ? header - 2 : header - 1;
  const priorityRow = above > 0 && hint(above, (v) => PRIORITY.has(v.trim().toLowerCase())) ? above : 0;
  return { header, typeRow, priorityRow, dataStart: header + 1 };
}

/** Tidies a header cell: line breaks, hyphenation from narrow Excel columns ("Haus- nummer"). */
export function cleanHeader(s: string): string {
  return s.replace(/\r?\n/g, ' ').replace(/(\p{L})-\s+(?=\p{Ll})/gu, '$1').replace(/\s+-(?=\p{Ll})/gu, '').replace(/\s+/g, ' ').trim();
}

export interface ColumnPlan {
  /** index into Prepared.headers */ index: number;
  include: boolean; name: string; role: Role; kind: Kind; required: boolean; group: string; help: string; values: string;
}

export function suggestColumns(p: Prepared, typeRow?: string[], priorityRow?: string[]): ColumnPlan[] {
  return p.headers.map((header, i) => {
    const src = p.indices[i]!;
    const t = String(typeRow?.[src] ?? '').trim().toLowerCase(), prio = String(priorityRow?.[src] ?? '').trim().toLowerCase();
    const kind: Kind = TYPE_WORDS[t] ?? 'text';
    const isStep = kind === 'date' || kind === 'yesno' || kind === 'approval' || kind === 'status';
    return { index: i, include: true, name: cleanHeader(header), role: isStep ? 'step' : 'data', kind: isStep ? kind : 'text', required: prio !== 's', group: isStep ? 'Prozess' : 'Stammdaten', help: '', values: '' };
  });
}

export interface WizardPlan {
  columns: ColumnPlan[];
  /** how the object id is made: a column, columns joined, or numbered */
  id: { mode: 'column'; index: number } | { mode: 'compose'; indices: number[] } | { mode: 'generate' };
  label?: number;
  /** process order: column indices (into Prepared.headers) of the steps */
  order: number[];
  /** step column index → column indices of its predecessors */
  deps: Record<number, number[]>;
  intro: string;
}

/** Predecessor chain over the step order: each step requires the previous one. */
export const chainDeps = (order: number[]): Record<number, number[]> => Object.fromEntries(order.map((c, i) => [c, i ? [order[i - 1]!] : []]));

export function buildProject(p: Prepared, plan: WizardPlan): ProjectData {
  let prepared = p;
  let idIndex = -1;
  const columns = plan.columns.map((c) => ({ ...c }));
  if (plan.id.mode === 'compose') {
    if (!plan.id.indices.length) throw Error('Bitte mindestens eine Spalte für die Objekt-ID wählen.');
    const parts = plan.id.indices;
    const maxIndex = Math.max(-1, ...p.indices);
    prepared = { ...p, headers: [...p.headers, 'Objekt-ID'], originals: [...p.originals, 'Objekt-ID'], indices: [...p.indices, maxIndex + 1],
      rows: p.rows.map((r) => [...r, parts.map((i) => r[i]!.trim()).filter(Boolean).join(' ')]) };
    idIndex = p.headers.length;
    columns.push({ index: idIndex, include: true, name: 'Objekt-ID', role: 'id', kind: 'text', required: true, group: 'Stammdaten', help: '', values: '' });
  } else if (plan.id.mode === 'column') idIndex = plan.id.index;
  const defs: Definition[] = columns.map((c) => ({
    name: c.name, kind: c.kind,
    role: !c.include ? 'ignore' : c.index === idIndex ? 'id' : c.index === plan.label ? 'label' : c.role === 'id' || c.role === 'label' ? 'data' : c.role,
  }));
  const data = projectFromMapping(prepared, defs, plan.id.mode === 'generate');
  const colOf = new Map<number, number>();
  const nameToCol = new Map(data.headers.map((n, i) => [n, i]));
  for (const c of columns) { const k = nameToCol.get(c.name.trim()); if (c.include && k !== undefined) colOf.set(c.index, k); }
  const byCol = new Map(data.steps.map((s) => [s.col, s]));
  const stepOf = (index: number) => { const k = colOf.get(index); return k === undefined ? undefined : byCol.get(k); };
  const ordered: Step[] = [];
  for (const index of plan.order) { const s = stepOf(index); if (s && !ordered.includes(s)) ordered.push(s); }
  for (const s of data.steps) if (!ordered.includes(s)) ordered.push(s);
  for (const c of columns) { const s = stepOf(c.index); if (s) { s.required = c.required; s.deps = [...new Set((plan.deps[c.index] ?? []).map((d) => colOf.get(d)).filter((x): x is number => x !== undefined && x !== s.col))]; } }
  const layout: LayoutItem[] = columns.flatMap((c) => { const k = colOf.get(c.index); return c.include && k !== undefined && c.group.trim() ? [{ col: k, group: c.group.trim(), width: 'half' as const }] : []; });
  const help = columns.flatMap((c) => { const k = colOf.get(c.index); return c.include && k !== undefined && (c.help.trim() || c.values.trim()) ? [{ col: k, text: c.help.trim(), values: c.values.trim() }] : []; });
  return validate({ ...data, steps: ordered, ...(layout.length ? { layout } : {}), ...(help.length || plan.intro.trim() ? { help: { intro: plan.intro.trim(), fields: help } } : {}) });
}

export { prepareSheet };
