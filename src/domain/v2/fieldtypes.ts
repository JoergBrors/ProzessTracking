// Typed field values for V2. The database keeps text; this module turns user input into one canonical text form and back.
// Canonical forms: number "1234.5", currency "1234.50", percent "12.5" (no sign), date "2027-01-12", yes/no "Ja"/"Nein".

export const VALUE_TYPES = ['Text', 'Langtext', 'Zahl', 'Währung', 'Prozent', 'Datum', 'Ja/Nein', 'URL', 'E-Mail'] as const;
export type ValueType = typeof VALUE_TYPES[number];
export const TEXT_MAX = 1000, LONGTEXT_MAX = 32000;
export type Parsed = { ok: true; value: string } | { ok: false; error: string };
const ok = (value: string): Parsed => ({ ok: true, value });
const bad = (error: string): Parsed => ({ ok: false, error });

/** German input: "1.234,56", "1234,56", "1234.56". A dot group of exactly three digits ("1.234") counts as thousands. */
export function parseDecimal(raw: string): number | null {
  const s = raw.trim().replace(/\s|€|EUR|%/gi, '');
  if (!/^[+-]?[\d.,]+$/.test(s)) return null;
  let n = s;
  if (n.includes(',')) { if (!/^[+-]?(\d+|\d{1,3}(\.\d{3})+),\d+$/.test(n)) return null; n = n.replace(/\./g, '').replace(',', '.'); }
  else if (/^[+-]?\d{1,3}(\.\d{3})+$/.test(n)) n = n.replace(/\./g, '');
  else if ((n.match(/\./g) ?? []).length > 1) return null;
  if (!/^[+-]?\d+(\.\d+)?$/.test(n)) return null;
  const v = Number(n);
  return Number.isFinite(v) && Math.abs(v) < 1e15 ? v : null;
}

const realDate = (y: number, m: number, d: number) => { const t = new Date(Date.UTC(y, m - 1, d)); return t.getUTCFullYear() === y && t.getUTCMonth() === m - 1 && t.getUTCDate() === d; };
const pad = (n: number, w = 2) => String(n).padStart(w, '0');

/** Where a value comes from: typed by a person (German notation) or read from a file or the database (canonical notation). */
export type Source = 'eingabe' | 'datei';
const decimal = (s: string, source: Source) => (source === 'datei' && /^-?\d+(\.\d+)?$/.test(s) && Math.abs(Number(s)) < 1e15 ? Number(s) : parseDecimal(s));

export function parseValue(type: ValueType, raw: string, source: Source = 'eingabe'): Parsed {
  const s = raw.trim();
  if (/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(raw)) return bad('Steuerzeichen sind nicht erlaubt');
  if (s === '') return ok('');
  switch (type) {
    case 'Text': return s.length > TEXT_MAX ? bad(`Höchstens ${TEXT_MAX} Zeichen`) : ok(s);
    case 'Langtext': return raw.length > LONGTEXT_MAX ? bad(`Höchstens ${LONGTEXT_MAX} Zeichen`) : ok(raw.replace(/\r\n?/g, '\n'));
    case 'Zahl': { const v = decimal(s, source); return v === null ? bad('Keine Zahl') : ok(String(v)); }
    case 'Währung': { const v = decimal(s, source); return v === null ? bad('Kein Betrag') : ok(v.toFixed(2)); }
    case 'Prozent': { const v = decimal(s, source); return v === null ? bad('Kein Prozentwert') : ok(String(v)); }
    case 'Datum': {
      const iso = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s), de = /^(\d{1,2})\.(\d{1,2})\.(\d{4})$/.exec(s);
      const [y, m, d] = iso ? [+iso[1]!, +iso[2]!, +iso[3]!] : de ? [+de[3]!, +de[2]!, +de[1]!] : [0, 0, 0];
      return y && realDate(y, m, d) ? ok(`${pad(y, 4)}-${pad(m)}-${pad(d)}`) : bad('Kein gültiges Datum (JJJJ-MM-TT oder TT.MM.JJJJ)');
    }
    case 'Ja/Nein': {
      const v = s.toLowerCase();
      return ['ja', 'j', 'true', '1', 'yes', 'y'].includes(v) ? ok('Ja') : ['nein', 'n', 'false', '0', 'no'].includes(v) ? ok('Nein') : bad('Ja oder Nein erwartet');
    }
    case 'URL': { try { const u = new URL(s); return u.protocol === 'http:' || u.protocol === 'https:' ? ok(u.href) : bad('Nur http und https'); } catch { return bad('Keine gültige Adresse'); } }
    case 'E-Mail': return /^[^\s@<>()]+@[^\s@<>()]+\.[^\s@<>()]{2,}$/.test(s) ? ok(s) : bad('Keine gültige E-Mail-Adresse');
  }
}

/** Canonical text to what the user sees (German formatting). Unknown or empty text is returned unchanged. */
export function formatValue(type: ValueType, canonical: string): string {
  if (canonical === '') return '';
  const group = (n: string) => n.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  const num = (v: string, min: number) => { const [i = '', f = ''] = v.replace('-', '').split('.'); return (v.startsWith('-') ? '-' : '') + group(i) + (f || min ? ',' + f.padEnd(min, '0') : ''); };
  switch (type) {
    case 'Zahl': return /^-?\d+(\.\d+)?$/.test(canonical) ? num(canonical, 0) : canonical;
    case 'Währung': return /^-?\d+(\.\d+)?$/.test(canonical) ? num(Number(canonical).toFixed(2), 2) + ' €' : canonical;
    case 'Prozent': return /^-?\d+(\.\d+)?$/.test(canonical) ? num(canonical, 0) + ' %' : canonical;
    case 'Datum': { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(canonical); return m ? `${m[3]}.${m[2]}.${m[1]}` : canonical; }
    default: return canonical;
  }
}

/** Number of a canonical value for formulas, or null. */
export const numberOf = (canonical: string): number | null => (/^-?\d+(\.\d+)?$/.test(canonical) ? Number(canonical) : null);
