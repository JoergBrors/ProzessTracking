// Controlled formula language: numbers, [Field name], + - * / and parentheses. Nothing else is accepted, nothing is executed as code.

/** Evaluates an expression. Returns the number, or a message (string) if the expression or a value is not valid. */
export function evalFormula(expr: string, value: (field: string) => number | null): number | string {
  const t = (expr.match(/\[[^\]]+\]|\d+(?:\.\d+)?|[()+\-*/]|\s+|./g) ?? []).filter((x) => !/^\s+$/.test(x));
  let i = 0;
  const fail = (m: string): never => { throw new Error(m); };
  const primary = (): number => {
    const x = t[i++];
    if (x === undefined) return fail('Ausdruck endet zu früh');
    if (x === '(') { const v = sum(); if (t[i++] !== ')') fail('Klammer fehlt'); return v; }
    if (x === '-') return -primary();
    if (/^\d/.test(x)) return Number(x);
    if (x.startsWith('[') && x.endsWith(']')) { const v = value(x.slice(1, -1)); if (v === null) fail('Feld fehlt oder ist keine Zahl: ' + x.slice(1, -1)); return v as number; }
    return fail('Nicht erlaubtes Zeichen: ' + x);
  };
  const product = (): number => { let v = primary(); while (t[i] === '*' || t[i] === '/') { const op = t[i++]; const r = primary(); if (op === '/' && r === 0) fail('Division durch null'); v = op === '*' ? v * r : v / r; } return v; };
  const sum = (): number => { let v = product(); while (t[i] === '+' || t[i] === '-') { const op = t[i++]; const r = product(); v = op === '+' ? v + r : v - r; } return v; };
  try { const v = sum(); return i < t.length ? 'Unerwartet: ' + t[i] : v; } catch (e) { return (e as Error).message; }
}

/** Field names an expression refers to. */
export const references = (expr: string): string[] => [...expr.matchAll(/\[([^\]]+)\]/g)].map((m) => m[1]!);

/** The binding rounding rule, as Excel's ROUND: half away from zero, on the decimal representation. */
export function roundAway(v: number, digits: number): number {
  const a = Math.abs(v);
  if (!Number.isFinite(v) || a >= 1e15) return v;
  // shift the decimal point in the text, also for numbers written with an exponent
  const shift = (n: number, by: number) => { const [m, e] = String(n).split('e'); return Number(m + 'e' + (Number(e ?? 0) + by)); };
  return Math.sign(v) * shift(Math.round(shift(a, digits)), -digits) || 0;
}

export interface FormulaDef { field: string; expr: string }

/** Order in which formula fields can be computed (a formula may use another formula field). Throws on a cycle. */
export function orderFormulas(defs: FormulaDef[]): FormulaDef[] {
  const byField = new Map(defs.map((d) => [d.field, d]));
  const done = new Set<string>(), active = new Set<string>(), order: FormulaDef[] = [];
  const visit = (d: FormulaDef) => {
    if (done.has(d.field)) return;
    if (active.has(d.field)) throw new Error('Formelzyklus bei „' + d.field + '“');
    active.add(d.field);
    for (const r of references(d.expr)) { const dep = byField.get(r); if (dep) visit(dep); }
    active.delete(d.field); done.add(d.field); order.push(d);
  };
  for (const d of defs) visit(d);
  return order;
}

/** Computes all formula fields of one object. `values` holds the other fields as numbers (or null). Errors are reported per field. */
export function computeRow(defs: FormulaDef[], values: Record<string, number | null>): { values: Record<string, number | null>; errors: Record<string, string> } {
  const out = { ...values }, errors: Record<string, string> = {};
  for (const d of orderFormulas(defs)) {
    const r = evalFormula(d.expr, (f) => out[f] ?? null);
    if (typeof r !== 'number' || !Number.isFinite(r)) { errors[d.field] = typeof r === 'string' ? r : 'Ergebnis ist keine endliche Zahl'; out[d.field] = null; } else out[d.field] = roundAway(r, 8);
  }
  return { values: out, errors };
}
