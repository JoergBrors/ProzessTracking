// The one interpretation of a numeric Excel cell: raw value + number format + date system -> canonical text (ADR 0023).
// The XLSX reader only delivers these three; it has no rules of its own.

const BUILTIN: Record<number, string> = { 9: '0%', 10: '0.00%', 14: 'yyyy-mm-dd', 15: 'd-mmm-yy', 16: 'd-mmm', 17: 'mmm-yy', 18: 'h:mm', 19: 'h:mm:ss', 20: 'h:mm', 21: 'h:mm:ss', 22: 'yyyy-mm-dd h:mm', 45: 'mm:ss', 46: '[h]:mm:ss', 47: 'mm:ss.0' };
export type CellKind = 'number' | 'percent' | 'date' | 'time' | 'zeros';

/** What a number format means. Quoted and escaped characters are text, so the former app format `0.0# "%"` is a plain number. */
export function formatKind(id: number, code = BUILTIN[id] ?? ''): CellKind {
  const duration = /\[(h+|m+|s+)\]/i.test(code);
  const plain = code.replace(/"[^"]*"|\\.|\[[^\]]*\]|_.|\*./g, '').split(';')[0]!;
  if (/^general$/i.test(plain)) return 'number';
  if (plain.includes('%')) return 'percent';
  if (/[yd]/i.test(plain)) return 'date';
  if (duration || /[hs]/i.test(plain)) return 'time';
  if (/m/i.test(plain)) return 'date';
  return /^00+$/.test(code) ? 'zeros' : 'number';
}

const pad = (n: number) => String(n).padStart(2, '0');
const clock = (days: number) => { const minutes = Math.round(days * 1440); return `${pad(Math.floor(minutes / 60))}:${pad(minutes % 60)}`; };

/**
 * `typed`: dates become ISO text (master and delegation files); otherwise a date stays a serial of the 1900 system (import wizard).
 * Nothing is cut off: a time of day stays visible and is then refused by a date field.
 */
export function numericCell(raw: string, kind: CellKind, options: { date1904?: boolean; typed?: boolean; code?: string } = {}): string {
  const text = raw.trim();
  if (!/^-?\d+(\.\d+)?([eE][+-]?\d+)?$/.test(text)) return raw;
  const value = Number(text);
  // more digits than a number holds: an identifier, kept as written
  if (/^-?\d{16,}$/.test(text)) return text;
  if (kind === 'percent') return String(Number((value * 100).toPrecision(15)));
  if (kind === 'zeros' && Number.isInteger(value) && value >= 0) return String(value).padStart(options.code!.length, '0');
  if (kind === 'time') return clock(value);
  if (kind === 'date' && value >= 0 && value < 2958466) {
    const serial = options.date1904 ? value + 1462 : value;
    if (!options.typed) return String(serial);
    const day = Math.floor(serial);
    if (day === 60) return '1900-02-29'; // Excel's day that never existed: refused by every date field
    const iso = new Date(Date.UTC(1899, 11, day < 60 ? 31 : 30) + day * 86400000).toISOString().slice(0, 10);
    return serial === day ? iso : `${iso} ${clock(serial - day)}`;
  }
  return options.typed ? String(value) : raw;
}
