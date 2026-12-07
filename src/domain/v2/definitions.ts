// V2 project definitions: field types, lists, regular expressions, formulas and number ranges of one project.
// Stored with the project (meta key "defs:<uuid>", part of ProjectData), so that backups, .ptdb files and JSON exports carry them.
// Fields are referenced by column index (columns are only ever appended); formulas refer to columns as [#3] so that renaming a field cannot break them.
import { FIELD_TYPES, regexProblem } from './contract.js';
import { computeRow, orderFormulas, references, roundAway } from './formula.js';
import { parseValue, VALUE_TYPES, type Source, type ValueType } from './fieldtypes.js';
import { resolve, resolveMany, type ListEntry } from './lists.js';
import { schemaProblem, type Counter } from './numbering.js';

/** Longer texts are not matched against a pattern, which bounds the run time. */
export const REGEX_INPUT_MAX = 500;
export interface FieldDef {
  col: number; type: string; mandatory?: boolean; default?: string;
  list?: string; /** column of the parent field for a dependent list */ parent?: number; regex?: string; counter?: string;
}
export interface RegexDef { id: string; pattern: string; error: string }
export interface FormulaDef { id: string; col: number; expr: string }
export interface CounterDef extends Counter { id: string; name: string }
export interface Definitions {
  v: 1;
  fields: FieldDef[];
  lists: { id: string; name: string; /** master data kind (team, employee, location …), informational */ kind?: string }[];
  entries: ListEntry[];
  regexes: RegexDef[];
  formulas: FormulaDef[];
  counters: CounterDef[];
  /** Formulas over the whole project: kept and written back unchanged, never calculated. */
  projectFormulas?: string[][];
}
/** Kinds of master data a list can represent. Lists keep stable entry ids, can be deactivated instead of deleted and can depend on a parent list. */
export const MASTER_DATA_KINDS = ['Team', 'Mitarbeiter', 'Verantwortlicher', 'Standort', 'Abteilung', 'Dienstleister', 'Lieferant', 'Gewerk', 'Priorität', 'Statuswert', 'Ressource', 'Kostenstelle', 'Risikokategorie'];
export const emptyDefinitions = (): Definitions => ({ v: 1, fields: [], lists: [], entries: [], regexes: [], formulas: [], counters: [] });
export const LIMITS = { fields: 250, lists: 100, entries: 5000, regexes: 100, formulas: 100, counters: 20, text: 200 };

const isId = (s: unknown) => typeof s === 'string' && /^[A-Za-z0-9_-]{1,40}$/.test(s);
const str = (s: unknown, max = LIMITS.text) => typeof s === 'string' && s.length <= max;

