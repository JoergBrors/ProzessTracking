// Project Builder: field types with lists, patterns, formulas and number ranges, input layout, Kanban board and sprints.
// Only adds: an existing type, formula or board is not replaced. Pure domain code.
import type { ProjectData } from '../model.js';
import type { ExtensionLine } from './extend.js';
import { FIELD_TYPES } from './contract.js';
import { definitionImpact, emptyDefinitions, exprFromNames, recomputeRow, validateDefinitions } from './definitions.js';
import { convertValues } from './kinds.js';
import { layoutFields } from '../schema-ops.js';
import { emptyAgile, type Relations } from './relations.js';


const fail = (m: string): never => { throw new Error('Erweiterung: ' + m); };
const text = (v: unknown, name: string, max = 200): string => (typeof v === 'string' && v.trim() && v.length <= max ? v.trim() : fail(`${name} fehlt oder ist zu lang`));
const array = (v: unknown, name: string, max: number): any[] => (v === undefined ? [] : Array.isArray(v) && v.length <= max ? v : fail(`${name}: höchstens ${max} Einträge`));
function only(o: unknown, keys: string[], name: string) {
  if (!o || typeof o !== 'object' || Array.isArray(o)) fail(name + ': Format');
  for (const k of Object.keys(o as object)) if (!keys.includes(k)) fail(`${name}: unbekannte Angabe ${k}`);
}
const column = (data: ProjectData, v: unknown) => { const i = data.headers.indexOf(String(v)); return i < 0 ? fail(`Feld ${String(v)} gibt es nicht`) : i; };
const free = (used: string[], prefix: string) => { let n = 1; while (used.includes(prefix + n)) n++; return prefix + n; };

export function addDefinitions(source: ProjectData, input: unknown, lines: ExtensionLine[]): ProjectData {
  const items = array(input, 'Felddefinitionen', 50);
  if (!items.length) return source;
  const defs = structuredClone(source.defs ?? emptyDefinitions());
  for (const item of items) {
    only(item, ['field', 'type', 'mandatory', 'values', 'regex', 'formula', 'numbering'], 'Felddefinition');
    const col = column(source, item.field), name = source.headers[col]!;
    if (!FIELD_TYPES.includes(item.type)) fail(`${name}: Typ ist ${FIELD_TYPES.join(', ')}`);
    let def = defs.fields.find((f) => f.col === col);
    if (def && def.type !== item.type) fail(`${name} hat bereits den Typ ${def.type}; bitte unter „Felddefinitionen“ ändern`);
    if (!def) defs.fields.push(def = { col, type: item.type });
    const said: string[] = [item.type];
    if (item.mandatory === true && !def.mandatory) { def.mandatory = true; said.push('Pflichtfeld'); }
    const values = array(item.values, `${name}: Werte`, 200).map((v) => text(v, 'Wert'));
    if (values.length) {
      if (def.list === undefined) {
        def.list = free(defs.lists.map((l) => l.id), 'L');
        defs.lists.push({ id: def.list, name: defs.lists.some((l) => l.name === name) ? `${name} (${def.list})` : name });
      }
      const mine = defs.entries.filter((e) => e.list === def!.list);
      const added = [...new Set(values)].filter((v) => !mine.some((e) => e.display === v));
      for (const display of added) defs.entries.push({ id: free(defs.entries.map((e) => e.id), 'E'), list: def.list, display, active: true });
      if (added.length) said.push('Werte: ' + added.join(', '));
    }
    if (item.regex !== undefined) {
      only(item.regex, ['pattern', 'error'], 'Muster');
      if (def.regex !== undefined) fail(`${name} hat bereits ein Muster`);
      def.regex = free(defs.regexes.map((r) => r.id), 'X');
      defs.regexes.push({ id: def.regex, pattern: text(item.regex.pattern, 'Muster'), error: text(item.regex.error, 'Fehlertext') });
      said.push('Muster ' + item.regex.pattern);
    }
    if (item.formula !== undefined) {
      if (defs.formulas.some((f) => f.col === col)) fail(`${name} hat bereits eine Formel`);
      defs.formulas.push({ id: free(defs.formulas.map((f) => f.id), 'FO'), col, expr: exprFromNames(text(item.formula, 'Formel', 500), source.headers) });
      said.push('Formel ' + item.formula + ' (ersetzt vorhandene Werte des Feldes)');
    }
    if (item.numbering !== undefined) {
      only(item.numbering, ['schema', 'start'], 'Nummernkreis');
      if (def.counter !== undefined) fail(`${name} hat bereits einen Nummernkreis`);
      const start = item.numbering.start ?? 1;
      def.counter = free(defs.counters.map((c) => c.id), 'N');
      defs.counters.push({ id: def.counter, name, schema: text(item.numbering.schema, 'Schema', 60), start, step: 1, last: start - 1, reset: 'Nie', reservations: [] });
      said.push('Nummernkreis ' + item.numbering.schema);
    }
    lines.push({ kind: 'Feldtyp', object: '', text: `${name}: ${said.join(', ')}` });
  }
  const checked = validateDefinitions(defs, source.headers);
  const typed = convertValues(source.defs, checked, source.rows, source.id);
  if (typed.converted) lines.push({ kind: 'Hinweis', object: '', text: `${typed.converted} vorhandene Werte werden in das neue Format umgewandelt.` });
  const rows = checked.formulas.length || typed.converted ? typed.rows.map((r) => recomputeRow(checked, r)) : source.rows;
  return { ...source, defs: checked, rows };
}

