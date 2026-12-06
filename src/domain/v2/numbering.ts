// Number ranges ("Nummernkreise"): IDs such as AP-{YYYY}-{SEQ:4}. Pure functions on an explicit state; the caller stores the state
// in one transaction together with the object, so that a number is never issued twice or reused.
// Offline delegation: a block of numbers is reserved for a delegation; the main counter skips it.

export interface Counter {
  schema: string;
  start: number;
  step: number;
  /** Last number issued or reserved. */
  last: number;
  /** 'Jährlich': the sequence restarts at `start` in a new year. 'Nie': never. */
  reset: 'Nie' | 'Jährlich';
  /** Year of `last` (needed for yearly reset). */
  year?: number;
  reservations: Reservation[];
}
export interface Reservation { delegation: string; from: number; to: number; year?: number; used: number[]; /** Closed reservations accept no more returned numbers; the numbers stay burnt. */ closed?: boolean }

const TOKEN = /\{(YYYY|SEQ:(\d+))\}/g;
export const digitsOf = (schema: string): number => Number(/\{SEQ:(\d+)\}/.exec(schema)?.[1] ?? 0);

export function schemaProblem(schema: string): string | null {
  if (!/^[^{}]*(\{(YYYY|SEQ:\d+)\}[^{}]*)+$/.test(schema)) return 'Schema darf nur {YYYY} und {SEQ:n} enthalten';
  const seq = schema.match(/\{SEQ:\d+\}/g) ?? [];
  if (seq.length !== 1) return 'Genau ein {SEQ:n} ist nötig';
  const n = digitsOf(schema);
  if (n < 1 || n > 9) return 'SEQ braucht 1 bis 9 Stellen';
  if ((schema.match(/\{YYYY\}/g) ?? []).length > 1) return '{YYYY} höchstens einmal';
  return null;
}

export function format(schema: string, seq: number, year: number): string {
  const n = digitsOf(schema);
  if (seq < 0 || seq >= 10 ** n) throw new Error('Überlauf: ' + seq + ' passt nicht in ' + n + ' Stellen');
  return schema.replace(TOKEN, (_, t: string, w?: string) => (t === 'YYYY' ? String(year).padStart(4, '0') : String(seq).padStart(Number(w), '0')));
}

/** Reads year and sequence from an ID that follows the schema; null if it does not match. */
export function parseId(schema: string, id: string): { seq: number; year?: number } | null {
  const escaped = schema.replace(/[.*+?^$()|[\]\\]/g, '\\$&');
  const re = new RegExp('^' + escaped.replace(/\{YYYY\}/, '(?<y>\\d{4})').replace(/\{SEQ:\d+\}/, '(?<s>\\d+)') + '$');
  const m = re.exec(id);
  if (!m?.groups) return null;
  return { seq: Number(m.groups['s']), ...(m.groups['y'] ? { year: Number(m.groups['y']) } : {}) };
}

export const newCounter = (schema: string, over: Partial<Counter> = {}): Counter => {
  const p = schemaProblem(schema);
  if (p) throw new Error(p);
  const start = over.start ?? 1;
  return { schema, start, step: 1, last: start - (over.step ?? 1), reset: 'Nie', reservations: [], ...over };
};

/** Where the sequence continues in `year`: yearly reset starts over in a new year. */
function base(c: Counter, year: number): number {
  return c.reset === 'Jährlich' && c.year !== undefined && c.year !== year ? c.start - c.step : c.last;
}
/** Next free number, skipping reserved blocks of the same year. Never returns a number that was issued or reserved. */
export function nextNumber(c: Counter, year: number): { id: string; counter: Counter } {
  let seq = base(c, year) + c.step;
  const blocks = c.reservations.filter((r) => c.reset === 'Nie' || r.year === year);
  for (let moved = true; moved;) { moved = false; for (const r of blocks) if (seq >= r.from && seq <= r.to) { seq = r.to + c.step; moved = true; } }
  const id = format(c.schema, seq, year); // throws on overflow, before any state is changed
  return { id, counter: { ...c, last: seq, year } };
}

/** Reserves `count` numbers for a delegation. */
export function reserve(c: Counter, delegation: string, count: number, year: number): { reservation: Reservation; counter: Counter } {
  if (!Number.isInteger(count) || count < 1) throw new Error('Anzahl muss eine positive ganze Zahl sein');
  if (c.reservations.some((r) => r.delegation === delegation)) throw new Error('Für ' + delegation + ' besteht schon eine Reservierung');
  const from = base(c, year) + c.step, to = from + (count - 1) * c.step;
  format(c.schema, to, year); // overflow check
  const reservation: Reservation = { delegation, from, to, year, used: [] };
  return { reservation, counter: { ...c, last: to, year, reservations: [...c.reservations, reservation] } };
}

export interface Imported { id: string }
/** Checks IDs that came back from a delegation: inside the reserved block, of the right year, no repeats, none already in the project. */
export function checkReturned(c: Counter, delegation: string, ids: string[], existing: Set<string>): string[] {
  const r = c.reservations.find((x) => x.delegation === delegation);
  if (!r) return ['Für ' + delegation + ' gibt es keine Reservierung'];
  const problems: string[] = [], seen = new Set<string>();
  for (const id of ids) {
    const p = parseId(c.schema, id);
    if (!p) problems.push(`${id}: passt nicht zum Schema`);
    else if (p.seq < r.from || p.seq > r.to || (p.seq - r.from) % c.step !== 0 || (r.year !== undefined && p.year !== undefined && p.year !== r.year)) problems.push(`${id}: liegt außerhalb der reservierten Nummern`);
    else if (r.closed) problems.push(`${id}: Die Reservierung ist geschlossen`);
    else if (r.used.includes(p.seq)) problems.push(`${id}: wurde schon übernommen`);
    if (seen.has(id)) problems.push(`${id}: kommt mehrfach vor`);
    if (existing.has(id)) problems.push(`${id}: gibt es im Projekt schon`);
    seen.add(id);
  }
  return problems;
}
/** Marks returned IDs as used so that they are never issued again. Call only when `checkReturned` found nothing. */
export function accept(c: Counter, delegation: string, ids: string[]): Counter {
  return { ...c, reservations: c.reservations.map((r) => (r.delegation === delegation ? { ...r, used: [...r.used, ...ids.map((id) => parseId(c.schema, id)!.seq)] } : r)) };
}
