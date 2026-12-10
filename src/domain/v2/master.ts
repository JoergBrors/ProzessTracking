import { resultSheets } from './results.js';
import { joinLong, splitLong } from './limits.js';
import { trackingFromSheets, trackingSheets } from './tracking.js';
import type { ReturnRound } from '../model.js';
import { history } from './delegations.js';
// V2 phase C: builds the sheets of the master workbook (contract in docs/v2/02-excel-vertrag.md) from one project.
// Pure domain code; writing the .xlsx is the service's job. `checkMaster` accepts the result when the project is consistent.
import { isEmptyManagement, managementFromSheets, managementSheets } from './management.js';
import { HISTORY_HEADER, historyFromRows, historyRows, type HistoryEntry } from './history.js';
import type { ProjectData } from '../model.js';
import { FORMAT_VERSION, WEEKDAYS, type Sheets, normalizeSheets } from './contract.js';
import { exprFromNames, exprToNames, type Definitions, type FieldDef } from './definitions.js';
import type { EntryLayout, ExcelColumn, Gate, Kind, Step } from '../model.js';
import { validate } from '../validate.js';
import { parseValue, type ValueType } from './fieldtypes.js';
import { SECTIONS, type Agile, type PlanConfig, type Audience, type Relations, type Risk } from './relations.js';
import { planOf } from './planning.js';

export interface MasterMeta { id: string; name: string; revision: number }
const yes = (b: boolean | undefined) => (b ? 'Ja' : 'Nein');
export const fieldId = (col: number) => 'F' + String(col + 1).padStart(2, '0');

/** Native Excel cell kind per column of the sheet Arbeitspakete, from the field types (the object id is always text). */
export function workColumnTypes(data: ProjectData): ('s' | 'n' | 'date' | 'cur' | 'pct')[] {
  return data.headers.map((_, col) => {
    if (col === data.id) return 's';
    const t = data.defs?.fields.find((f) => f.col === col)?.type;
    return t === 'Zahl' ? 'n' : t === 'Währung' ? 'cur' : t === 'Prozent' ? 'pct' : t === 'Datum' ? 'date' : 's';
  });
}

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
      ['Standarddauer', String(p.defaultDays)], ['Arbeitstage', p.workdays.map((d) => WEEKDAYS[d - 1]).join(';')], ...(p.deadlineWorkdays ? [['Fristen in Arbeitstagen', 'ja']] : [])],
    'Feiertage': [['Datum'], ...p.holidays.map((d) => [d])],
  };
}

const method = (data: ProjectData) => (data.rel?.agile && (data.rel.plan || data.rel.links.length) ? 'Hybrid' : data.rel?.agile ? 'Agil' : 'Klassisch');