/** Changes existing definitions. Stored values are never deleted: list values are deactivated, and the preview counts what no longer fits. */
export function changeDefinitions(source: ProjectData, input: unknown, lines: ExtensionLine[]): ProjectData {
  const items = array(input, 'Änderungen an Definitionen', 50);
  if (!items.length) return source;
  const defs = structuredClone(source.defs ?? emptyDefinitions());
  for (const item of items) {
    only(item, ['field', 'type', 'mandatory', 'deactivateValues', 'activateValues', 'removePattern', 'removeDefinition'], 'Änderung');
    const col = column(source, item.field), name = source.headers[col]!;
    const def = defs.fields.find((f) => f.col === col) ?? fail(`${name} hat noch keine Felddefinition`);
    const said: string[] = [];
    if (item.removeDefinition === true) {
      defs.fields = defs.fields.filter((f) => f !== def);
      defs.formulas = defs.formulas.filter((f) => f.col !== col);
      lines.push({ kind: 'Feldtyp', object: '', text: `${name}: Felddefinition entfernt; die Werte bleiben als Text` });
      continue;
    }
    if (item.type !== undefined && item.type !== def.type) {
      if (!FIELD_TYPES.includes(item.type)) fail(`${name}: Typ ist ${FIELD_TYPES.join(', ')}`);
      said.push(`Typ ${def.type} → ${item.type}`);
      def.type = item.type;
    }
    if (typeof item.mandatory === 'boolean') { def.mandatory = item.mandatory; said.push(item.mandatory ? 'Pflichtfeld' : 'kein Pflichtfeld'); }
    for (const [key, active, word] of [['deactivateValues', false, 'deaktiviert'], ['activateValues', true, 'wieder aktiv']] as const) {
      for (const v of array(item[key], `${name}: Werte`, 200)) {
        const entry = defs.entries.find((e) => e.list === def.list && e.display === v) ?? fail(`${name}: Den Wert ${String(v)} gibt es nicht`);
        entry.active = active;
        said.push(`${entry.display} ${word}`);
      }
    }
    if (item.removePattern === true && def.regex !== undefined) { delete def.regex; said.push('Muster entfernt'); }
    if (said.length) lines.push({ kind: 'Feldtyp', object: '', text: `${name}: ${said.join(', ')}` });
  }
  const checked = validateDefinitions(defs, source.headers);
  const typed = convertValues(source.defs, checked, source.rows, source.id);
  const rows = typed.converted ? typed.rows.map((r) => recomputeRow(checked, r)) : typed.rows;
  const bad = definitionImpact(checked, source.headers, rows, source.id, source.defs);
  if (typed.converted) lines.push({ kind: 'Hinweis', object: '', text: `${typed.converted} vorhandene Werte werden in das neue Format umgewandelt.` });
  if (bad.length) lines.push({ kind: 'Hinweis', object: '', text: `${bad.length} vorhandene Werte passen danach nicht mehr, zum Beispiel ${bad[0]!.object}: ${bad[0]!.error}` });
  return { ...source, defs: checked, rows };
}

