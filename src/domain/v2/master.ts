// V2 phase C: builds the sheets of the master workbook (contract in docs/v2/02-excel-vertrag.md) from one project.
// Pure domain code; writing the .xlsx is the service's job. `checkMaster` accepts the result when the project is consistent.
import type { ProjectData } from '../model.js';
import { FORMAT_VERSION, WEEKDAYS, type Sheets } from './contract.js';
import { exprFromNames, exprToNames, type Definitions, type FieldDef } from './definitions.js';
import type { Kind, Step } from '../model.js';
import { validate } from '../validate.js';
import { SECTIONS, type Agile, type PlanConfig, type Audience, type Relations, type Risk } from './relations.js';
import { planOf } from './planning.js';

export interface MasterMeta { id: string; name: string; revision: number }
const yes = (b: boolean | undefined) => (b ? 'Ja' : 'Nein');
export const fieldId = (col: number) => 'F' + String(col + 1).padStart(2, '0');

/** Everything of a number range that the main sheet cannot hold: name, year, per reservation its year, consumed numbers and whether it is closed. */
function counterState(defs: Definitions | undefined): string[][] | undefined {
  const rows = (defs?.counters ?? []).flatMap((c) => [
    [c.id, '', c.name, c.year === undefined ? '' : String(c.year), '', '', ''],
    ...c.reservations.map((r) => [c.id, r.delegation, '', '', r.year === undefined ? '' : String(r.year), r.used.join('; '), r.closed ? 'Ja' : 'Nein']),
  ]);
  return rows.length ? [['Nummernkreis', 'Delegation', 'Name', 'Jahr', 'Reservierungsjahr', 'Verbraucht', 'Geschlossen'], ...rows] : undefined;
}

function planSheets(data: ProjectData): Sheets {
  const p = data.rel!.plan!;
  return {
    'Planung': [['Einstellung', 'Wert'], ['Projektstart', p.start], ['Dauerfeld', p.durationCol === null ? '' : data.headers[p.durationCol]!], ['Terminfeld', p.dateCol === null ? '' : data.headers[p.dateCol]!],
      ['Standarddauer', String(p.defaultDays)], ['Arbeitstage', p.workdays.map((d) => WEEKDAYS[d - 1]).join(';')]],
    'Feiertage': [['Datum'], ...p.holidays.map((d) => [d])],
  };
}

const method = (data: ProjectData) => (data.rel?.agile && (data.rel.plan || data.rel.links.length) ? 'Hybrid' : data.rel?.agile ? 'Agil' : 'Klassisch');

function agileSheets(data: ProjectData): Sheets {
  const a = data.rel!.agile!, out: Sheets = {};
  out['Sprints'] = [['Sprint-ID', 'Ziel', 'Start', 'Ende'], ...a.sprints.map((s) => [s.id, s.goal, s.start, s.end])];
  out['Sprint-Zuordnung'] = [['Objekt-ID', 'Sprint-ID'], ...Object.entries(a.sprintOf)];
  if (a.board) {
    out['Kanban'] = [['Spalte', 'WIP-Limit'], ...a.board.columns.map((c) => [c.name, c.wip === undefined ? '' : String(c.wip)])];
    out['Kanban-Einstellung'] = [['Statusfeld', 'Fertig-Spalten'], [data.headers[a.board.statusCol]!, a.board.columns.filter((c) => c.done).map((c) => c.name).join('; ')]];
  }
  return out;
}

/** Objects with duration 0 are milestones: planned date (cell), forecast (calculated), actual stays empty. */
function milestones(data: ProjectData): string[][] {
  const plan = planOf(data), col = data.rel?.plan?.dateCol;
  if (!plan) return [];
  const rowOf = new Map(data.rows.map((r) => [r[data.id]!.trim(), r]));
  return plan.rows.filter((r) => r.endIndex === r.startIndex).map((r) => [r.id, plan.labels[r.id] ?? '', col == null ? '' : rowOf.get(r.id)?.[col] ?? '', r.start, '']);
}

