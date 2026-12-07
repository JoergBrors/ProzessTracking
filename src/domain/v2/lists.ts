// Value lists with stable entry ids. Cells show the display value; the id never changes when an entry is renamed.
export interface ListEntry { id: string; list: string; display: string; parent?: string; active: boolean }
export type Check = { ok: true; entry: ListEntry } | { ok: false; error: string };

export const entriesOf = (all: ListEntry[], list: string) => all.filter((e) => e.list === list);

/** Display values must be unique inside a list (case-sensitive, trimmed), otherwise a typed value cannot be resolved. */
export function duplicateDisplays(all: ListEntry[], list: string): string[] {
  const seen = new Set<string>(), dup = new Set<string>();
  for (const e of entriesOf(all, list)) { const k = e.display.trim(); if (seen.has(k)) dup.add(k); seen.add(k); }
  return [...dup];
}

/** Resolves a shown value to its entry. `parentId` restricts a dependent list (person → team). Inactive entries are refused for new input. */
export function resolve(all: ListEntry[], list: string, shown: string, parentId?: string): Check {
  const hits = entriesOf(all, list).filter((e) => e.display === shown.trim());
  if (hits.length === 0) return { ok: false, error: `„${shown}“ gibt es in der Liste „${list}“ nicht` };
  if (hits.length > 1) return { ok: false, error: `„${shown}“ ist in der Liste „${list}“ mehrdeutig` };
  const entry = hits[0]!;
  if (!entry.active) return { ok: false, error: `„${shown}“ ist inaktiv` };
  if (parentId !== undefined && entry.parent !== parentId) return { ok: false, error: `„${shown}“ gehört nicht zur gewählten Obergruppe` };
  return { ok: true, entry };
}

/** Entries offered for input: only active ones, restricted to a parent for a dependent list. */
export const choices = (all: ListEntry[], list: string, parentId?: string) =>
  entriesOf(all, list).filter((e) => e.active && (parentId === undefined || e.parent === parentId));

/** Multiple choice: values separated by semicolon, every one must resolve, no repeats. Returns the entry ids in input order. */
export function resolveMany(all: ListEntry[], list: string, shown: string, parentId?: string): { ok: true; ids: string[] } | { ok: false; error: string } {
  const parts = shown.split(';').map((p) => p.trim()).filter(Boolean), ids: string[] = [];
  for (const p of parts) { const r = resolve(all, list, p, parentId); if (!r.ok) return r; if (ids.includes(r.entry.id)) return { ok: false, error: `„${p}“ kommt mehrfach vor` }; ids.push(r.entry.id); }
  return { ok: true, ids };
}
