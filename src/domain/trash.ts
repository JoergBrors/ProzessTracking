// Deleting objects, the trash of a project and bringing objects back (ADR 0030). Pure rules, no I/O.
import type { ProjectData } from './model.js';
import { recomputeRow } from './v2/definitions.js';
import { validateRelations, type Link, type Relations } from './v2/relations.js';
import type { Assignment } from './v2/management.js';
import type { Actual } from './v2/tracking.js';

/** What pointed at an object when it was deleted, so that a restore can bring it back. */
export interface TrashRefs {
  block?: string; sprint?: string; links?: Link[]; assignments?: Assignment[]; budget?: string[];
  baselines?: [string, [string, string]][]; actual?: Actual; original?: [string, string]; milestones?: string[];
}
/**
 * One deleted object. `values` is missing once it was removed for good: what is left (id and identity) only stops
 * old files from creating the object again.
 */
export interface TrashEntry {
  uuid: string; id: string; at: string; position: number;
  label?: string;
  /** field identity, field name, value */
  values?: [string, string, string][];
  refs?: TrashRefs;
}
export const TRASH_LIMIT = 50_000;

const idOf = (data: ProjectData, row: string[]) => (row[data.id] ?? '').trim();

/** Why a file must not create an object with this id, or undefined. */
export function deletedReason(data: ProjectData, id: string): string | undefined {
  const hit = data.trash?.find((t) => t.id === id && t.values) ?? data.trash?.find((t) => t.id === id);
  if (!hit) return undefined;
  return hit.values ? 'Das Objekt liegt im Papierkorb. Bitte dort wiederherstellen, statt es neu anzulegen.'
    : 'Das Objekt wurde endgültig gelöscht und wird nicht durch eine Datei neu angelegt.';
}

export interface Impact {
  objects: { id: string; label: string }[];
  /** objects that stay but lose a predecessor or successor */
  dependents: { id: string; label: string; loses: string[] }[];
  /** other objects whose field values name a deleted object */
  references: { id: string; field: string; value: string }[];
  delegations: { id: string; recipient: string; objects: string[] }[];
  links: number; blocks: number; sprints: number; assignments: number; budget: number; milestones: number; actuals: number; baselines: number;
  total: number;
}

function wanted(data: ProjectData, ids: string[]): Set<string> {
  const present = new Set(data.rows.map((r) => idOf(data, r)));
  const set = new Set(ids.map((x) => x.trim()));
  if (!set.size) throw Error('Bitte mindestens ein Objekt auswählen.');
  for (const id of set) if (!present.has(id)) throw Error(`Objekt ${id} gibt es nicht (mehr). Bitte die Ansicht neu laden.`);
  return set;
}

/** What deleting these objects would touch. Nothing is changed; objects that depend on them are never deleted with them. */
export function impact(data: ProjectData, ids: string[]): Impact {
  const gone = wanted(data, ids), rel = data.rel, mgmt = rel?.mgmt, tracking = rel?.tracking;
  const label = new Map(data.rows.map((r) => [idOf(data, r), r[data.label] ?? '']));
  const named = (id: string) => ({ id, label: label.get(id) ?? '' });
  const dependents = new Map<string, Set<string>>();
  let links = 0;
  for (const l of rel?.links ?? []) {
    const a = gone.has(l.from), b = gone.has(l.to);
    if (a || b) links++;
    if (a !== b) { const stays = a ? l.to : l.from; (dependents.get(stays) ?? dependents.set(stays, new Set()).get(stays)!).add(a ? l.from : l.to); }
  }
  const references: Impact['references'] = [];
  for (const row of data.rows) {
    const id = idOf(data, row);
    if (gone.has(id)) continue;
    row.forEach((v, c) => { if (c !== data.id && gone.has(v.trim())) references.push({ id, field: data.headers[c]!, value: v.trim() }); });
  }
  const count = (list: (string | undefined)[]) => list.filter((o) => o !== undefined && gone.has(o)).length;
  return {
    objects: [...gone].map(named),
    dependents: [...dependents].map(([id, loses]) => ({ ...named(id), loses: [...loses] })),
    references,
    delegations: (data.issued ?? []).filter((i) => (i.status ?? 'open') === 'open' && i.state !== 'failed')
      .map((i) => ({ id: i.id, recipient: i.recipient ?? '', objects: i.objects.filter((o) => gone.has(o)) })).filter((x) => x.objects.length),
    links, blocks: count(Object.keys(rel?.blockOf ?? {})), sprints: count(Object.keys(rel?.agile?.sprintOf ?? {})),
    assignments: count((mgmt?.assignments ?? []).map((a) => a.object)), budget: count((mgmt?.budget ?? []).map((b) => b.object)),
    milestones: (tracking?.milestones ?? []).filter((m) => m.objects.some((o) => gone.has(o))).length,
    actuals: count(Object.keys(tracking?.entries ?? {})),
    baselines: (mgmt?.baselines ?? []).filter((b) => Object.keys(b.dates).some((o) => gone.has(o))).length,
    total: data.rows.length,
  };
}

