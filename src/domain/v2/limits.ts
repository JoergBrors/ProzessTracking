// Limits of reading a workbook back, and the splitting of texts that do not fit into one Excel cell.
// The writer checks its own file against the same numbers, so the app never produces a master file it cannot read again.
export const importLimits = { sheets: 80, rows: 500_001, columns: 250, cell: 32_000, xmlBytes: 150_000_000, fileBytes: 160_000_000, textBytes: 20_000_000 };

export const TEXT_SHEET = 'Zelltext';
const PART = 30_000;
const LEAD = '⟦Zelltext:';
/** `⟦Zelltext:id:parts:length:checksum⟧`; the form with the id only was written by one test build. */
const MARK = /^⟦Zelltext:(\d+)(?::(\d+):(\d+):([0-9a-f]{8}))?⟧$/;
type Sheets = Record<string, string[][]>;

/** FNV-1a: detects damaged or edited parts (not a protection against deliberate forgery). */
function checksum(s: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193);
  return (h >>> 0).toString(16).padStart(8, '0');
}

export function splitLong(sheets: Sheets): Sheets {
  const parts: string[][] = [];
  let id = 0;
  // a user text that looks like a reference is moved out too, so that every reference in the file is a real one
  const moved = (c: string) => c.length > PART || c.startsWith(LEAD);
  const out: Sheets = {};
  for (const [name, rows] of Object.entries(sheets)) {
    out[name] = rows.map((r) => (r.some(moved) ? r.map((c) => {
      if (!moved(c)) return c;
      const n = ++id;
      let count = 0;
      for (let i = 0; i < c.length;) {
        let end = Math.min(c.length, i + PART);
        if (end < c.length && /[\ud800-\udbff]/.test(c[end - 1]!)) end--; // never between the halves of one character
        parts.push([String(n), String(++count), c.slice(i, end)]);
        i = end;
      }
      return `${LEAD}${n}:${count}:${c.length}:${checksum(c)}⟧`;
    }) : r));
  }
  if (parts.length) out[TEXT_SHEET] = [['ID', 'Teil', 'Inhalt'], ...parts];
  return out;
}

/** The sheets with split texts put together again. Throws for missing, double, unused or changed parts; nothing is restored partially. */
export function joinLong(sheets: Sheets): Sheets {
  const table = sheets[TEXT_SHEET];
  if (!table) return sheets;
  const fail = (m: string): never => { throw new Error('Zelltext: ' + m); };
  const texts = new Map<string, Map<number, string>>();
  let size = 0;
  for (const [id, part, text] of table.slice(1)) {
    const of = texts.get(id!) ?? texts.set(id!, new Map()).get(id!)!, n = Number(part);
    if (!Number.isInteger(n) || n < 1 || of.has(n)) fail(`Teil ${part} von Text ${id} ist doppelt oder ungültig`);
    size += (text ?? '').length;
    if (size > importLimits.textBytes) fail('die ausgelagerten Texte sind zu groß');
    of.set(n, text ?? '');
  }
  const used = new Set<string>();
  const out: Sheets = {};
  for (const [name, rows] of Object.entries(sheets)) {
    if (name === TEXT_SHEET) continue;
    out[name] = rows.map((r) => r.map((c) => {
      const m = MARK.exec(c ?? '');
      if (!m) return c;
      const [, id, count, length, sum] = m, of = texts.get(id!);
      if (!of) return fail(`Text ${id} fehlt`);
      if (used.has(id!)) fail(`Text ${id} wird mehrfach verwendet`); // one expansion per text
      used.add(id!);
      const pieces = Array.from({ length: of.size }, (_, i) => of.get(i + 1) ?? fail(`Text ${id}: Teil ${i + 1} fehlt`));
      const text = pieces.join('');
      if (count && (of.size !== Number(count) || text.length !== Number(length) || checksum(text) !== sum)) fail(`Text ${id} ist unvollständig oder verändert`);
      return text;
    }));
  }
  if (used.size !== texts.size) fail('es gibt Teile ohne Verweis');
  return out;
}