export function masterSheets(data: ProjectData, meta: MasterMeta): Sheets {
  const defs = data.defs;
  const defOf = (col: number) => defs?.fields.find((f) => f.col === col);
  const listName = (id: string | undefined) => defs?.lists.find((l) => l.id === id)?.name ?? '';
  const type = (col: number) => (col === data.id ? 'Auto-ID' : defOf(col)?.type ?? 'Text');

  const fields = data.headers.map((name, col) => {
    const d = defOf(col);
    return [fieldId(col), name, type(col), yes(d?.mandatory), listName(d?.list), d?.default ?? '', d?.regex ?? '', d?.counter ?? '', d?.parent !== undefined ? fieldId(d.parent) : ''];
  });
  const counters = (defs?.counters ?? []).flatMap((c) => {
    const base = [c.id, c.schema, '', String(c.start), String(c.last), String(c.step), 'Projekt', c.reset];
    return c.reservations.length ? c.reservations.map((r) => [...base, String(r.from), String(r.to), r.delegation]) : [[...base, '', '', '']];
  });
  // A process step is a "Pflicht" rule on its own field (kind and priority in the condition) plus one "Voraussetzung" per predecessor.
  const rules = data.steps.flatMap((s) => [
    [`S${s.col + 1}`, 'Pflicht', fieldId(s.col), fieldId(s.col), `Schritt:${s.kind ?? 'status'}:${s.required ? 'muss' : 'kann'}`],
    ...s.deps.map((dep, i) => [`R${s.col + 1}-${i + 1}`, 'Voraussetzung', fieldId(dep), fieldId(s.col), 'Erledigt']),
  ]);
  const group = new Map((data.layout ?? []).map((l) => [l.col, l]));
  const layout = data.headers.map((_, col) => [fieldId(col), group.get(col)?.group ?? '', String(col + 1), group.get(col)?.width ?? 'half']);

  return {
    'Projekt': [['Projekt-ID', 'Name', 'Methode', 'Revision', 'Formatversion'], [meta.id, meta.name, method(data), String(meta.revision), String(FORMAT_VERSION)]],
    'Arbeitspakete': [data.headers, ...data.rows],
    'Felddefinitionen': [['Feld-ID', 'Name', 'Typ', 'Pflicht', 'Liste', 'Standardwert', 'Regex-ID', 'Nummernkreis', 'Abhängiges Feld'], ...fields],
    'Wertelisten': [['Liste', 'ID', 'Anzeigewert', 'Übergeordnete ID', 'Aktiv'], ...(defs?.entries ?? []).map((e) => [listName(e.list), e.id, e.display, e.parent ?? '', yes(e.active)])],
    ...(counterState(defs) ? { 'Nummernkreis-Zustand': counterState(defs)! } : {}),
    'Nummernkreise': [['ID', 'Schema', 'Regex-ID', 'Start', 'Letzter Wert', 'Schritt', 'Scope', 'Reset', 'Reserviert von', 'Reserviert bis', 'Delegation'], ...counters],
    'Regex-Regeln': [['ID', 'Muster', 'Fehler', 'Excel-Formel als Text'], ...(defs?.regexes ?? []).map((r) => [r.id, r.pattern, r.error, `=REGEXTEST(A1;"${r.pattern}")`])],
    'Formeln': [['ID', 'Zielart', 'Ziel', 'Ausdruck', 'Excel-Beispiel'], ...(defs?.formulas ?? []).map((f) => [f.id, 'Feld', fieldId(f.col), exprToNames(f.expr, data.headers), ''])],
    'Regeln': [['ID', 'Typ', 'Quelle', 'Ziel', 'Bedingung'], ...rules],
    'Abhängigkeiten': [['Vorgänger', 'Nachfolger', 'Typ', 'Versatz AT'], ...(data.rel?.links ?? []).map((l) => [l.from, l.to, l.type, String(l.lag)])],
    ...(data.rel?.agile ? agileSheets(data) : {}),
    ...(data.rel?.plan ? planSheets(data) : {}),
    ...(data.rel?.audiences?.length ? { 'Adressaten': [['Profil', 'Ansichten', 'Scope', 'ID'], ...data.rel.audiences.map((a) => [a.name, a.sections.join('; '), [a.block ? 'Themenblock=' + a.block : 'Projekt', ...(a.fields.length ? ['Felder=' + a.fields.map((c) => data.headers[c]).join('|')] : [])].join('; '), a.id])] } : {}),
    ...(data.rel?.risks?.length ? { 'Risiken': [['ID', 'Risiko', 'Wahrscheinlichkeit', 'Auswirkung', 'Maßnahme', 'Verantwortlicher'], ...data.rel.risks.map((k) => [k.id, k.risk, k.probability, k.impact, k.measure, k.owner])] } : {}),
    ...(data.rel?.blocks.length ? { 'Themenblöcke': [['ID', 'Name', 'Übergeordnete ID', 'Objekte'], ...data.rel.blocks.map((b) => [b.id, b.name, b.parent ?? '', Object.entries(data.rel!.blockOf).filter(([, x]) => x === b.id).map(([o]) => o).join('; ')])] } : {}),
    'Meilensteine': [['Objekt-ID', 'Bezeichnung', 'Soll', 'Prognose', 'Ist'], ...milestones(data)],
    'Delegationen': [['ID', 'Empfänger', 'Block', 'Ausgangsrevision', 'Status', 'Rückgabe', 'Bearbeitbar', 'Nur lesen', 'Weglassen']],
    'Historie': [['Revision', 'Ereignis', 'Objekt']],
    'Eingabelayout': [['Feld-ID', 'Gruppe', 'Reihenfolge', 'Breite'], ...layout],
  };
}

