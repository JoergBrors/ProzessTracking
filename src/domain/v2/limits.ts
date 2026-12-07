// Limits of reading a workbook back, and the splitting of texts that do not fit into one Excel cell.
// Everything the app may write must stay readable: the limits cover the largest sheets the product limits allow.
export const importLimits = { sheets: 80, rows: 500_001, columns: 250, cell: 32_000, fileBytes: 100_000_000 };

export const TEXT_SHEET = 'Zelltext';
const PART = 30_000;
const MARK = /^\u27e6Zelltext:(\d+)\u27e7$/;
type Sheets = Record<string, string[][]>;

export function splitLong(sheets: Sheets): Sheets {
  const parts: string[][] = [];
  let id = 0;
  const out: Sheets = {};
  for (const [name, rows] of Object.entries(sheets)) {
    out[name] = rows.map((r) => (r.every((c) => c.length <= PART) ? r : r.map((c) => {
      if (c.length <= PART) return c;
      const n = ++id;
      for (let i = 0, p = 1; i < c.length; i += PART, p++) parts.push([String(n), String(p), c.slice(i, i + PART)]);
      return `\u27e6Zelltext:${n}\u27e7`;
    })));
  }
  if (parts.length) out[TEXT_SHEET] = [['ID', 'Teil', 'Inhalt'], ...parts];
  return out;
}

/** The sheets with split texts put together again; the order of the rows in the text sheet does not matter. */
export function joinLong(sheets: Sheets): Sheets {
  const table = sheets[TEXT_SHEET];
  if (!table) return sheets;
  const texts = new Map<string, [number, string][]>();
  for (const [id, part, text] of table.slice(1)) (texts.get(id!) ?? texts.set(id!, []).get(id!)!).push([Number(part), text ?? '']);
  const out: Sheets = {};
  for (const [name, rows] of Object.entries(sheets)) {
    if (name === TEXT_SHEET) continue;
    out[name] = rows.map((r) => r.map((c) => {
      const m = MARK.exec(c ?? '');
      const found = m && texts.get(m[1]!);
      return found ? [...found].sort((a, b) => a[0] - b[0]).map((x) => x[1]).join('') : c;
    }));
  }
  return out;
}
