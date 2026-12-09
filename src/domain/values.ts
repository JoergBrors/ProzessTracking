import type { Kind, Step } from './model.js';

export const kindOf = (t?: Step): Kind => t?.kind || 'status';

export function dateKey(v: unknown): string | null {
  const x = String(v ?? '').trim();
  if (!x) return null;
  let y: number, mo: number, d: number;
  let m = x.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (m) [y, mo, d] = [+m[1]!, +m[2]!, +m[3]!];
  else if ((m = x.match(/^(\d{1,2})\.(\d{1,2})\.(\d{4})$/))) [d, mo, y] = [+m[1]!, +m[2]!, +m[3]!];
  else if (/^\d+(?:\.\d+)?$/.test(x) && +x >= 61 && +x < 2958466) {
    return new Date((Math.floor(+x) - 25569) * 86400000).toISOString().slice(0, 10);
  } else return null;
  const z = new Date(Date.UTC(y, mo - 1, d));
  if (z.getUTCFullYear() !== y || z.getUTCMonth() !== mo - 1 || z.getUTCDate() !== d || y < 1900 || y > 9999) return null;
  return z.toISOString().slice(0, 10);
}

/**
 * A date as people type it on the keyboard: 11.10.2026, 11.10.26, 11102026, 111026, 11.10. (current year) or ISO.
 * Returns the ISO day or null. Two-digit years mean 20xx.
 */
export function typedDate(v: unknown, today = new Date()): string | null {
  const x = String(v ?? '').trim();
  // Six or eight digits without separators are typed days (111026), not Excel serial numbers.
  const strict = /^\d{6}$|^\d{8}$/.test(x) ? null : dateKey(x);
  if (strict) return strict;
  let m = x.match(/^(\d{1,2})[.\-/ ](\d{1,2})[.\-/ ]?(\d{2}|\d{4})?$/);
  if (!m) m = x.match(/^(\d{2})(\d{2})(\d{4}|\d{2})$/);
  if (!m) return null;
  const year = m[3] ? (m[3].length === 2 ? 2000 + +m[3] : +m[3]) : today.getFullYear();
  return dateKey(`${String(year).padStart(4, '0')}-${m[2]!.padStart(2, '0')}-${m[1]!.padStart(2, '0')}`);
}

/** ISO day as German TT.MM.JJJJ; anything else unchanged. */
export function germanDate(v: unknown): string {
  const k = dateKey(v);
  return k ? `${k.slice(8)}.${k.slice(5, 7)}.${k.slice(0, 4)}` : String(v ?? '');
}

/** Local calendar day. */
export function todayKey(d = new Date()): string {
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}

export const daysBetween = (a: string, b: string) => Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / 86400000);

export function numberValue(v: unknown): number {
  const x = String(v ?? '').trim().replace(',', '.');
  return x && /^[+-]?(?:\d+(?:\.\d+)?|\.\d+)$/.test(x) ? Number(x) : NaN;
}

export function norm(v: unknown): string {
  const x = String(v ?? '').trim();
  const k = x.toLowerCase();
  if (['', 'offen', 'nicht gestartet', 'nein', 'false', '0'].includes(k)) return 'Offen';
  if (['erledigt', 'abgeschlossen', 'fertig', 'ja', 'true', '1', 'x', 'done'].includes(k)) return 'Erledigt';
  if (['in arbeit', 'in bearbeitung', 'in progress'].includes(k)) return 'In Bearbeitung';
  if (['n/a', 'na', 'nicht erforderlich', 'entfällt'].includes(k)) return 'Nicht erforderlich';
  return x;
}

export function canonical(kind: Kind, v: unknown): string {
  const x = String(v ?? '');
  if (kind === 'status') return norm(x);
  if (kind === 'date') return typedDate(x) || x;
  if (kind === 'yesno' || kind === 'approval') {
    const k = x.trim().toLowerCase();
    if (['ja', 'true', '1', 'x', 'yes', 'erledigt'].includes(k)) return 'Ja';
    if (['nein', 'false', '0', 'no'].includes(k)) return 'Nein';
  }
  return x;
}

export function validValue(kind: Kind, v: unknown): boolean {
  const x = String(v ?? '').trim();
  if (!x) return false;
  if (kind === 'date') return !!dateKey(x);
  if (kind === 'number') return Number.isFinite(numberValue(x));
  if (kind === 'yesno' || kind === 'approval') return ['Ja', 'Nein'].includes(x);
  return true;
}

export function stepStatus(t: Step | undefined, v: unknown): string {
  const kind = kindOf(t);
  const x = String(v ?? '').trim();
  if (kind === 'status') return x || 'Offen';
  if (!x) return 'Offen';
  if (!validValue(kind, x)) return 'Ungültiger Wert';
  if (kind === 'approval' && x !== 'Ja') return 'Offen';
  return 'Erledigt';
}