const KINDS_BACK: Kind[] = ['status', 'text', 'number', 'date', 'yesno', 'approval'];

/** Inverse of `masterSheets` for a workbook that passed `checkMaster`. Gates of steps, history and delegations are not part of the sheets. */
const understood = (parts: string[]) => parts.length > 0 && parts.every((p) => p === 'Projekt' || /^Themenblock=|^Felder=/.test(p));
/** Names of profiles that the import cannot take over because their scope is not understood. Shown to the user before importing. */
export function skippedProfiles(sheets: Sheets): string[] {
  return (sheets['Adressaten'] ?? []).slice(1).filter((r) => !understood(String(r[2] ?? '').split(';').map((x) => x.trim()).filter(Boolean))).map((r) => String(r[0] ?? '').trim());
}

export function projectFromMaster(sheets: Sheets): { name: string; data: ProjectData } {
  const body = (n: string) => (sheets[n] ?? []).slice(1).map((r) => r.map((c) => String(c ?? '').trim()));
  const fields = body('Felddefinitionen');
  const headers = fields.map((f) => f[1]!);
  const colOf = (fid: string) => fields.findIndex((f) => f[0] === fid);
  const arbeit = sheets['Arbeitspakete'] ?? [];
  const index = (arbeit[0] ?? []).map((h) => String(h).trim());
  const rows = arbeit.slice(1).filter((r) => r.some((c) => String(c ?? '').trim() !== '')).map((r) => headers.map((h) => String(r[index.indexOf(h)] ?? '')));

  const listNames = [...new Set(body('Wertelisten').map((e) => e[0]!))];
  const listId = (name: string) => 'L' + (listNames.indexOf(name) + 1);
  const defsFields: FieldDef[] = [];
  fields.forEach((f, col) => {
    const [, , type, mandatory, list, dflt, regex, counter, parent] = f as [string, string, string, string, string, string, string, string, string];
    const d: FieldDef = { col, type };
    if (mandatory === 'Ja') d.mandatory = true;
    if (dflt) d.default = dflt;
    if (list) d.list = listId(list);
    if (parent) d.parent = colOf(parent);
    if (regex) d.regex = regex;
    if (counter) d.counter = counter;
    if (Object.keys(d).length > 2 || type !== 'Text') defsFields.push(d);
  });
  const counters = new Map<string, Definitions['counters'][number]>();
  for (const [id, schema, , start, last, step, , reset, from, to, delegation] of body('Nummernkreise') as string[][]) {
    const c = counters.get(id!) ?? { id: id!, name: id!, schema: schema!, start: Number(start), step: Number(step), last: Number(last), reset: reset as 'Nie' | 'Jährlich', reservations: [] };
    if (from && to) c.reservations.push({ delegation: delegation!, from: Number(from), to: Number(to), used: [] });
    counters.set(id!, c);
  }
  for (const [id, who, name, year, resYear, used, closed] of body('Nummernkreis-Zustand')) {
    const c = counters.get(id!);
    if (!c) continue;
    if (!who) { if (name) c.name = name; if (year) c.year = Number(year); continue; }
    const r = c.reservations.find((x) => x.delegation === who);
    if (!r) continue;
    if (resYear) r.year = Number(resYear);
    r.used = (used ?? '').split(';').map((x) => x.trim()).filter(Boolean).map(Number).filter((n) => Number.isInteger(n));
    if (closed === 'Ja') r.closed = true;
  }
  const defs: Definitions = {
    v: 1, fields: defsFields,
    lists: listNames.map((name) => ({ id: listId(name), name })),
    entries: body('Wertelisten').map(([list, id, display, parent, active]) => ({ id: id!, list: listId(list!), display: display!, ...(parent ? { parent } : {}), active: active === 'Ja' })),
    regexes: body('Regex-Regeln').map(([id, pattern, error]) => ({ id: id!, pattern: pattern!, error: error! })),
    formulas: body('Formeln').filter((f) => f[1] === 'Feld').map(([id, , target, expr]) => ({ id: id!, col: colOf(target!), expr: exprFromNames(expr!, headers) })),
    counters: [...counters.values()],
  };

  const steps = new Map<number, Step>();
  for (const [, type, source, target, cond] of body('Regeln') as string[][]) {
    const col = colOf(target!);
    if (type === 'Pflicht' && cond?.startsWith('Schritt:')) {
      const [, kind, prio] = cond.split(':');
      steps.set(col, { col, required: prio !== 'kann', deps: steps.get(col)?.deps ?? [], kind: KINDS_BACK.includes(kind as Kind) ? (kind as Kind) : 'status', gates: [] });
    }
  }
  for (const [, type, source, target] of body('Regeln') as string[][]) if (type === 'Voraussetzung') steps.get(colOf(target!))?.deps.push(colOf(source!));
  const id = fields.findIndex((f) => f[2] === 'Auto-ID');
  const nameCol = headers.indexOf('Name');
  const layout = body('Eingabelayout').map(([fid, group, , width]) => ({ col: colOf(fid!), group: group!, width: width as 'half' | 'wide' })).filter((l) => l.col >= 0);
  const sprintRows = body('Sprints'), laneRows = body('Kanban'), setting = body('Kanban-Einstellung')[0];
  const statusCol = setting ? headers.indexOf(setting[0]!) : -1;
  const doneNames = new Set((setting?.[1] ?? '').split(';').map((x) => x.trim()).filter(Boolean));
  const agile: Agile | undefined = sprintRows.length || laneRows.length ? {
    sprints: sprintRows.map(([sid, goal, start, end]) => ({ id: sid!, goal: goal!, start: start!, end: end! })),
    sprintOf: Object.fromEntries(body('Sprint-Zuordnung').map(([o, sid]) => [o!, sid!])),
    ...(laneRows.length && statusCol >= 0 ? { board: { statusCol, columns: laneRows.map(([name, wip]) => ({ name: name!, ...(wip ? { wip: Number(wip) } : {}), ...(doneNames.has(name!) ? { done: true } : {}) })) } } : {}),
  } : undefined;
  const settings = Object.fromEntries(body('Planung').map(([k, v]) => [k, v ?? '']));
  const colByName = (n: string | undefined) => (n ? headers.indexOf(n) : -1);
  const plan: PlanConfig | undefined = sheets['Planung'] ? {
    start: settings['Projektstart']!, durationCol: colByName(settings['Dauerfeld']) >= 0 ? colByName(settings['Dauerfeld']) : null, dateCol: colByName(settings['Terminfeld']) >= 0 ? colByName(settings['Terminfeld']) : null,
    defaultDays: Number(settings['Standarddauer']), workdays: (settings['Arbeitstage'] ?? '').split(';').map((d) => WEEKDAYS.indexOf(d.trim()) + 1).filter((d) => d > 0),
    holidays: body('Feiertage').map(([d]) => d!),
  } : undefined;
  const audiences: Audience[] = [];
  const taken = new Set(body('Adressaten').filter((r) => understood((r[2] ?? '').split(';').map((x) => x.trim()).filter(Boolean))).map((r) => r[3] ?? '').filter((x) => /^A\d+$/.test(x)));
  const freeId = () => { let n = 1; while (taken.has('A' + n)) n++; taken.add('A' + n); return 'A' + n; };
  body('Adressaten').forEach(([name, views, scope, given]) => {
    const parts = (scope ?? '').split(';').map((x) => x.trim()).filter(Boolean);
    if (!understood(parts)) return; // unknown scope: never widened to "whole project", the profile is skipped
    const block = parts.find((p) => p.startsWith('Themenblock='))?.slice(12);
    const names = parts.find((p) => p.startsWith('Felder='))?.slice(7).split('|').filter(Boolean) ?? [];
    const tokens = (views ?? '').split(';').map((x) => x.trim());
    audiences.push({ id: /^A\d+$/.test(given ?? '') && !audiences.some((a) => a.id === given) ? given! : freeId(), name: name!, sections: tokens.includes('Alle') ? [...SECTIONS] : SECTIONS.filter((s) => tokens.includes(s)), fields: names.map((n) => headers.indexOf(n)).filter((c) => c >= 0), ...(block ? { block } : {}) });
  });
  const risks: Risk[] = body('Risiken').map(([rid, risk, probability, impact, measure, owner]) => ({ id: rid!, risk: risk!, probability: probability!, impact: impact!, measure: measure!, owner: owner! }));
  const rel: Relations = {
    v: 1,
    ...(audiences.length ? { audiences } : {}), ...(risks.length ? { risks } : {}),
    ...(agile ? { agile } : {}), ...(plan ? { plan } : {}),
    blocks: body('Themenblöcke').map(([bid, bname, parent]) => ({ id: bid!, name: bname!, ...(parent ? { parent } : {}) })),
    blockOf: Object.fromEntries(body('Themenblöcke').flatMap(([bid, , , objects]) => (objects ?? '').split(';').map((o) => o.trim()).filter(Boolean).map((o) => [o, bid!]))),
    links: body('Abhängigkeiten').map(([from, to, type, lag]) => ({ from: from!, to: to!, type: type!, lag: Number(lag) })),
  };
  const data = validate({
    version: 1, headers, id, label: nameCol >= 0 && nameCol !== id ? nameCol : id, steps: [...steps.values()], rows, layout, defs,
    ...(rel.links.length || rel.blocks.length || rel.agile || rel.plan || rel.audiences || rel.risks ? { rel } : {}),
  });
  return { name: body('Projekt')[0]?.[1] || 'Mastervorlage', data };
}
