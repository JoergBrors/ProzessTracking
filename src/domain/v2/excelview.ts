// Native Excel usability of the master workbook: drop-downs (static, dynamic, dependent), named ranges, data validations,
// frozen header, filter, coloured headers (editable / locked), highlight of empty mandatory cells.
// Pure description; the writer is src/service/xlsx.ts. Excel is only a convenience: every value is checked again on import.
import type { ProjectData } from '../model.js';
import type { CellFormula, NamedRange, SheetView, Validation } from '../../service/xlsx.js';
import { recomputeRow } from './definitions.js';
import { entriesOf } from './lists.js';

/** `kompatibel`: only functions that every Excel version knows. `excel365`: additionally regex checks via REGEXTEST (Microsoft 365, Excel 2024+). */
export type ExcelProfile = 'kompatibel' | 'excel365';
export const EXCEL_PROFILES: ExcelProfile[] = ['kompatibel', 'excel365'];
export const HELPER_SHEET = 'Auswahllisten';

const MAX_SERIAL = 2958465; // 9999-12-31
const colName = (i: number) => { let s = '', n = i + 1; while (n > 0) { s = String.fromCharCode(65 + ((n - 1) % 26)) + s; n = Math.floor((n - 1) / 26); } return s; };
const q = (s: string) => s.replace(/"/g, '""');

const NUMERIC = ['Zahl', 'Währung', 'Prozent'];
/**
 * The formula fields as Excel formulas for the work sheet. Only where Excel gives the same result as the app: every operand is a number
 * column or another translated formula, and the stored value equals the calculated one. All other formula cells stay fixed values
 * (documented fallback); the app recalculates every formula on import.
 */
export function excelFormulas(data: ProjectData): CellFormula[] {
  const defs = data.defs;
  if (!defs?.formulas.length) return [];
  const type = (col: number) => defs.fields.find((f) => f.col === col)?.type;
  const target = new Map(defs.formulas.map((f) => [f.col, f]));
  const known = new Map<number, boolean>();
  const usable = (col: number): boolean => {
    const f = target.get(col);
    if (!f) return NUMERIC.includes(type(col) ?? '');
    let ok = known.get(col);
    if (ok === undefined) { known.set(col, false); ok = [...f.expr.matchAll(/\[#(\d+)\]/g)].every((m) => usable(Number(m[1]))); known.set(col, ok); }
    return ok;
  };
  const computed = data.rows.map((r) => recomputeRow(defs, r));
  // A reference to another formula is replaced by that formula with its 8 internal decimals, exactly as the app calculates a chain;
  // the rounded value of the other cell is never used as an operand.
  // Both walks are memoised and stop at the limit while expanding, so a chain that doubles at every step costs no more than a short one.
  const MAX = 6500;
  const seenLeaves = new Map<number, Set<number>>();
  const leaves = (col: number): Set<number> => {
    let out = seenLeaves.get(col);
    if (!out) {
      const f = target.get(col);
      out = f ? new Set([...f.expr.matchAll(/\[#(\d+)\]/g)].flatMap((m) => [...leaves(Number(m[1]))])) : new Set([col]);
      seenLeaves.set(col, out);
    }
    return out;
  };
  const bodies = new Map<number, string | null>();
  const body = (col: number, depth: number): string | null => {
    const known = bodies.get(col);
    if (known !== undefined) return known;
    let length = 0, failed = depth > 30; // Excel allows 64 nested functions
    const text = failed ? '' : target.get(col)!.expr.replace(/\s+/g, '').replace(/\[#(\d+)\]/g, (_, i: string) => {
      const n = Number(i), inner = failed || !target.has(n) ? null : body(n, depth + 1);
      // a percent cell holds the share; the app calculates with the percentage
      const piece = !target.has(n) ? (type(n) === 'Prozent' ? `(${colName(n)}{r}*100)` : `${colName(n)}{r}`) : inner === null ? ((failed = true), '') : `(ROUND(${inner},8))`;
      length += piece.length;
      if (length > MAX) failed = true;
      return failed ? '' : piece;
    });
    const out = failed || text.length > MAX ? null : text;
    bodies.set(col, out);
    return out;
  };
  // numbers Excel cannot hold exactly are written as text; the formula of such a row would not see them
  const exact = (v: string) => !/^-?\d+(\.\d+)?$/.test(v) || (v.replace(/^-/, '').replace('.', '').replace(/^0+(?=\d)/, '').length <= 15 && !/^-?0\d/.test(v));
  return defs.formulas.filter((f) => usable(f.col)).flatMap((f) => {
    const text = body(f.col, 0);
    if (text === null) return []; // documented fallback: the values stay fixed, the app calculates on import
    const columns = [...leaves(f.col)], refs = columns.map((c) => `${colName(c)}{r}`);
    const rounded = `IFERROR(ROUND(${text},${type(f.col) === 'Formel' ? 2 : 8}),"")`;
    const formula = refs.length ? `IF(COUNT(${refs.join(',')})<${refs.length},"",${rounded})` : rounded;
    if (formula.length > 7000) return [];
    return [{ col: f.col, formula, rows: data.rows.map((r, i) => (r[f.col] ?? '') === (computed[i]![f.col] ?? '') && columns.every((c) => exact((r[c] ?? '').trim())) && !(Math.abs(Number(computed[i]![f.col])) >= 1e15)) }];
  });
}

export interface ExcelView { views: Record<string, SheetView>; names: NamedRange[]; helper?: string[][] }

export function excelView(data: ProjectData, sheets: Record<string, string[][]>, profile: ExcelProfile = 'kompatibel'): ExcelView {
  const defs = data.defs;
  const views: Record<string, SheetView> = {};
  // generic usability for every sheet
  for (const [name, rows] of Object.entries(sheets)) {
    const widths = (rows[0] ?? []).map((_, c) => Math.min(50, Math.max(10, ...rows.slice(0, 60).map((r) => Math.min(50, (r[c] ?? '').length + 2)))));
    views[name] = { freeze: true, filter: rows.length > 1, widths };
  }
  const names: NamedRange[] = [];
  let helper: string[][] | undefined;
  const wp = views['Arbeitspakete'];
  if (!wp) return { views, names };
  const heads: ('edit' | 'locked')[] = data.headers.map((_, c) => (c === data.id || defs?.formulas.some((f) => f.col === c) || defs?.fields.find((f) => f.col === c)?.type === 'Auto-ID' ? 'locked' : 'edit'));
  wp.heads = heads;
  if (!defs) return { views, names };
  wp.formulas = excelFormulas(data);

  // ---- helper sheet: one column per list (active entries), plus one column per parent entry for dependent lists
  const columns: { header: string; values: string[] }[] = [];
  const listKey = new Map<string, string>();
  const addName = (name: string, colIndex: number, count: number) => names.push({ name, ref: `'${HELPER_SHEET}'!$${colName(colIndex)}$2:$${colName(colIndex)}$${Math.max(2, count + 1)}` });
  defs.lists.forEach((l, i) => {
    const key = 'L_' + (l.id.replace(/\W/g, '_') || 'x') + '_' + i;
    listKey.set(l.id, key);
    const values = entriesOf(defs.entries, l.id).filter((e) => e.active).map((e) => e.display);
    addName(key, columns.length, values.length);
    columns.push({ header: l.name, values });
  });
  const validations: Validation[] = [];
  const prompts = new Map(data.help?.fields.map((f) => [f.col, f.text]) ?? []);
  for (const f of defs.fields) {
    const prompt = (prompts.get(f.col) ?? '').slice(0, 250) || undefined;
    const base = { col: f.col, ...(prompt ? { prompt } : {}) };
    const regex = f.regex ? defs.regexes.find((r) => r.id === f.regex) : undefined;
    const cell = `${colName(f.col)}2`;
    if (f.list && ['Einzelauswahl', 'Status', 'Referenz'].includes(f.type) && listKey.has(f.list)) {
      const parentField = f.parent !== undefined ? defs.fields.find((p) => p.col === f.parent) : undefined;
      if (parentField?.list && listKey.has(parentField.list)) {
        // dependent: the children of the chosen parent; the parent entry is found by its position in the active parent list
        const parents = entriesOf(defs.entries, parentField.list).filter((e) => e.active);
        parents.forEach((p, i) => {
          const kids = entriesOf(defs.entries, f.list!).filter((e) => e.active && e.parent === p.id).map((e) => e.display);
          const name = `D_${f.col}_${i + 1}`;
          addName(name, columns.length, kids.length);
          columns.push({ header: `${data.headers[f.col]} / ${p.display}`, values: kids });
        });
        validations.push({ ...base, kind: 'list', formula: `INDIRECT("D_${f.col}_"&MATCH(${colName(f.parent!)}2,${listKey.get(parentField.list)},0))`, error: 'Bitte einen Wert aus der Auswahl wählen (abhängig vom gewählten Obergruppenwert).' });
      } else validations.push({ ...base, kind: 'list', formula: listKey.get(f.list)!, error: `Bitte einen Wert aus der Liste „${defs.lists.find((l) => l.id === f.list)?.name}“ wählen.` });
    } else if (f.type === 'Ja/Nein') validations.push({ ...base, kind: 'list', formula: '"Ja,Nein"', error: 'Ja oder Nein' });
    else if (['Zahl', 'Währung', 'Prozent'].includes(f.type)) validations.push({ ...base, kind: 'decimal', formula: '-1E+15', formula2: '1E+15', error: 'Bitte eine Zahl eingeben.' });
    else if (f.type === 'Datum') validations.push({ ...base, kind: 'date', formula: '1', formula2: String(MAX_SERIAL), error: 'Bitte ein Datum eingeben (JJJJ-MM-TT).' });
    else if (regex && profile === 'excel365' && regex.pattern.length <= 200) validations.push({ ...base, kind: 'custom', formula: `_xlfn.REGEXTEST(${cell}&"","${q(regex.pattern)}")`, error: regex.error });
    else if (regex) validations.push({ ...base, kind: 'custom', formula: 'TRUE', prompt: `Erwartet: ${regex.error} (Muster ${regex.pattern})`.slice(0, 250) }); // fallback: input hint only, checked on import
    else if (prompt) validations.push({ ...base, kind: 'custom', formula: 'TRUE' });
  }
  wp.validations = validations;
  wp.mandatory = defs.fields.filter((f) => f.mandatory).map((f) => f.col);
  if (columns.length) {
    const height = Math.max(...columns.map((c) => c.values.length), 0);
    helper = [columns.map((c) => c.header), ...Array.from({ length: height }, (_, r) => columns.map((c) => c.values[r] ?? ''))];
  }
  return { views, names, ...(helper ? { helper } : {}) };
}