const copyRel = (rel: Relations): Relations => structuredClone(rel);

/** Moves the objects into the trash and takes every reference to them out of the project. `uuids`: object id to identity. */
export function removeObjects(data: ProjectData, ids: string[], uuids: Map<string, string>, fields: string[], at: string): ProjectData {
  const gone = wanted(data, ids);
  const refs = new Map<string, TrashRefs>([...gone].map((id) => [id, {}]));
  const of = (id: string) => refs.get(id)!;
  const rel = data.rel ? copyRel(data.rel) : undefined;
  if (rel) {
    for (const id of gone) {
      if (rel.blockOf[id] !== undefined) { of(id).block = rel.blockOf[id]!; delete rel.blockOf[id]; }
      if (rel.agile?.sprintOf[id] !== undefined) { of(id).sprint = rel.agile.sprintOf[id]!; delete rel.agile.sprintOf[id]; }
    }
    rel.links = rel.links.filter((l) => {
      const ends = [l.from, l.to].filter((o) => gone.has(o));
      for (const o of ends) (of(o).links ??= []).push(l);
      return !ends.length;
    });
    const mgmt = rel.mgmt;
    if (mgmt?.assignments) mgmt.assignments = mgmt.assignments.filter((a) => { if (!gone.has(a.object)) return true; (of(a.object).assignments ??= []).push(a); return false; });
    // the budget position stays (its money is not deleted with the object), only the link goes
    for (const line of mgmt?.budget ?? []) if (line.object !== undefined && gone.has(line.object)) { (of(line.object).budget ??= []).push(line.id); delete line.object; }
    for (const b of mgmt?.baselines ?? []) for (const id of gone) if (b.dates[id]) { (of(id).baselines ??= []).push([b.id, b.dates[id]!]); delete b.dates[id]; }
    const tracking = rel.tracking;
    if (tracking) {
      for (const id of gone) {
        if (tracking.entries[id]) { of(id).actual = tracking.entries[id]!; delete tracking.entries[id]; }
        if (tracking.original[id]) { of(id).original = tracking.original[id]!; delete tracking.original[id]; }
      }
      for (const m of tracking.milestones) m.objects = m.objects.filter((o) => { if (!gone.has(o)) return true; (of(o).milestones ??= []).push(m.id); return false; });
    }
  }
  const entries: TrashEntry[] = [];
  data.rows.forEach((row, position) => {
    const id = idOf(data, row);
    if (!gone.has(id)) return;
    entries.push({ uuid: uuids.get(id) ?? '', id, at, position, label: row[data.label] ?? '', values: row.map((v, c): [string, string, string] => [fields[c] ?? '', data.headers[c]!, v]), refs: of(id) });
  });
  // tombstones of an earlier object with the same id stay: open delegations may still refer to it
  const trash = [...(data.trash ?? []), ...entries];
  if (trash.length > TRASH_LIMIT) throw Error('Der Papierkorb ist voll. Bitte zuerst Einträge endgültig löschen.');
  return { ...data, rows: data.rows.filter((r) => !gone.has(idOf(data, r))), ...(rel ? { rel } : {}), trash };
}