function agileSheets(data: ProjectData): Sheets {
  const a = data.rel!.agile!, out: Sheets = {};
  out['Sprints'] = [['Sprint-ID', 'Ziel', 'Start', 'Ende'], ...a.sprints.map((s) => [s.id, s.goal, s.start, s.end])];
  out['Sprint-Zuordnung'] = [['Objekt-ID', 'Sprint-ID'], ...Object.entries(a.sprintOf)];
  if (a.board) {
    out['Kanban'] = [['Spalte', 'WIP-Limit', 'Art'], ...a.board.columns.map((c) => [c.name, c.wip === undefined ? '' : String(c.wip), c.kind ?? ''])];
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

const LONG = '@Delegation-Daten';
const PART = 30000;

/** The baselines and their history. Texts longer than an Excel cell allows are split into the sheet "Delegation-Daten". */
function delegationSheets(data: ProjectData): Record<string, string[][]> {
  if (!data.issued?.length) return {};
  const parts: string[][] = [];
  const long = (id: string, column: string, text: string) => {
    if (text.length <= PART) return text;
    for (let n = 0; n * PART < text.length; n++) parts.push([id, column, String(n + 1), text.slice(n * PART, (n + 1) * PART)]);
    return LONG;
  };
  const baseline = data.issued.map((i) => [i.id, i.at, String(i.revision), i.state ?? 'issued', i.reservation?.counter ?? '', i.reservation?.delegation ?? '',
    long(i.id, 'Spalten', JSON.stringify(i.columns)), long(i.id, 'Objekte', JSON.stringify(i.objects)), long(i.id, 'Werte', JSON.stringify(i.values)), i.project ?? '', i.recipient ?? '', i.description ?? '', i.due ?? '', i.profile ?? '', i.status ?? '',
    i.returned?.length ? long(i.id, 'Zurückgegeben', JSON.stringify(i.returned)) : '', '', i.base ? long(i.id, 'Vergleichsstand', JSON.stringify(i.base)) : '',
    i.uuids || i.fresh || i.open || i.created ? long(i.id, 'Neue Objekte', JSON.stringify({ uuids: i.uuids, fresh: i.fresh, open: i.open, created: i.created })) : '']);
  const rounds = data.issued.flatMap((i) => history(i).flatMap((z) => z.lines.map((l) => [i.id, String(z.no), z.at, z.modified ?? '', z.hash, l.object, l.field, l.before, l.after, l.result, l.reason])));
  return {
    'Delegation-Baseline': [['Delegations-ID', 'Zeitpunkt', 'Revision', 'Status', 'Nummernkreis', 'Reservierung', 'Spalten', 'Objekte', 'Werte', 'Projekt-ID', 'Empfänger', 'Auftrag', 'Frist', 'Profil', 'Verwaltungsstatus', 'Zurückgegeben', 'Zwischenstände', 'Vergleichsstand', 'Neue Objekte'], ...baseline],
    ...(rounds.length ? { 'Delegationshistorie': [['Delegations-ID', 'Rückgabe', 'Zeitpunkt', 'Datei geändert', 'Prüfsumme', 'Objekt-ID', 'Feld', 'Vorher', 'Nachher', 'Ergebnis', 'Grund'], ...rounds] } : {}),
    ...(parts.length ? { 'Delegation-Daten': [['Delegations-ID', 'Spalte', 'Teil', 'Inhalt'], ...parts] } : {}),
  };
}

function plainSheets(data: ProjectData, meta: MasterMeta, history: HistoryEntry[] = []): Sheets {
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
  // in layout order, so that a deliberately different order survives; without a stored layout every field gets the default
  const layout = data.layout
    ? [...data.layout.map((l) => l.col), ...data.headers.map((_, c) => c).filter((c) => !group.has(c))].map((col, i) => [fieldId(col), group.get(col)?.group ?? '', String(i + 1), group.get(col)?.width ?? 'half'])
    : data.headers.map((_, col) => [fieldId(col), '', String(col + 1), 'half']);
  const names = (cols: number[]) => cols.map((c) => data.headers[c]!);
  const config: string[][] = [['Einstellung', 'Wert'], ['Objekt-ID-Feld', data.headers[data.id]!], ['Anzeigefeld', data.headers[data.label]!],
    ['Layout', data.layout ? 'Eigenes' : 'Standard'], ...(data.layout ? [] : []),
    ...(data.help?.intro ? [['Hilfe: Einleitung', data.help.intro]] : []),
    ...(data.entry ? [['Tabellenansicht', JSON.stringify({ ...data.entry, columns: names(data.entry.columns), ...(data.entry.card ? { card: names(data.entry.card) } : {}) })]] : []),
    ...(data.excelColumns ? [['Excel-Spalten', JSON.stringify(data.excelColumns)]] : [])];
  const gates = data.steps.flatMap((s) => (s.gates ?? []).map((g, i) => [data.headers[s.col]!, String(i + 1), data.headers[g.source]!, g.op, g.expected ?? '', g.compare == null ? '' : data.headers[g.compare]!, g.whenDate == null ? '' : data.headers[g.whenDate]!, Number.isInteger(g.days) ? String(g.days) : '']));

  return {
    'Projekt': [['Projekt-ID', 'Name', 'Methode', 'Revision', 'Formatversion'], [meta.id, meta.name, method(data), String(meta.revision), String(FORMAT_VERSION)]],
    'Arbeitspakete': [data.headers, ...data.rows],
    'Felddefinitionen': [['Feld-ID', 'Name', 'Typ', 'Pflicht', 'Liste', 'Standardwert', 'Regex-ID', 'Nummernkreis', 'Abhängiges Feld'], ...fields],
    'Wertelisten': [['Liste', 'ID', 'Anzeigewert', 'Übergeordnete ID', 'Aktiv'], ...(defs?.entries ?? []).map((e) => [listName(e.list), e.id, e.display, e.parent ?? '', yes(e.active)])],
    ...(counterState(defs) ? { 'Nummernkreis-Zustand': counterState(defs)! } : {}),
    'Nummernkreise': [['ID', 'Schema', 'Regex-ID', 'Start', 'Letzter Wert', 'Schritt', 'Scope', 'Reset', 'Reserviert von', 'Reserviert bis', 'Delegation'], ...counters],
    'Regex-Regeln': [['ID', 'Muster', 'Fehler', 'Excel-Formel als Text'], ...(defs?.regexes ?? []).map((r) => [r.id, r.pattern, r.error, `=REGEXTEST(A1;"${r.pattern}")`])],
    'Formeln': [['ID', 'Zielart', 'Ziel', 'Ausdruck', 'Excel-Beispiel'], ...(defs?.formulas ?? []).map((f) => [f.id, 'Feld', fieldId(f.col), exprToNames(f.expr, data.headers), '']), ...(data.defs?.projectFormulas ?? [])],
    'Regeln': [['ID', 'Typ', 'Quelle', 'Ziel', 'Bedingung'], ...rules],
    'Abhängigkeiten': [['Vorgänger', 'Nachfolger', 'Typ', 'Versatz AT'], ...(data.rel?.links ?? []).map((l) => [l.from, l.to, l.type, String(l.lag)])],
    ...(data.rel?.agile ? agileSheets(data) : {}),
    ...managementSheets(data),
    ...(data.rel?.plan ? planSheets(data) : {}),
    ...trackingSheets(data),
    ...(data.rel?.statusLog?.length ? { 'Statusereignisse': [['Objekt-ID', 'Statusfeld', 'Vorher', 'Nachher', 'Zeitpunkt', 'Ereignis-ID', 'Revision', 'Quelle'], ...data.rel.statusLog.map((e) => [e.object, data.headers[e.col] ?? '', e.before, e.after, e.at, e.id ?? '', String(e.revision ?? ''), e.source ?? ''])] } : {}),
    ...(data.rel?.audiences?.length ? { 'Adressaten': [['Profil', 'Ansichten', 'Scope', 'ID'], ...data.rel.audiences.map((a) => [a.name, a.sections.join('; '), [a.block ? 'Themenblock=' + a.block : 'Projekt', ...(a.fields.length ? ['Felder=' + a.fields.map((c) => data.headers[c]).join('|')] : [])].join('; '), a.id])] } : {}),
    ...(data.rel?.risks?.length ? { 'Risiken': [['ID', 'Risiko', 'Wahrscheinlichkeit', 'Auswirkung', 'Maßnahme', 'Verantwortlicher'], ...data.rel.risks.map((k) => [k.id, k.risk, k.probability, k.impact, k.measure, k.owner])] } : {}),
    ...(data.rel?.blocks.length ? { 'Themenblöcke': [['ID', 'Name', 'Übergeordnete ID', 'Objekte'], ...data.rel.blocks.map((b) => [b.id, b.name, b.parent ?? '', Object.entries(data.rel!.blockOf).filter(([, x]) => x === b.id).map(([o]) => o).join('; ')])] } : {}),
    'Meilensteine': [['Objekt-ID', 'Bezeichnung', 'Soll', 'Prognose', 'Ist'], ...milestones(data)],
    'Delegationen': [['ID', 'Empfänger', 'Block', 'Ausgangsrevision', 'Status', 'Rückgabe', 'Bearbeitbar', 'Nur lesen', 'Weglassen']],
    'Historie': [HISTORY_HEADER, ...historyRows(history)],
    'Eingabelayout': [['Feld-ID', 'Gruppe', 'Reihenfolge', 'Breite'], ...layout],
    ...(defs?.lists.length ? { 'Listen': [['Listen-ID', 'Name', 'Art'], ...defs.lists.map((l) => [l.id, l.name, l.kind ?? ''])] } : {}),
    ...delegationSheets(data),
    'Projektkonfiguration': config,
    ...(data.help?.fields.length ? { 'Feldhilfe': [['Feld', 'Text', 'Werte'], ...data.help.fields.map((f) => [data.headers[f.col]!, f.text, f.values])] } : {}),
    ...(gates.length ? { 'Prozess-Gates': [['Feld', 'Nr', 'Quelle', 'Operator', 'Erwartet', 'Vergleichsfeld', 'Datumsfeld', 'Tage'], ...gates] } : {}),
  };
}

const KINDS_BACK: Kind[] = ['status', 'text', 'number', 'date', 'yesno', 'approval'];

/** Inverse of `masterSheets` for a workbook that passed `checkMaster`. History and delegations are not taken over; gates come from the sheet Prozess-Gates. */
const understood = (parts: string[]) => parts.length > 0 && parts.every((p) => p === 'Projekt' || /^Themenblock=|^Felder=/.test(p));
/** Names of profiles that the import cannot take over because their scope is not understood. Shown to the user before importing. */
export function skippedProfiles(sheets: Sheets): string[] {
  return (sheets['Adressaten'] ?? []).slice(1).filter((r) => !understood(String(r[2] ?? '').split(';').map((x) => x.trim()).filter(Boolean))).map((r) => String(r[0] ?? '').trim());
}

function fromPlain(sheets: Sheets): { name: string; data: ProjectData; history: HistoryEntry[] } {
  const body = (n: string) => (sheets[n] ?? []).slice(1).map((r) => r.map((c) => String(c ?? '').trim()));
  const fields = body('Felddefinitionen');
  const headers = fields.map((f) => f[1]!);
  const colOf = (fid: string) => fields.findIndex((f) => f[0] === fid);
  const arbeit = sheets['Arbeitspakete'] ?? [];
  const index = (arbeit[0] ?? []).map((h) => String(h).trim());
  const typeOf = (col: number) => fields[col]?.[2] as ValueType | undefined;
  // Excel hands numbers and dates back in its own shape (1234.5, 46027): the canonical text of the field type is restored; unreadable values stay as they are.
  const canon = (col: number, v: string) => { const t = typeOf(col); if (t && /^-?\d+(\.\d+)?$/.test(v.trim()) && ['Zahl', 'Währung', 'Prozent'].includes(t)) return t === 'Währung' ? Number(v).toFixed(2) : v.trim(); const p = t && ['Zahl', 'Währung', 'Prozent', 'Datum'].includes(t) && v.trim() ? parseValue(t, v) : undefined; return p?.ok ? p.value : v; };
  const rows = arbeit.slice(1).filter((r) => r.some((c) => String(c ?? '').trim() !== '')).map((r) => headers.map((h, col) => canon(col, String(r[index.indexOf(h)] ?? ''))));

  const givenLists = body('Listen');
  const listNames = [...new Set([...givenLists.map((l) => l[1]!), ...body('Wertelisten').map((e) => e[0]!)])];
  const listId = (name: string) => givenLists.find((l) => l[1] === name)?.[0] || 'L' + (listNames.indexOf(name) + 1);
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
    if (Object.keys(d).length > 2 || (type !== 'Text' && type !== 'Auto-ID')) defsFields.push(d); // a bare id column carries no definition (the export names its type anyway)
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
    lists: listNames.map((name) => { const kind = givenLists.find((l) => l[1] === name)?.[2]; return { id: listId(name), name, ...(kind ? { kind } : {}) }; }),
    entries: body('Wertelisten').map(([list, id, display, parent, active]) => ({ id: id!, list: listId(list!), display: display!, ...(parent ? { parent } : {}), active: active === 'Ja' })),
    regexes: body('Regex-Regeln').map(([id, pattern, error]) => ({ id: id!, pattern: pattern!, error: error! })),
    formulas: body('Formeln').filter((f) => f[1] === 'Feld').map(([id, , target, expr]) => ({ id: id!, col: colOf(target!), expr: exprFromNames(expr!, headers) })),
    counters: [...counters.values()],
    ...(body('Formeln').some((f) => f[1] === 'Projekt') ? { projectFormulas: body('Formeln').filter((f) => f[1] === 'Projekt') } : {}),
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
  const config = Object.fromEntries(body('Projektkonfiguration').map(([k, v]) => [k, v ?? '']));
  const named = (n: string | undefined) => (n ? headers.indexOf(n) : -1);
  const id = named(config['Objekt-ID-Feld']) >= 0 ? named(config['Objekt-ID-Feld']) : fields.findIndex((f) => f[2] === 'Auto-ID');
  const nameCol = named(config['Anzeigefeld']) >= 0 ? named(config['Anzeigefeld']) : headers.indexOf('Name');
  const layoutRows = body('Eingabelayout').map(([fid, group, order, width]) => ({ col: colOf(fid!), group: group!, width: width as 'half' | 'wide', order: Number(order) })).filter((l) => l.col >= 0);
  const layout = config['Layout'] === 'Standard' ? undefined : layoutRows.map((l, i) => ({ l, i })).sort((a, b) => (a.l.order - b.l.order) || (a.i - b.i)).map(({ l: { col, group, width } }) => ({ col, group, width }));
  for (const [field, , source, op, expected, compare, whenDate, days] of body('Prozess-Gates') as string[][]) {
    const step = steps.get(named(field));
    if (step && named(source) >= 0) (step.gates ??= []).push({ source: named(source), op: op as Gate['op'], ...(expected ? { expected } : {}), ...(compare && named(compare) >= 0 ? { compare: named(compare) } : {}), ...(whenDate && named(whenDate) >= 0 ? { whenDate: named(whenDate) } : {}), ...(days !== '' && days !== undefined ? { days: Number(days) } : {}) });
  }
  const helpFields = body('Feldhilfe').filter(([f]) => named(f) >= 0).map(([f, text, values]) => ({ col: named(f), text: text ?? '', values: values ?? '' }));
  const help = config['Hilfe: Einleitung'] || helpFields.length ? { intro: config['Hilfe: Einleitung'] ?? '', fields: helpFields } : undefined;
  let entry: EntryLayout | undefined, excelColumns: ExcelColumn[] | undefined;
  try {
    if (config['Tabellenansicht']) { const e = JSON.parse(config['Tabellenansicht']); entry = { ...e, columns: (e.columns as string[]).map(named).filter((c) => c >= 0), ...(e.card ? { card: (e.card as string[]).map(named).filter((c) => c >= 0) } : {}) }; }
    if (config['Excel-Spalten']) excelColumns = JSON.parse(config['Excel-Spalten']);
  } catch { /* checkMaster reports invalid JSON before an import gets here */ }
  if (excelColumns && excelColumns.length !== headers.length) excelColumns = undefined;
  const sprintRows = body('Sprints'), laneRows = body('Kanban'), setting = body('Kanban-Einstellung')[0];
  const statusCol = setting ? headers.indexOf(setting[0]!) : -1;
  const doneNames = new Set((setting?.[1] ?? '').split(';').map((x) => x.trim()).filter(Boolean));
  const agile: Agile | undefined = sprintRows.length || laneRows.length ? {
    sprints: sprintRows.map(([sid, goal, start, end]) => ({ id: sid!, goal: goal!, start: start!, end: end! })),
    sprintOf: Object.fromEntries(body('Sprint-Zuordnung').map(([o, sid]) => [o!, sid!])),
    ...(laneRows.length && statusCol >= 0 ? { board: { statusCol, columns: laneRows.map(([name, wip, kind]) => ({ name: name!, ...(wip ? { wip: Number(wip) } : {}), ...(kind ? { kind: kind as 'aktiv' } : {}), ...(doneNames.has(name!) ? { done: true } : {}) })) } } : {}),
  } : undefined;
  const settings = Object.fromEntries(body('Planung').map(([k, v]) => [k, v ?? '']));
  const colByName = (n: string | undefined) => (n ? headers.indexOf(n) : -1);
  const plan: PlanConfig | undefined = sheets['Planung'] ? {
    start: settings['Projektstart']!, durationCol: colByName(settings['Dauerfeld']) >= 0 ? colByName(settings['Dauerfeld']) : null, dateCol: colByName(settings['Terminfeld']) >= 0 ? colByName(settings['Terminfeld']) : null,
    defaultDays: Number(settings['Standarddauer']), workdays: (settings['Arbeitstage'] ?? '').split(';').map((d) => WEEKDAYS.indexOf(d.trim()) + 1).filter((d) => d > 0),
    holidays: body('Feiertage').map(([d]) => d!),
    ...(settings['Fristen in Arbeitstagen'] === 'ja' ? { deadlineWorkdays: true } : {}),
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
  const mgmt = managementFromSheets(body, headers);
  const tracking = trackingFromSheets(body);
  const rel: Relations = {
    v: 1,
    ...(tracking ? { tracking } : {}),
    ...(body('Statusereignisse').length ? { statusLog: body('Statusereignisse').map(([object, field, before, after, at, id, revision, source]) => ({ object: object!, col: headers.indexOf(field!), before: before ?? '', after: after ?? '', at: at!, ...(id ? { id } : {}), ...(revision ? { revision: Number(revision) } : {}), ...(source ? { source } : {}) })) } : {}),
    ...(audiences.length ? { audiences } : {}), ...(risks.length ? { risks } : {}), ...(isEmptyManagement(mgmt) ? {} : { mgmt }),
    ...(agile ? { agile } : {}), ...(plan ? { plan } : {}),
    blocks: body('Themenblöcke').map(([bid, bname, parent]) => ({ id: bid!, name: bname!, ...(parent ? { parent } : {}) })),
    blockOf: Object.fromEntries(body('Themenblöcke').flatMap(([bid, , , objects]) => (objects ?? '').split(';').map((o) => o.trim()).filter(Boolean).map((o) => [o, bid!]))),
    links: body('Abhängigkeiten').map(([from, to, type, lag]) => ({ from: from!, to: to!, type: type!, lag: Number(lag) })),
  };
  const pieces = body('Delegation-Daten');
  const full = (id: string, column: string, cell: string | undefined) => (cell === LONG
    ? pieces.filter((p) => p[0] === id && p[1] === column).sort((a, b) => Number(a[2]) - Number(b[2])).map((p) => p[3]).join('') : cell ?? '');
  const log = body('Delegationshistorie');
  const roundsOf = (id: string) => {
    const rounds: ReturnRound[] = [];
    for (const [owner, no, at, modified, hash, object, field, before, after, result, reason] of log) {
      if (owner !== id) continue;
      let round = rounds.find((z) => z.no === Number(no));
      if (!round) rounds.push((round = { no: Number(no), at: at ?? '', hash: hash ?? '', ...(modified ? { modified } : {}), lines: [] }));
      round.lines.push({ object: object ?? '', field: field ?? '', before: before ?? '', after: after ?? '', result: result === 'übernommen' ? 'übernommen' : 'nicht übernommen', reason: reason ?? '' });
    }
    return rounds.sort((a, b) => a.no - b.no);
  };
  const issued = body('Delegation-Baseline').map(([iid, at, revision, state, counter, delegation, columns, objects, values, origin, recipient, description, due, profile, mstatus, returned, interims, base, added]) => {
    const returns = roundsOf(iid!), back = full(iid!, 'Zurückgegeben', returned), compare = full(iid!, 'Vergleichsstand', base), extra = full(iid!, 'Neue Objekte', added);
    return {
      id: iid!, ...(origin ? { project: origin } : {}), at: at!, revision: Number(revision),
      objects: JSON.parse(full(iid!, 'Objekte', objects)) as string[], columns: JSON.parse(full(iid!, 'Spalten', columns)) as string[], values: JSON.parse(full(iid!, 'Werte', values)) as string[][],
      ...(counter && delegation ? { reservation: { delegation, counter } } : {}), state: state as 'prepared' | 'issued' | 'failed',
      ...(recipient ? { recipient } : {}), ...(description ? { description } : {}), ...(due ? { due } : {}), ...(profile ? { profile } : {}),
      ...(mstatus ? { status: mstatus as 'open' | 'closed' | 'revoked' } : {}), ...(back ? { returned: JSON.parse(back) as string[] } : {}),
      ...(compare ? { base: JSON.parse(compare) as string[][] } : {}), ...(returns.length ? { returns } : interims ? { interims: JSON.parse(interims) } : {}),
      ...(extra ? JSON.parse(extra) as { uuids?: string[]; fresh?: string[]; open?: boolean; created?: { key?: string; id: string }[] } : {}),
    };
  });
  const data = validate({
    version: 1, headers, id, label: nameCol >= 0 && nameCol !== id ? nameCol : id, steps: [...steps.values()], rows, ...(layout ? { layout } : {}), defs, ...(help ? { help } : {}), ...(entry ? { entry } : {}), ...(excelColumns ? { excelColumns } : {}),
    ...(issued.length ? { issued } : {}),
    ...(rel.links.length || rel.blocks.length || rel.agile || rel.plan || rel.audiences || rel.risks || rel.mgmt || rel.tracking || rel.statusLog ? { rel } : {}),
  });
  return { name: body('Projekt')[0]?.[1] || 'Mastervorlage', data, history: historyFromRows(body('Historie')) };
}

/** Technical ids of fields and objects, so that a restore from Excel alone keeps them. */
export interface Identities { fields: [string, string][]; objects: [string, string][] }
export function masterSheets(data: Parameters<typeof plainSheets>[0], info: Parameters<typeof plainSheets>[1] & { identities?: Identities }, history?: Parameters<typeof plainSheets>[2]) {
  const ids = info.identities;
  return splitLong({ ...plainSheets(data, info, history),
    ...(ids ? { 'Identitäten': [['Art', 'Bezeichnung', 'UUID'], ...ids.fields.map(([n, u]) => ['Feld', n, u]), ...ids.objects.map(([n, u]) => ['Objekt', n, u])] } : {}),
    ...resultSheets(data, { revision: info.revision, history: history ?? [] }) });
}
export function projectFromMaster(sheets: Parameters<typeof fromPlain>[0]) { return fromPlain(normalizeSheets(joinLong(sheets))); }
