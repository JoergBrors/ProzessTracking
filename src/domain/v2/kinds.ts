// Which kind of value a column holds. The process template decides for status, yes/no and approval steps; otherwise the field definition
// decides, and only without one the input kind of the step. Editors, explanations, delegation files and sorting all ask here.
import type { Kind, ProjectData } from '../model.js';
import { dateKey, kindOf, numberValue } from '../values.js';
import { parseValue, type ValueType } from './fieldtypes.js';
import type { Definitions, FieldDef } from './definitions.js';

const BY_TYPE: Record<string, Kind> = { Datum: 'date', Zahl: 'number', 'Währung': 'number', Prozent: 'number', 'Ja/Nein': 'yesno' };

export const fieldDef = (data: ProjectData, col: number): FieldDef | undefined => data.defs?.fields.find((f) => f.col === col);

export function columnKind(data: ProjectData, col: number): Kind {
  const step = data.steps.find((t) => t.col === col), own = step ? kindOf(step) : 'text';
  if (step && (own === 'status' || own === 'yesno' || own === 'approval')) return own;
  const def = fieldDef(data, col);
  return def ? BY_TYPE[def.type] ?? 'text' : own;
}

/** One comparable form of a value, so that "1234.50" and "1234.5" or "15.03.2027" and "2027-03-15" are the same. */
export function sameForm(data: ProjectData, col: number, value: string): string {
  const def = fieldDef(data, col), kind = columnKind(data, col);
  if (def && BY_TYPE[def.type]) {
    const p = parseValue(def.type as ValueType, value, 'datei');
    return p.ok ? p.value : value;
  }
  if (kind === 'date') return dateKey(value) ?? value;
  if (kind === 'number') { const n = numberValue(value); return Number.isFinite(n) ? String(n) : value; }
  return value;
}

/**
 * After a change of the field type, stored values that can be read without doubt take the new form (15.03.2027 becomes a date).
 * Everything else stays as it is and is reported by definitionImpact.
 */
export function convertValues(former: Definitions | undefined, next: Definitions, rows: string[][], id: number): { rows: string[][]; converted: number } {
  const changed = next.fields.filter((f) => f.col !== id && BY_TYPE[f.type] && former?.fields.find((x) => x.col === f.col)?.type !== f.type);
  let converted = 0;
  if (!changed.length) return { rows, converted };
  const out = rows.map((row) => {
    const r = row.slice();
    for (const f of changed) {
      const value = r[f.col] ?? '';
      const numeric = BY_TYPE[f.type] === 'number';
      // "1.234" may mean one thousand or a decimal number
      if (!value.trim() || (numeric && /^[+-]?\d{1,3}\.\d{3}$/.test(value.trim()))) continue;
      const p = parseValue(f.type as ValueType, value);
      const exact = numeric && /^-?\d+(\.\d+)?$/.test(value.trim()) ? parseValue(f.type as ValueType, value, 'datei') : p;
      if (!exact.ok || exact.value === value) continue;
      // a currency keeps two decimals: never round silently
      if (f.type === 'Währung' && /[.,]\d{3,}\s*(€|EUR)?$/i.test(value.trim())) continue;
      r[f.col] = exact.value;
      converted++;
    }
    return r;
  });
  return { rows: out, converted };
}