/** Throws an Error with a readable message for the first problem. `headers` are the project's column names. */
export function validateDefinitions(input: unknown, headers: string[]): Definitions {
  const d = input as Definitions;
  const fail = (m: string): never => { throw new Error('Ungültige Felddefinitionen: ' + m); };
  if (!d || d.v !== 1) fail('Version');
  for (const k of ['fields', 'lists', 'entries', 'regexes', 'formulas', 'counters'] as const) if (!Array.isArray(d[k])) fail(k + ' fehlt');
  const n = headers.length, col = (c: unknown) => Number.isInteger(c) && (c as number) >= 0 && (c as number) < n;
  if (d.fields.length > LIMITS.fields || d.lists.length > LIMITS.lists || d.entries.length > LIMITS.entries || d.regexes.length > LIMITS.regexes
    || d.formulas.length > LIMITS.formulas || d.counters.length > LIMITS.counters) fail('zu viele Einträge');
  const unique = (what: string, ids: unknown[]) => { if (new Set(ids).size !== ids.length) fail(what + ' sind nicht eindeutig'); };

  d.lists.forEach((l) => { if (!isId(l?.id) || !str(l.name) || !l.name.trim()) fail('Liste'); if (l.kind !== undefined && !MASTER_DATA_KINDS.includes(l.kind)) fail(`Stammdatenart „${String(l.kind).slice(0, 40)}“ unbekannt`); });
  unique('Listen-IDs', d.lists.map((l) => l.id)); unique('Listennamen', d.lists.map((l) => l.name));
  const listIds = new Set(d.lists.map((l) => l.id));
  d.entries.forEach((e) => { if (!e || !isId(e.id) || !listIds.has(e.list) || !str(e.display) || !e.display.trim() || typeof e.active !== 'boolean' || (e.parent !== undefined && !isId(e.parent))) fail('Listeneintrag'); });
  unique('Eintrags-IDs je Liste', d.entries.map((e) => e.list + '/' + e.id));
  unique('Anzeigewerte je Liste', d.entries.map((e) => e.list + '/' + e.display.trim()));

  d.regexes.forEach((r) => { if (!isId(r?.id) || !str(r.pattern, 200) || !str(r.error)) fail('Regex'); const p = regexProblem(r.pattern); if (p) fail(`Regex ${r.id}: ${p}`); });
  unique('Regex-IDs', d.regexes.map((r) => r.id));
  const regexIds = new Set(d.regexes.map((r) => r.id));

  d.counters.forEach((c) => {
    if (!isId(c?.id) || !str(c.name)) fail('Nummernkreis');
    const p = schemaProblem(c.schema); if (p) fail(`Nummernkreis ${c.id}: ${p}`);
    if (![c.start, c.step, c.last].every(Number.isInteger) || c.step < 1 || c.start < 0 || !['Nie', 'Jährlich'].includes(c.reset) || !Array.isArray(c.reservations)) fail(`Nummernkreis ${c.id}: Werte`);
    if (c.year !== undefined && !Number.isInteger(c.year)) fail(`Nummernkreis ${c.id}: Jahr`);
    for (const r of c.reservations) if (!r || !str(r.delegation) || !Number.isInteger(r.from) || !Number.isInteger(r.to) || r.to < r.from || !Array.isArray(r.used)) fail(`Nummernkreis ${c.id}: Reservierung`);
  });
  unique('Nummernkreis-IDs', d.counters.map((c) => c.id));
  const counterIds = new Set(d.counters.map((c) => c.id));

  d.fields.forEach((f) => {
    if (!f || !col(f.col) || !FIELD_TYPES.includes(f.type)) fail('Feld ' + (f?.col ?? '?'));
    const name = headers[f.col]!;
    if (f.list !== undefined && !listIds.has(f.list)) fail(`${name}: Liste „${f.list}“ gibt es nicht`);
    if (['Einzelauswahl', 'Mehrfachauswahl', 'Status', 'Referenz'].includes(f.type) && f.list === undefined) fail(`${name}: Auswahlfeld braucht eine Liste`);
    if (f.parent !== undefined && (!col(f.parent) || f.parent === f.col)) fail(`${name}: Obergruppe ungültig`);
    if (f.regex !== undefined && !regexIds.has(f.regex)) fail(`${name}: Regex „${f.regex}“ gibt es nicht`);
    if (f.counter !== undefined && (!counterIds.has(f.counter) || f.type !== 'Auto-ID')) fail(`${name}: Nummernkreis nur für Auto-ID und nur ein vorhandener`);
    if (f.default !== undefined && !str(f.default, 1000)) fail(`${name}: Standardwert`);
    if (f.default && (VALUE_TYPES as readonly string[]).includes(f.type)) {
      const p = parseValue(f.type as ValueType, f.default, 'datei');
      if (!p.ok) fail(`${name}: Standardwert – ${p.error}`);
    } else if (f.default && f.list !== undefined && f.parent === undefined) {
      const r = f.type === 'Mehrfachauswahl' ? resolveMany(d.entries, f.list, f.default) : resolve(d.entries, f.list, f.default);
      if (!r.ok) fail(`${name}: Standardwert – ${r.error}`);
    }
    const rx = f.default ? d.regexes.find((r) => r.id === f.regex) : undefined;
    if (rx && !new RegExp(rx.pattern).test(f.default!)) fail(`${name}: Standardwert entspricht nicht dem Muster`);
  });
  unique('Felder', d.fields.map((f) => f.col));

  d.formulas.forEach((f) => {
    if (!isId(f?.id) || !col(f.col) || !str(f.expr, 500)) fail('Formel');
    if (d.fields.find((x) => x.col === f.col)?.type !== 'Formel') fail(`Formel ${f.id}: Ziel „${headers[f.col]}“ ist kein Formelfeld`);
    for (const r of references(f.expr)) if (!/^#\d+$/.test(r) || !col(Number(r.slice(1)))) fail(`Formel ${f.id}: Verweis [${r}] ungültig`);
  });
  unique('Formelziele', d.formulas.map((f) => f.col)); unique('Formel-IDs', d.formulas.map((f) => f.id));
  if (d.projectFormulas !== undefined && (!Array.isArray(d.projectFormulas) || d.projectFormulas.length > LIMITS.formulas || d.projectFormulas.some((r) => !Array.isArray(r) || r.length > 5 || r.some((x) => !str(x, 500))))) fail('Projektformeln');
  try { orderFormulas(d.formulas.map((f) => ({ field: '#' + f.col, expr: f.expr }))); } catch (e) { fail((e as Error).message); }
  return d;
}

/** Formula text with field names ([Budget]) to the stored form with columns ([#13]). Unknown names throw. */
export function exprFromNames(expr: string, headers: string[]): string {
  return expr.replace(/\[([^\]]+)\]/g, (_, name: string) => { const i = headers.indexOf(name); if (i < 0) throw new Error(`Feld „${name}“ gibt es nicht`); return `[#${i}]`; });
}
export const exprToNames = (expr: string, headers: string[]): string => expr.replace(/\[#(\d+)\]/g, (_, i: string) => `[${headers[Number(i)] ?? '?'}]`);

/** Checks and normalizes one input value against the field definition. Returns the canonical text or an error message. */
export function checkCell(defs: Definitions, headers: string[], row: string[], col: number, raw: string, source: Source = 'eingabe'): { ok: true; value: string } | { ok: false; error: string } {
  const f = defs.fields.find((x) => x.col === col), name = headers[col]!;
  if (!f) return { ok: true, value: raw };
  const err = (error: string) => ({ ok: false as const, error: `${name}: ${error}` });
  let value = raw;
  if (raw.trim() === '') return f.mandatory ? err('Pflichtfeld') : { ok: true, value: '' };
  if (f.type === 'Formel' || f.type === 'Auto-ID') return err('wird berechnet bzw. vergeben und ist nicht von Hand änderbar');
  if ((VALUE_TYPES as readonly string[]).includes(f.type)) { // an unchanged stored value is canonical and is never read again as German input
    const p = parseValue(f.type as ValueType, raw, raw === row[col] ? 'datei' : source); if (!p.ok) return err(p.error); value = p.value; }
  else if (f.list !== undefined) {
    const parentId = f.parent === undefined ? undefined : resolve(defs.entries, defs.fields.find((x) => x.col === f.parent)?.list ?? '', row[f.parent] ?? '');
    if (parentId && !parentId.ok) return err('Obergruppe zuerst wählen');
    if (f.type === 'Mehrfachauswahl') { const r = resolveMany(defs.entries, f.list, raw, parentId?.ok ? parentId.entry.id : undefined); if (!r.ok) return err(r.error); value = raw.split(';').map((s) => s.trim()).filter(Boolean).join('; '); }
    else { const r = resolve(defs.entries, f.list, raw, parentId?.ok ? parentId.entry.id : undefined); if (!r.ok) return err(r.error); value = r.entry.display; }
  }
  if (f.regex !== undefined) { const rx = defs.regexes.find((r) => r.id === f.regex)!; if (value.length > REGEX_INPUT_MAX) return err(`Mit Muster höchstens ${REGEX_INPUT_MAX} Zeichen`); if (!new RegExp(rx.pattern).test(value)) return err(rx.error || 'entspricht nicht dem Muster'); }
  return { ok: true, value };
}

/** Dependent fields whose value no longer fits the value of their parent field. */
export function dependencyProblems(defs: Definitions, headers: string[], row: string[]): { col: number; error: string }[] {
  return defs.fields.filter((f) => f.parent !== undefined && (row[f.col] ?? '').trim() !== '').flatMap((f) => {
    const r = checkCell(defs, headers, row, f.col, row[f.col]!, 'datei');
    return r.ok ? [] : [{ col: f.col, error: r.error }];
  });
}

/** A complete new object: defaults first, then every field is checked against the whole row. Missing mandatory values are reported. */
export function checkRow(defs: Definitions, headers: string[], input: string[], id: number, source: Source, /** columns the source can fill; a mandatory field outside of them stays open */ given?: Set<number>): { row: string[]; errors: string[] } {
  const filled = withDefaults(defs, input), row = filled.slice(), errors: string[] = [];
  for (let col = 0; col < headers.length; col++) {
    const f = defs.fields.find((x) => x.col === col);
    if (col === id || !f || f.type === 'Formel' || (f.type === 'Auto-ID' && !filled[col]) || (given && !given.has(col) && !filled[col])) continue;
    const r = checkCell(defs, headers, filled, col, filled[col] ?? '', source);
    if (r.ok) row[col] = r.value; else errors.push(r.error);
  }
  return { row: recomputeRow(defs, row), errors };
}

/** Stored values that would not be valid any more under changed definitions. Nothing is changed. */
export function definitionImpact(defs: Definitions, headers: string[], rows: string[][], id: number, former?: Definitions): { object: string; error: string }[] {
  const out: { object: string; error: string }[] = [];
  for (const row of rows) for (const f of defs.fields) {
    const value = row[f.col] ?? '';
    if (f.col === id || f.type === 'Formel' || f.type === 'Auto-ID' || value.trim() === '') continue;
    const r = checkCell(defs, headers, row, f.col, value, 'datei');
    if (!r.ok && (!former || checkCell(former, headers, row, f.col, value, 'datei').ok)) out.push({ object: row[id] ?? '', error: r.error });
  }
  return out;
}

/** A renamed list entry (same id) takes its stored values with it, including multiple choices and defaults. */
export function renameEntries(former: Definitions | undefined, next: Definitions, rows: string[][]): { rows: string[][]; defs: Definitions } {
  const renamed = new Map<string, Map<string, string>>();
  for (const e of next.entries) {
    const old = former?.entries.find((x) => x.list === e.list && x.id === e.id);
    if (old && old.display !== e.display) (renamed.get(e.list) ?? renamed.set(e.list, new Map()).get(e.list)!).set(old.display, e.display);
  }
  if (!renamed.size) return { rows, defs: next };
  const change = (f: FieldDef, value: string) => {
    const names = f.list === undefined ? undefined : renamed.get(f.list);
    if (!names || !value) return value;
    return f.type === 'Mehrfachauswahl' ? value.split(';').map((v) => names.get(v.trim()) ?? v.trim()).join('; ') : names.get(value) ?? value;
  };
  return {
    rows: rows.map((r) => { const out = r.slice(); for (const f of next.fields) out[f.col] = change(f, out[f.col] ?? ''); return out; }),
    defs: { ...next, fields: next.fields.map((f) => (f.default ? { ...f, default: change(f, f.default) } : f)) },
  };
}

/** Fills empty fields that have a default value (new objects). */
export function withDefaults(defs: Definitions | undefined, row: string[]): string[] {
  if (!defs) return row;
  const out = row.slice();
  for (const f of defs.fields) if (f.default !== undefined && f.default !== '' && (out[f.col] ?? '') === '') out[f.col] = f.default;
  return out;
}

/** Decimal text without an exponent, so that a result can be an operand again. */
const plain = (v: number) => { const s = String(v); return s.includes('e-') ? v.toFixed(8).replace(/\.?0+$/, '') : s; };

/** Computes the formula fields of one row. A formula that cannot be computed (missing value, division by zero) leaves its field empty. */
export function recomputeRow(defs: Definitions | undefined, row: string[]): string[] {
  if (!defs?.formulas.length) return row;
  const out = row.slice();
  const typeOf = (col: number) => defs.fields.find((f) => f.col === col)?.type;
  const numbers: Record<string, number | null> = {};
  const read = (col: number) => { const v = (out[col] ?? '').trim(); return v !== '' && /^-?\d+(\.\d+)?$/.test(v) ? Number(v) : null; };
  for (const f of defs.fields) numbers['#' + f.col] = read(f.col);
  for (let c = 0; c < out.length; c++) if (!(('#' + c) in numbers)) numbers['#' + c] = read(c);
  const r = computeRow(defs.formulas.map((f) => ({ field: '#' + f.col, expr: f.expr })), numbers);
  for (const f of defs.formulas) {
    const v = r.values['#' + f.col];
    out[f.col] = v === null || v === undefined || r.errors['#' + f.col] ? '' : typeOf(f.col) === 'Formel' ? plain(roundAway(v, 2)) : plain(v);
  }
  return out;
}