/** Puts the references of one restored object back as far as their targets still exist. */
function reattach(rel: Relations, id: string, refs: TrashRefs, present: Set<string>): void {
  const blocks = new Set(rel.blocks.map((b) => b.id));
  if (refs.block !== undefined && blocks.has(refs.block)) rel.blockOf[id] = refs.block;
  if (refs.sprint !== undefined && rel.agile?.sprints.some((s) => s.id === refs.sprint)) rel.agile.sprintOf[id] = refs.sprint;
  for (const l of refs.links ?? []) {
    if (present.has(l.from) && present.has(l.to) && !rel.links.some((x) => x.from === l.from && x.to === l.to)) rel.links.push(l);
  }
  const mgmt = rel.mgmt;
  if (mgmt) {
    for (const a of refs.assignments ?? []) if (mgmt.resources?.some((r) => r.id === a.resource) && !mgmt.assignments?.some((x) => x.object === id && x.resource === a.resource)) (mgmt.assignments ??= []).push(a);
    for (const line of mgmt.budget ?? []) {
      if (!refs.budget?.includes(line.id) || line.object !== undefined) continue;
      let block: string | undefined = rel.blockOf[id];
      while (line.block !== undefined && block && block !== line.block) block = rel.blocks.find((b) => b.id === block)?.parent;
      if (line.block === undefined || block) line.object = id;
    }
    for (const [baseline, dates] of refs.baselines ?? []) { const b = mgmt.baselines?.find((x) => x.id === baseline); if (b) b.dates[id] = dates; }
  }
  const tracking = rel.tracking;
  if (tracking) {
    if (refs.actual) tracking.entries[id] = refs.actual;
    if (refs.original) tracking.original[id] = refs.original;
    for (const m of tracking.milestones) if (refs.milestones?.includes(m.id) && !m.objects.includes(id)) m.objects.push(id);
  }
}

export interface Restored { data: ProjectData; /** object id to the identity it had before */ uuids: Map<string, string>; restored: string[]; notes: string[] }

/** Brings objects back from the trash. An object whose id is taken meanwhile stays in the trash. `fields`: identity per column. */
export function restoreObjects(data: ProjectData, uuids: string[], fields: string[]): Restored {
  const picked = new Set(uuids);
  const chosen = (data.trash ?? []).filter((t) => picked.has(t.uuid) && t.values).sort((a, b) => a.position - b.position);
  if (!chosen.length) throw Error('Bitte mindestens ein Objekt aus dem Papierkorb auswählen.');
  const notes: string[] = [], back: TrashEntry[] = [];
  const rows = data.rows.slice();
  const present = new Set(rows.map((r) => idOf(data, r)));
  for (const t of chosen) {
    if (present.has(t.id)) { notes.push(`${t.id}: Die Objekt-ID ist inzwischen neu vergeben; der Eintrag bleibt im Papierkorb.`); continue; }
    let row = data.headers.map(() => '');
    const lost: string[] = [];
    for (const [field, name, value] of t.values!) {
      let col = fields.indexOf(field);
      if (col < 0) col = data.headers.indexOf(name);
      if (col >= 0) row[col] = value; else if (value) lost.push(name);
    }
    row[data.id] = t.id;
    row = recomputeRow(data.defs, row);
    rows.splice(Math.min(t.position, rows.length), 0, row);
    present.add(t.id);
    back.push(t);
    if (lost.length) notes.push(`${t.id}: Diese Felder gibt es nicht mehr, ihre Werte entfallen: ${lost.join(', ')}.`);
  }
  let rel = data.rel;
  if (rel && back.length) {
    const apply = (base: Relations, list: TrashEntry[]) => {
      const next = copyRel(base);
      for (const t of list) reattach(next, t.id, t.refs ?? {}, present);
      return validateRelations(next, present, data.headers.length);
    };
    try { rel = apply(rel, back); } catch {
      // one reference no longer fits: restore them object by object and name what could not come back
      for (const t of back) {
        try { rel = apply(rel!, [t]); } catch (e) { notes.push(`${t.id}: Verknüpfungen wurden nicht wiederhergestellt (${(e as Error).message}).`); }
      }
    }
  }
  const done = new Set(back.map((t) => t.uuid));
  return {
    data: { ...data, rows, ...(rel ? { rel } : {}), trash: (data.trash ?? []).filter((t) => !done.has(t.uuid)) },
    uuids: new Map(back.map((t) => [t.id, t.uuid])), restored: back.map((t) => t.id), notes,
  };
}

/** Removes the content of trash entries for good; id and identity stay as a block against old files. */
export function purgeObjects(data: ProjectData, uuids: string[]): { data: ProjectData; purged: string[] } {
  const purged: string[] = [], picked = new Set(uuids);
  const trash = (data.trash ?? []).map((t) => {
    if (!picked.has(t.uuid) || !t.values) return t;
    purged.push(t.id);
    return { uuid: t.uuid, id: t.id, at: t.at, position: t.position };
  });
  if (!purged.length) throw Error('Bitte mindestens ein Objekt aus dem Papierkorb auswählen.');
  return { data: { ...data, trash }, purged };
}