export function addLayout(source: ProjectData, input: unknown, lines: ExtensionLine[]): ProjectData {
  const items = array(input, 'Layout', 250);
  if (!items.length) return source;
  let layout = structuredClone(source.layout ?? []);
  for (const item of items) {
    only(item, ['field', 'group', 'before'], 'Layout');
    const col = column(source, item.field);
    // moving needs the complete list, because fields without an entry are shown after all others
    if (item.before !== undefined) {
      const target = column(source, item.before);
      if (target === col) fail('Layout: ein Feld kann nicht vor sich selbst stehen');
      const all = layoutFields({ ...source, layout });
      const [moved] = all.splice(all.findIndex((x) => x.col === col), 1);
      const at = all.findIndex((x) => x.col === target);
      all.splice(at, 0, { ...moved!, group: item.group === undefined ? all[at]!.group : text(item.group, 'Gruppe', 80) });
      layout = all;
      lines.push({ kind: 'Layout', object: '', text: `${source.headers[col]} steht vor ${source.headers[target]}` });
      continue;
    }
    const group = text(item.group, 'Gruppe', 80);
    const found = layout.find((x) => x.col === col);
    if (found) found.group = group;
    else layout.push({ col, group, width: 'half' });
    lines.push({ kind: 'Layout', object: '', text: `${source.headers[col]} in Gruppe ${group}` });
  }
  return { ...source, layout };
}

export function addAgile(data: ProjectData, rel: Relations, input: { board?: unknown; sprints?: unknown }, resolve: (v: unknown) => string, lines: ExtensionLine[]) {
  if (input.board !== undefined) {
    const b = input.board as any;
    only(b, ['statusField', 'columns'], 'Board');
    if (rel.agile?.board) fail('Das Projekt hat bereits ein Board');
    const columns = array(b.columns, 'Spalten', 20).map((c) => {
      only(c, ['name', 'done', 'wip'], 'Spalte');
      return { name: text(c.name, 'Spaltenname', 60), ...(c.done === true ? { done: true } : {}), ...(c.wip !== undefined ? { wip: c.wip as number } : {}) };
    });
    (rel.agile ??= emptyAgile()).board = { statusCol: column(data, b.statusField), columns };
    lines.push({ kind: 'Board', object: '', text: `Spalten ${columns.map((c) => c.name).join(', ')} auf dem Feld ${String(b.statusField)}` });
  }
  for (const s of array(input.sprints, 'Sprints', 50)) {
    only(s, ['goal', 'start', 'end', 'tasks'], 'Sprint');
    const agile = (rel.agile ??= emptyAgile()), id = free(agile.sprints.map((x) => x.id), 'S');
    agile.sprints.push({ id, goal: text(s.goal, 'Sprintziel'), start: String(s.start), end: String(s.end) });
    const objects = array(s.tasks, 'Pakete des Sprints', 500).map(resolve);
    for (const o of objects) agile.sprintOf[o] = id;
    lines.push({ kind: 'Sprint', object: '', text: `${s.goal}: ${s.start} bis ${s.end}${objects.length ? ' (' + objects.join(', ') + ')' : ''}` });
  }
}
