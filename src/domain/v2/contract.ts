// V2 master workbook contract (phase A of epic #5): sheet and column spec plus a checker for the whole workbook.
// Pure domain code: input is the content of the sheets (first row = headers), output is a list of findings. No Excel, no I/O.
// The checker is the executable form of docs/v2/02-excel-vertrag.md and docs/adr/0019-excel-format-contract.md.

import { RESULT_SHEETS } from './results.js';
import { joinLong, TEXT_SHEET } from './limits.js';
import { computeRow, evalFormula, roundAway } from './formula.js';
import { parseId } from './numbering.js';
import { numberOf } from './fieldtypes.js';
import { describe, MAX_FINDINGS } from './diagnostics.js';
import { parseValue, VALUE_TYPES, type ValueType } from './fieldtypes.js';

export type Sheets = Record<string, string[][]>;
export interface Finding { severity: 'error' | 'warn'; code: string; sheet: string; message: string; /** Excel row and column (1-based) */ row?: number; column?: number; field?: string; value?: string; kind?: string; fix?: string; /** whether the file may still be taken over */ blocks?: boolean }

export const FORMAT_VERSION = 2;
/** Required sheets with their exact column headers, in order. Optional sheets are checked when present. */
/** Optional trailing columns that are accepted after the fixed header (older files without them stay valid). */
import { MGMT_SHEETS, MGMT_TAIL, managementProblems } from './management.js';
import { TRACK_SHEETS } from './tracking.js';
export const TAIL: Record<string, string[]> = { 'Adressaten': ['ID'], 'Historie': ['Zeitpunkt', 'Feld', 'Vorher', 'Nachher'], 'Listen': ['Art'], 'Delegation-Baseline': ['Empfänger', 'Auftrag', 'Frist', 'Profil', 'Verwaltungsstatus', 'Zurückgegeben', 'Zwischenstände', 'Vergleichsstand', 'Neue Objekte'] };
Object.assign(TAIL, MGMT_TAIL, { 'Kanban': ['Art'], 'Statusereignisse': ['Ereignis-ID', 'Revision', 'Quelle'], 'Projekt-Meilensteine': ['Baseline-Verlauf'] });
export const SHEETS: Record<string, { required: boolean; columns: string[] }> = {
  'Delegationshistorie': { required: false, columns: ['Delegations-ID', 'Rückgabe', 'Zeitpunkt', 'Datei geändert', 'Prüfsumme', 'Objekt-ID', 'Feld', 'Vorher', 'Nachher', 'Ergebnis', 'Grund'] },
  'Delegation-Daten': { required: false, columns: ['Delegations-ID', 'Spalte', 'Teil', 'Inhalt'] },
  'Projekt': { required: true, columns: ['Projekt-ID', 'Name', 'Methode', 'Revision', 'Formatversion'] },
  'Arbeitspakete': { required: true, columns: [] }, // columns come from Felddefinitionen
  'Felddefinitionen': { required: true, columns: ['Feld-ID', 'Name', 'Typ', 'Pflicht', 'Liste', 'Standardwert', 'Regex-ID', 'Nummernkreis', 'Abhängiges Feld'] },
  'Wertelisten': { required: true, columns: ['Liste', 'ID', 'Anzeigewert', 'Übergeordnete ID', 'Aktiv'] },
  'Nummernkreise': { required: true, columns: ['ID', 'Schema', 'Regex-ID', 'Start', 'Letzter Wert', 'Schritt', 'Scope', 'Reset', 'Reserviert von', 'Reserviert bis', 'Delegation'] },
  'Regex-Regeln': { required: true, columns: ['ID', 'Muster', 'Fehler', 'Excel-Formel als Text'] },
  'Formeln': { required: true, columns: ['ID', 'Zielart', 'Ziel', 'Ausdruck', 'Excel-Beispiel'] },
  'Regeln': { required: true, columns: ['ID', 'Typ', 'Quelle', 'Ziel', 'Bedingung'] },
  'Abhängigkeiten': { required: true, columns: ['Vorgänger', 'Nachfolger', 'Typ', 'Versatz AT'] },
  'Meilensteine': { required: true, columns: ['Objekt-ID', 'Bezeichnung', 'Soll', 'Prognose', 'Ist'] },
  'Delegationen': { required: true, columns: ['ID', 'Empfänger', 'Block', 'Ausgangsrevision', 'Status', 'Rückgabe', 'Bearbeitbar', 'Nur lesen', 'Weglassen'] },
  'Historie': { required: true, columns: ['Revision', 'Ereignis', 'Objekt'] },
  'Eingabelayout': { required: true, columns: ['Feld-ID', 'Gruppe', 'Reihenfolge', 'Breite'] },
  'Themenblöcke': { required: false, columns: ['ID', 'Name', 'Übergeordnete ID', 'Objekte'] },
  'Listen': { required: false, columns: ['Listen-ID', 'Name'] },
  'Delegation-Baseline': { required: false, columns: ['Delegations-ID', 'Zeitpunkt', 'Revision', 'Status', 'Nummernkreis', 'Reservierung', 'Spalten', 'Objekte', 'Werte', 'Projekt-ID'] },
  'Projektkonfiguration': { required: false, columns: ['Einstellung', 'Wert'] },
  'Feldhilfe': { required: false, columns: ['Feld', 'Text', 'Werte'] },
  'Prozess-Gates': { required: false, columns: ['Feld', 'Nr', 'Quelle', 'Operator', 'Erwartet', 'Vergleichsfeld', 'Datumsfeld', 'Tage'] },
  'Nummernkreis-Zustand': { required: false, columns: ['Nummernkreis', 'Delegation', 'Name', 'Jahr', 'Reservierungsjahr', 'Verbraucht', 'Geschlossen'] },
  'Planung': { required: false, columns: ['Einstellung', 'Wert'] },
  'Feiertage': { required: false, columns: ['Datum'] },
  'Sprints': { required: false, columns: ['Sprint-ID', 'Ziel', 'Start', 'Ende'] },
  'Kanban': { required: false, columns: ['Spalte', 'WIP-Limit'] },
  'Kanban-Einstellung': { required: false, columns: ['Statusfeld', 'Fertig-Spalten'] },
  'Sprint-Zuordnung': { required: false, columns: ['Objekt-ID', 'Sprint-ID'] },
  'Adressaten': { required: false, columns: ['Profil', 'Ansichten', 'Scope'] },
  'Risiken': { required: false, columns: ['ID', 'Risiko', 'Wahrscheinlichkeit', 'Auswirkung', 'Maßnahme', 'Verantwortlicher'] },
};
SHEETS['Identitäten'] = { required: false, columns: ['Art', 'Bezeichnung', 'UUID'] };
SHEETS['Statusereignisse'] = { required: false, columns: ['Objekt-ID', 'Statusfeld', 'Vorher', 'Nachher', 'Zeitpunkt'] };
for (const [n, columns] of Object.entries(RESULT_SHEETS)) SHEETS[n] = { required: false, columns };
SHEETS[TEXT_SHEET] = { required: false, columns: ['ID', 'Teil', 'Inhalt'] };
for (const [n, columns] of Object.entries({ ...MGMT_SHEETS, ...TRACK_SHEETS })) SHEETS[n] = { required: false, columns: n === 'Projekt-Meilensteine' ? columns.slice(0, -1) : columns };
export const FIELD_TYPES = ['Auto-ID', 'Text', 'Langtext', 'Zahl', 'Währung', 'Prozent', 'Datum', 'Ja/Nein', 'Einzelauswahl', 'Mehrfachauswahl', 'Status', 'Referenz', 'Formel', 'URL', 'E-Mail'];
export const LIST_TYPES = ['Einzelauswahl', 'Status', 'Referenz'];
export const RULE_TYPES = ['Pflicht', 'Voraussetzung', 'Eindeutigkeit', 'Abhängige Auswahl'];
export const LINK_TYPES = ['EA', 'AA', 'EE', 'AE'];
export const REGEX_MAX = 200;
/** Working days in the sheet `Planung`, Monday first. */
export const WEEKDAYS = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'];

const place = (rows: Record<string, string>[], head: string[], o: Record<string, string>, field: string): Partial<Finding> => ({ row: rows.indexOf(o) + 2, column: head.indexOf(field) + 1, field, value: o[field] ?? '' });
const find = (sheet: string, code: string, message: string, severity: Finding['severity'] = 'error'): Finding => ({ severity, code, sheet, message });
const table = (rows: string[][] | undefined) => {
  const [first = [], ...body] = rows ?? [];
  const head = first.map((h) => String(h).trim());
  return { head, rows: body.map((r) => Object.fromEntries(head.map((h, i) => [h, String(r[i] ?? '').trim()]))) as Record<string, string>[] };
};
/** Strict: 2027-02-30 is not a date (Date.parse alone would roll it over to March). */
const dateOf = (s: string) => {
  const t = /^\d{4}-\d{2}-\d{2}$/.test(s) ? Date.parse(s + 'T00:00:00Z') : NaN;
  return Number.isNaN(t) || new Date(t).toISOString().slice(0, 10) !== s ? NaN : t;
};
const DAY = 86400000;

export { evalFormula } from './formula.js';

/** Heuristic against catastrophic backtracking: nested quantifiers and alternation under a quantifier are rejected. */
export function regexProblem(pattern: string): string | null {
  if (pattern.length > REGEX_MAX) return `Muster länger als ${REGEX_MAX} Zeichen`;
  try { new RegExp(pattern); } catch { return 'Muster ist kein gültiger regulärer Ausdruck'; }
  // walk the pattern: a repeated group must contain neither a repetition nor an alternative, at any depth
  const plain = pattern.replace(/\\./g, 'a').replace(/\[[^\]]*\]/g, 'a');
  const groups: { repeats: boolean; either: boolean }[] = [];
  let unbounded = 0;
  for (let i = 0; i < plain.length; i++) {
    const ch = plain[i]!, top = groups.at(-1);
    if (ch === '(') groups.push({ repeats: false, either: false });
    else if (ch === '|' && top) top.either = true;
    else if (ch === '+' || ch === '*' || ch === '{') { if (top) top.repeats = true; if (ch !== '{' || /^\{\d+,\}/.test(plain.slice(i))) unbounded++; }
    else if (ch === ')') {
      const g = groups.pop()!, repeated = /^[+*{]/.test(plain.slice(i + 1));
      if (repeated && g.repeats) return 'verschachtelte Quantoren (ReDoS-Gefahr)';
      if (repeated && g.either) return 'Alternative unter Quantor (ReDoS-Gefahr)';
      const parent = groups.at(-1);
      if (parent) { parent.repeats ||= g.repeats; parent.either ||= g.either; }
    }
  }
  if (unbounded > 3) return 'mehr als drei unbegrenzte Wiederholungen';
  if (/\\[1-9]/.test(pattern) || /\(\?[=!<]/.test(pattern)) return 'Rückverweis oder Lookaround liegt außerhalb der gemeinsamen Teilmenge';
  return null;
}

function checkPlain(sheets: Sheets): Finding[] {
  const out: Finding[] = [];
  for (const [name, spec] of Object.entries(SHEETS)) {
    const rows = sheets[name];
    if (!rows) { if (spec.required) out.push(find(name, 'sheet-missing', `Blatt „${name}“ fehlt`)); continue; }
    if (spec.columns.length && ![spec.columns, [...spec.columns, ...(TAIL[name] ?? [])]].some((ok) => JSON.stringify(rows[0]?.map((h) => String(h).trim())) === JSON.stringify(ok))) out.push(find(name, 'header', `Kopfzeile weicht ab; erwartet: ${spec.columns.join(' | ')}`));
  }
  for (const [name, rows] of Object.entries(sheets)) {
    const heads = (rows[0] ?? []).map((h) => String(h).trim()).filter(Boolean);
    const twice = heads.find((h, i) => heads.indexOf(h) !== i);
    if (twice) out.push(find(name, 'header', `Die Spalte „${twice}“ kommt mehrfach vor; die Zuordnung wäre mehrdeutig.`));
  }
  for (const name of Object.keys(sheets)) if (!SHEETS[name] && name !== 'Auswahllisten' && (sheets[name]?.length ?? 0) > 0) out.push(find(name, 'sheet-unknown', `Das Blatt „${name}“ gehört nicht zum Format und wird nicht übernommen.`, 'warn'));
  if (out.some((f) => f.code === 'sheet-missing' || f.code === 'header')) return out;

  const T = (n: string) => table(sheets[n]);
  const fields = T('Felddefinitionen').rows, packages = T('Arbeitspakete'), lists = T('Wertelisten').rows, ranges = T('Nummernkreise').rows;
  const regexes = T('Regex-Regeln').rows, formulas = T('Formeln').rows, rules = T('Regeln').rows, links = T('Abhängigkeiten').rows;
  const unique = (sheet: string, what: string, values: string[]) => { const seen = new Set<string>(), dup = new Set<string>(); for (const x of values) { if (seen.has(x)) dup.add(x); seen.add(x); } for (const v of dup) out.push(find(sheet, 'duplicate-id', `${what} „${v}“ kommt mehrfach vor`)); }; // linear, not indexOf per value

  // --- versions, ids
  const project = T('Projekt').rows[0];
  if (!project) out.push(find('Projekt', 'project-missing', 'Keine Projektzeile'));
  else if (project['Formatversion'] !== String(FORMAT_VERSION)) out.push(find('Projekt', 'format-version', `Formatversion ${project['Formatversion']} ist nicht ${FORMAT_VERSION}`));
  unique('Felddefinitionen', 'Feld-ID', fields.map((f) => f['Feld-ID']!));
  unique('Felddefinitionen', 'Feldname', fields.map((f) => f['Name']!));
  unique('Wertelisten', 'Listeneintrag', lists.map((l) => l['Liste'] + '/' + l['ID']));
  const idField = fields.find((f) => f['Typ'] === 'Auto-ID');
  const idCol = idField?.['Name'] ?? '';
  const objects = packages.rows;
  unique('Arbeitspakete', 'Objekt-ID', objects.map((o) => o[idCol] ?? ''));
  if (!idField) out.push(find('Felddefinitionen', 'no-id-field', 'Kein Feld vom Typ Auto-ID'));
  const objectIds = new Set(objects.map((o) => o[idCol]));

  // --- field definitions against the data columns
  for (const f of fields) {
    if (!FIELD_TYPES.includes(f['Typ']!)) out.push(find('Felddefinitionen', 'field-type', `${f['Feld-ID']}: Typ „${f['Typ']}“ unbekannt`));
    if (!packages.head.includes(f['Name']!)) out.push(find('Felddefinitionen', 'field-no-column', `${f['Feld-ID']} „${f['Name']}“ hat keine Spalte in Arbeitspakete`));
  }
  for (const h of packages.head) if (!fields.some((f) => f['Name'] === h)) out.push(find('Arbeitspakete', 'column-no-field', `Spalte „${h}“ hat keine Felddefinition`));

  // --- typed values: the same parser as for every other way of editing (type, length, canonical form)
  for (const f of fields.filter((x) => (VALUE_TYPES as readonly string[]).includes(x['Typ']!) && x['Typ'] !== 'Text' && x['Typ'] !== 'Langtext')) {
    for (const o of objects) {
      const v = o[f['Name']!] ?? '';
      if (v === '') continue;
      const p = parseValue(f['Typ'] as ValueType, v, 'datei');
      if (!p.ok) out.push({ ...find('Arbeitspakete', 'type-value', `${o[idCol]}: „${f['Name']}“ (${f['Typ']}): ${p.error}`), ...place(objects, packages.head, o, f['Name']!) });
    }
  }

  // --- lists: cells hold the display value, resolved to the stable entry id; dependent lists
  const entries = (list: string) => lists.filter((l) => l['Liste'] === list);
  const resolve = (list: string, shown: string) => { const m = entries(list).filter((l) => l['Anzeigewert'] === shown); return m.length === 1 ? m[0]! : null; };
  for (const list of new Set(lists.map((l) => l['Liste']))) unique('Wertelisten', `Anzeigewert in „${list}“`, entries(list!).map((l) => l['Anzeigewert']!));
  for (const f of fields.filter((x) => LIST_TYPES.includes(x['Typ']!))) {
    if (!f['Liste'] || !entries(f['Liste']).length) { out.push(find('Felddefinitionen', 'list-missing', `${f['Feld-ID']}: Liste „${f['Liste']}“ fehlt`)); continue; }
    for (const o of objects) {
      const shown = o[f['Name']!] ?? '';
      if (!shown) { if (f['Pflicht'] === 'Ja') out.push(find('Arbeitspakete', 'required-empty', `${o[idCol]}: Pflichtfeld „${f['Name']}“ ist leer`, 'warn')); continue; }
      const hit = resolve(f['Liste']!, shown);
      if (!hit) out.push({ ...find('Arbeitspakete', 'list-value', `${o[idCol]}: „${shown}“ ist kein eindeutiger Eintrag der Liste „${f['Liste']}“`), ...place(objects, packages.head, o, f['Name']!) });
      else if (hit['Aktiv'] !== 'Ja') out.push(find('Arbeitspakete', 'list-inactive', `${o[idCol]}: Eintrag „${shown}“ ist inaktiv`, 'warn'));
    }
    if (f['Abhängiges Feld']) {
      const parent = fields.find((x) => x['Feld-ID'] === f['Abhängiges Feld']);
      if (!parent) { out.push(find('Felddefinitionen', 'dependent-field', `${f['Feld-ID']}: Abhängiges Feld ${f['Abhängiges Feld']} gibt es nicht`)); continue; }
      for (const o of objects) {
        const child = resolve(f['Liste']!, o[f['Name']!] ?? ''), top = resolve(parent['Liste'] ?? '', o[parent['Name']!] ?? '');
        if (child && top && child['Übergeordnete ID'] !== top['ID']) out.push({ ...find('Arbeitspakete', 'dependent-value', `${o[idCol]}: „${o[f['Name']!]}“ gehört nicht zu „${o[parent['Name']!]}“`), ...place(objects, packages.head, o, f['Name']!) });
      }
    }
  }

  // --- regular expressions and number ranges
  for (const r of regexes) { const p = regexProblem(r['Muster'] ?? ''); if (p) out.push(find('Regex-Regeln', 'regex', `${r['ID']}: ${p}`)); }
  const regexOf = (id: string) => regexes.find((r) => r['ID'] === id);
  for (const f of fields) if (f['Regex-ID'] && !regexOf(f['Regex-ID']!)) out.push(find('Felddefinitionen', 'regex-ref', `${f['Feld-ID']}: Regex ${f['Regex-ID']} gibt es nicht`));
  for (const f of fields.filter((x) => x['Regex-ID'] && regexOf(x['Regex-ID']!) && !regexProblem(regexOf(x['Regex-ID']!)!['Muster']!))) {
    const re = new RegExp(regexOf(f['Regex-ID']!)!['Muster']!);
    for (const o of objects) if (o[f['Name']!] && !re.test(o[f['Name']!]!)) out.push({ ...find('Arbeitspakete', 'regex-value', `${o[idCol]}: „${o[f['Name']!]}“ verletzt ${f['Regex-ID']}`), ...place(objects, packages.head, o, f['Name']!) });
  }
  const reserved: { id: string; from: number; to: number }[] = [];
  for (const nk of ranges) {
    if (!/^[^{}]*(\{(YYYY|SEQ:\d+)\}[^{}]*)+$/.test(nk['Schema']!) || !/\{SEQ:\d+\}/.test(nk['Schema']!)) out.push(find('Nummernkreise', 'schema', `${nk['ID']}: Schema „${nk['Schema']}“ ungültig`));
    if (nk['Regex-ID'] && !regexOf(nk['Regex-ID']!)) out.push(find('Nummernkreise', 'regex-ref', `${nk['ID']}: Regex ${nk['Regex-ID']} gibt es nicht`));
    const used = fields.filter((f) => f['Nummernkreis'] === nk['ID']);
    if (!used.length) out.push(find('Nummernkreise', 'range-unused', `${nk['ID']} wird von keinem Feld benutzt`, 'warn'));
    const last = Number(nk['Letzter Wert']);
    const states = T('Nummernkreis-Zustand').rows.filter((z) => z['Nummernkreis'] === nk['ID']);
    const year = nk['Reset'] === 'Jährlich' ? states.find((z) => z['Jahr'])?.['Jahr'] : undefined;
    const sequence = (id: string) => (year ? parseId(nk['Schema']!, id) : null);
    const seqs = used.flatMap((f) => objects.map((o) => {
      const id = o[f['Name']!] ?? '', p = sequence(id);
      return p?.year !== undefined ? (String(p.year) === year ? p.seq : NaN) : Number(/(\d+)$/.exec(id)?.[1] ?? NaN);
    })).filter((n) => !Number.isNaN(n));
    if (seqs.length && Math.max(...seqs) > last) out.push(find('Nummernkreise', 'counter-behind', `${nk['ID']}: Zähler ${last} liegt unter der höchsten vergebenen Nummer ${Math.max(...seqs)}`));
    if (nk['Reserviert von'] || nk['Reserviert bis']) {
      const from = Number(nk['Reserviert von']), to = Number(nk['Reserviert bis']);
      if (!(from >= 0) || !(to >= from) || (from <= last && to > last && !(year && states.some((z) => z['Delegation'] === nk['Delegation'] && z['Reservierungsjahr'] && z['Reservierungsjahr'] !== year)))) out.push(find('Nummernkreise', 'reservation', `${nk['ID']}: Reservierung ${from}–${to} darf den Zähler ${last} nicht überschneiden (entweder ganz dahinter oder, wie die App sie anlegt, ganz bis zum Zähler)`));
      else reserved.push({ id: nk['ID']!, from, to });
      if (!nk['Delegation']) out.push(find('Nummernkreise', 'reservation', `${nk['ID']}: Reservierung ohne Delegation`));
    }
  }
  // lists (stable ids, also for lists without entries) and the baselines of handed-out delegations
  unique('Listen', 'Listen-ID', T('Listen').rows.map((l) => l['Listen-ID']!));
  unique('Listen', 'Name', T('Listen').rows.map((l) => l['Name']!));
  for (const e of lists) if (sheets['Listen'] && !T('Listen').rows.some((l) => l['Name'] === e['Liste'])) out.push(find('Listen', 'list-unknown', `Liste „${e['Liste']}“ steht nicht im Blatt Listen`));
  for (const d of T('Delegation-Baseline').rows) {
    for (const col of ['Spalten', 'Objekte', 'Werte']) { if (d[col] === '@Delegation-Daten') continue; try { if (!Array.isArray(JSON.parse(d[col]!))) throw 0; } catch { out.push(find('Delegation-Baseline', 'baseline-json', `${d['Delegations-ID']}: ${col} ist keine JSON-Liste`)); } }
    if (!['prepared', 'issued', 'failed'].includes(d['Status']!)) out.push(find('Delegation-Baseline', 'baseline-state', `${d['Delegations-ID']}: Status „${d['Status']}“ unbekannt`));
  }
  for (const d of T('Delegation-Baseline').rows) {
    if (d['Verwaltungsstatus'] && !['open', 'closed', 'revoked'].includes(d['Verwaltungsstatus'])) out.push(find('Delegation-Baseline', 'baseline-status', `${d['Delegations-ID']}: Verwaltungsstatus „${d['Verwaltungsstatus']}“ ist unbekannt (open, closed, revoked).`));
    if (d['Frist'] && !/^\d{4}-\d{2}-\d{2}$/.test(d['Frist'])) out.push(find('Delegation-Baseline', 'baseline-due', `${d['Delegations-ID']}: Frist „${d['Frist']}“ ist kein Datum (JJJJ-MM-TT).`));
    if (d['Zurückgegeben'] && d['Zurückgegeben'] !== '@Delegation-Daten') { try { if (!Array.isArray(JSON.parse(d['Zurückgegeben']))) throw 0; } catch { out.push(find('Delegation-Baseline', 'baseline-json', `${d['Delegations-ID']}: „Zurückgegeben“ ist keine Liste.`)); } }
    if (d['Zwischenstände']) { try { if (!Array.isArray(JSON.parse(d['Zwischenstände']))) throw 0; } catch { out.push(find('Delegation-Baseline', 'baseline-json', `${d['Delegations-ID']}: „Zwischenstände“ ist keine Liste.`)); } }
  }
  unique('Delegation-Baseline', 'Delegations-ID', T('Delegation-Baseline').rows.map((d) => d['Delegations-ID']!));
  // project configuration, field help and gates refer to fields by their names
  const fieldNames = new Set(fields.map((f) => f['Name']));
  for (const c of T('Projektkonfiguration').rows) {
    if ((c['Einstellung'] === 'Anzeigefeld' || c['Einstellung'] === 'Objekt-ID-Feld') && !fieldNames.has(c['Wert'])) out.push(find('Projektkonfiguration', 'config-field', `${c['Einstellung']}: Feld „${c['Wert']}“ gibt es nicht`));
    if (['Tabellenansicht', 'Excel-Spalten'].includes(c['Einstellung']!)) { try { JSON.parse(c['Wert']!); } catch { out.push(find('Projektkonfiguration', 'config-json', `${c['Einstellung']} ist kein gültiges JSON`)); } }
  }
  for (const h of T('Feldhilfe').rows) if (!fieldNames.has(h['Feld'])) out.push(find('Feldhilfe', 'help-field', `Feld „${h['Feld']}“ gibt es nicht`));
  for (const g of T('Prozess-Gates').rows) {
    for (const col of ['Feld', 'Quelle']) if (!fieldNames.has(g[col])) out.push(find('Prozess-Gates', 'gate-field', `${col} „${g[col]}“ gibt es nicht`));
    if (!['filled', 'equals', 'done', 'positive', 'dateOrder'].includes(g['Operator']!)) out.push(find('Prozess-Gates', 'gate-op', `Operator „${g['Operator']}“ unbekannt`));
  }
  // state sheet: refers to existing counters; consumed numbers lie inside their reservation
  for (const z of T('Nummernkreis-Zustand').rows) {
    const nk = ranges.find((r) => r['ID'] === z['Nummernkreis']);
    if (!nk) { out.push(find('Nummernkreis-Zustand', 'state-counter', `Nummernkreis ${z['Nummernkreis']} gibt es nicht`)); continue; }
    if (z['Jahr'] && !/^\d{4}$/.test(z['Jahr']!)) out.push(find('Nummernkreis-Zustand', 'state-year', `${z['Nummernkreis']}: Jahr „${z['Jahr']}“ ungültig`));
    if (z['Reservierungsjahr'] && !/^\d{4}$/.test(z['Reservierungsjahr']!)) out.push(find('Nummernkreis-Zustand', 'state-year', `${z['Nummernkreis']}: Reservierungsjahr „${z['Reservierungsjahr']}“ ungültig`));
    if (z['Geschlossen'] && !['Ja', 'Nein'].includes(z['Geschlossen']!)) out.push(find('Nummernkreis-Zustand', 'state-closed', `${z['Nummernkreis']}: Geschlossen muss Ja oder Nein sein`));
    if (z['Delegation']) {
      const r = ranges.find((x) => x['ID'] === z['Nummernkreis'] && x['Delegation'] === z['Delegation'] && x['Reserviert von']);
      if (!r) { out.push(find('Nummernkreis-Zustand', 'state-reservation', `${z['Nummernkreis']}: Reservierung für ${z['Delegation']} gibt es nicht`)); continue; }
      for (const n of (z['Verbraucht'] ?? '').split(';').map((x) => x.trim()).filter(Boolean)) {
        if (!/^\d+$/.test(n) || Number(n) < Number(r['Reserviert von']) || Number(n) > Number(r['Reserviert bis'])) out.push(find('Nummernkreis-Zustand', 'state-used', `${z['Nummernkreis']}: verbrauchte Nummer „${n}“ liegt nicht in der Reservierung`));
      }
    }
  }
  reserved.sort((a, b) => a.from - b.from);
  for (let i = 1; i < reserved.length; i++) if (reserved[i]!.id === reserved[i - 1]!.id && reserved[i]!.from <= reserved[i - 1]!.to) out.push(find('Nummernkreise', 'reservation-overlap', `Reservierungen von ${reserved[i]!.id} überlappen`));

  // --- formulas: the same engine and rounding as the application
  const usable: { fx: Record<string, string>; name: string }[] = [];
  for (const fx of formulas) {
    const target = fx['Zielart'] === 'Feld' ? fields.find((f) => f['Feld-ID'] === fx['Ziel']) : null;
    if (fx['Zielart'] === 'Feld' && (!target || target['Typ'] !== 'Formel')) { out.push(find('Formeln', 'formula-target', `${fx['ID']}: Ziel ${fx['Ziel']} ist kein Formelfeld`)); continue; }
    if (fx['Zielart'] !== 'Feld' && fx['Zielart'] !== 'Projekt') { out.push(find('Formeln', 'formula-target', `${fx['ID']}: Zielart „${fx['Zielart']}“ unbekannt`)); continue; }
    if (fx['Zielart'] === 'Projekt') { out.push(find('Formeln', 'formula-unsupported', `${fx['ID']}: Projektformeln werden aufbewahrt, aber nicht ausgeführt.`, 'warn')); continue; }
    usable.push({ fx: fx as Record<string, string>, name: target!['Name']! });
  }
  if (usable.length) {
    const defs = usable.map((u) => ({ field: u.name, expr: u.fx['Ausdruck']! }));
    try {
      const reported = new Set<string>();
      for (const o of objects) {
        const values: Record<string, number | null> = {};
        for (const [k, x] of Object.entries(o)) values[k] = numberOf(String(x ?? '').trim());
        const result = computeRow(defs, values);
        for (const u of usable) {
          const stored = String(o[u.name] ?? '').trim(), v = result.values[u.name];
          // missing operands or division by zero leave the field empty, as in the application
          const expected = v === null || v === undefined ? null : roundAway(v, 2);
          if (expected === null ? stored === '' : Math.abs(Number(stored) - expected) <= 1e-9 && stored !== '') continue;
          if (reported.has(u.name)) continue;
          reported.add(u.name);
          out.push({ ...find('Arbeitspakete', 'formula-value', `${o[idCol]}: „${u.name}“ ist ${stored || 'leer'}, berechnet ${expected ?? 'nichts'}`), ...place(objects, packages.head, o, u.name) });
        }
      }
    } catch (e) { out.push(find('Formeln', 'formula-eval', (e as Error).message)); }
    for (const u of usable) { const problem = evalFormula(u.fx['Ausdruck']!, () => 1); if (typeof problem === 'string') out.push(find('Formeln', 'formula-eval', `${u.fx['ID']}: ${problem}`)); }
  }

  // --- dependencies: one source of truth, no cycles, schedule contradictions
  const planStart = fields.find((f) => f['Name'] === 'Planstart')?.['Name'], planEnd = fields.find((f) => f['Name'] === 'Planende')?.['Name'];
  const byId = new Map(objects.map((o) => [o[idCol]!, o]));
  const edges = new Set<string>();
  for (const l of links) {
    if (!objectIds.has(l['Vorgänger']) || !objectIds.has(l['Nachfolger'])) { out.push(find('Abhängigkeiten', 'link-ref', `${l['Vorgänger']} → ${l['Nachfolger']}: Objekt gibt es nicht`)); continue; }
    if (!LINK_TYPES.includes(l['Typ']!)) out.push(find('Abhängigkeiten', 'link-type', `${l['Vorgänger']} → ${l['Nachfolger']}: Typ „${l['Typ']}“ unbekannt`));
    if (!/^-?\d+$/.test(l['Versatz AT']!)) out.push(find('Abhängigkeiten', 'link-offset', `${l['Vorgänger']} → ${l['Nachfolger']}: Versatz „${l['Versatz AT']}“ ist keine ganze Zahl`));
    edges.add(l['Vorgänger'] + '>' + l['Nachfolger']);
    if (l['Typ'] === 'EA' && planStart && planEnd) {
      const a = dateOf(byId.get(l['Vorgänger']!)![planEnd]!), b = dateOf(byId.get(l['Nachfolger']!)![planStart]!);
      if (!Number.isNaN(a) && !Number.isNaN(b) && b < a + Number(l['Versatz AT']) * DAY) out.push(find('Abhängigkeiten', 'schedule', `${l['Vorgänger']} → ${l['Nachfolger']}: Nachfolger beginnt vor dem Ende des Vorgängers`));
    }
  }
  const predColumn = packages.head.includes('Vorgänger');
  if (predColumn) for (const o of objects) for (const p of (o['Vorgänger'] ?? '').split(';').map((x) => x.trim()).filter(Boolean)) if (!edges.has(p + '>' + o[idCol])) out.push(find('Abhängigkeiten', 'link-missing', `${p} → ${o[idCol]} steht in der Spalte Vorgänger, aber nicht im Blatt Abhängigkeiten (zwei Quellen für dieselbe Aussage)`));
  const next = new Map<string, string[]>(); for (const e of edges) { const [a, b] = e.split('>') as [string, string]; next.set(a, [...(next.get(a) ?? []), b]); }
  const state = new Map<string, number>();
  // iterative depth-first search: a long dependency chain (thousands of objects) must not exhaust the call stack
  const cyclic = (start: string): boolean => {
    if (state.get(start)) return false;
    const stack: [string, number][] = [[start, 0]];
    state.set(start, 1);
    while (stack.length) {
      const top = stack[stack.length - 1]!, kids = next.get(top[0]) ?? [];
      if (top[1] >= kids.length) { state.set(top[0], 2); stack.pop(); continue; }
      const m = kids[top[1]++]!;
      if (state.get(m) === 1) return true;
      if (!state.get(m)) { state.set(m, 1); stack.push([m, 0]); }
    }
    return false;
  };
  if ([...next.keys()].some(cyclic)) out.push(find('Abhängigkeiten', 'cycle', 'Die Abhängigkeiten enthalten einen Zyklus'));

  // --- topic blocks (work breakdown structure): tree without cycles, every object in at most one block
  const blocks = T('Themenblöcke').rows, blockIds = new Set(blocks.map((b) => b['ID']));
  unique('Themenblöcke', 'Themenblock-ID', blocks.map((b) => b['ID']!));
  const assigned = new Map<string, string>();
  for (const b of blocks) {
    if (b['Übergeordnete ID'] && !blockIds.has(b['Übergeordnete ID'])) out.push(find('Themenblöcke', 'block-parent', `${b['ID']}: Obergruppe ${b['Übergeordnete ID']} gibt es nicht`));
    for (let up = b, n = 0; up && n <= blocks.length; n++, up = blocks.find((x) => x['ID'] === up!['Übergeordnete ID'])!) if (n === blocks.length) { out.push(find('Themenblöcke', 'block-cycle', `${b['ID']}: Die Obergruppen bilden einen Zyklus`)); break; }
    for (const o of (b['Objekte'] ?? '').split(';').map((x) => x.trim()).filter(Boolean)) {
      if (!objectIds.has(o)) out.push(find('Themenblöcke', 'block-object', `${b['ID']}: Objekt ${o} gibt es nicht`));
      else if (assigned.has(o)) out.push(find('Themenblöcke', 'block-object-twice', `Objekt ${o} steht in ${assigned.get(o)} und ${b['ID']}`));
      else assigned.set(o, b['ID']!);
    }
  }

  // --- planning: project start, duration and date field, standard duration, working days, holidays
  const planning = Object.fromEntries(T('Planung').rows.map((p) => [p['Einstellung'], p['Wert'] ?? '']));
  if (sheets['Planung']) {
    const day = (s: string | undefined) => dateOf(s ?? '');
    if (Number.isNaN(day(planning['Projektstart']))) out.push(find('Planung', 'plan-start', `Projektstart „${planning['Projektstart'] ?? ''}“ ist kein Datum (JJJJ-MM-TT)`));
    for (const key of ['Dauerfeld', 'Terminfeld']) if (planning[key] && !fields.some((f) => f['Name'] === planning[key])) out.push(find('Planung', 'plan-field', `${key} „${planning[key]}“ gibt es nicht`));
    if (!/^\d{1,4}$/.test(planning['Standarddauer'] ?? '') || Number(planning['Standarddauer']) > 3650) out.push(find('Planung', 'plan-default', `Standarddauer „${planning['Standarddauer'] ?? ''}“ ist keine Zahl von 0 bis 3650`));
    const wd = (planning['Arbeitstage'] ?? '').split(';').map((x) => x.trim()).filter(Boolean);
    if (!wd.length || wd.some((d) => !WEEKDAYS.includes(d)) || new Set(wd).size !== wd.length) out.push(find('Planung', 'plan-workdays', `Arbeitstage „${planning['Arbeitstage'] ?? ''}“: erlaubt sind ${WEEKDAYS.join(';')} ohne Wiederholung`));
  }
  const holidays = T('Feiertage').rows.map((x) => x['Datum']!);
  for (const d of holidays) if (Number.isNaN(dateOf(d))) out.push(find('Feiertage', 'holiday-date', `„${d}“ ist kein Datum (JJJJ-MM-TT)`));
  unique('Feiertage', 'Feiertag', holidays);
  if (holidays.length && !sheets['Planung']) out.push(find('Feiertage', 'holiday-no-plan', 'Feiertage ohne Blatt Planung haben keine Wirkung', 'warn'));

  // --- sprints, board and sprint assignment
  const sprints = T('Sprints').rows;
  unique('Sprints', 'Sprint-ID', sprints.map((s) => s['Sprint-ID']!));
  for (const s of sprints) {
    const a = dateOf(s['Start']!), b = dateOf(s['Ende']!);
    if (Number.isNaN(a) || Number.isNaN(b)) out.push(find('Sprints', 'sprint-date', `${s['Sprint-ID']}: Start und Ende müssen Daten (JJJJ-MM-TT) sein`));
    else if (b < a) out.push(find('Sprints', 'sprint-order', `${s['Sprint-ID']}: Ende liegt vor dem Start`));
  }
  const dated = sprints.filter((s) => !Number.isNaN(dateOf(s['Start']!)) && !Number.isNaN(dateOf(s['Ende']!))).sort((x, y) => dateOf(x['Start']!) - dateOf(y['Start']!));
  for (let i = 1; i < dated.length; i++) if (dateOf(dated[i]!['Start']!) <= dateOf(dated[i - 1]!['Ende']!)) out.push(find('Sprints', 'sprint-overlap', `${dated[i - 1]!['Sprint-ID']} und ${dated[i]!['Sprint-ID']} überlappen sich`));
  const lanes = T('Kanban').rows;
  unique('Kanban', 'Kanban-Spalte', lanes.map((l) => l['Spalte']!));
  for (const l of lanes) if (l['WIP-Limit'] && !/^[1-9]\d{0,2}$/.test(l['WIP-Limit'])) out.push(find('Kanban', 'wip-limit', `${l['Spalte']}: WIP-Limit „${l['WIP-Limit']}“ ist keine Zahl von 1 bis 999`));
  for (const k of T('Kanban-Einstellung').rows) {
    if (!fields.some((f) => f['Name'] === k['Statusfeld'])) out.push(find('Kanban-Einstellung', 'board-field', `Statusfeld „${k['Statusfeld']}“ gibt es nicht`));
    for (const n of (k['Fertig-Spalten'] ?? '').split(';').map((x) => x.trim()).filter(Boolean)) if (!lanes.some((l) => l['Spalte'] === n)) out.push(find('Kanban-Einstellung', 'board-done', `Fertig-Spalte „${n}“ gibt es im Board nicht`));
  }
  const inSprint = new Set<string>();
  for (const z of T('Sprint-Zuordnung').rows) {
    if (!objectIds.has(z['Objekt-ID'])) out.push(find('Sprint-Zuordnung', 'sprint-object', `Objekt ${z['Objekt-ID']} gibt es nicht`));
    if (!sprints.some((s) => s['Sprint-ID'] === z['Sprint-ID'])) out.push(find('Sprint-Zuordnung', 'sprint-ref', `${z['Objekt-ID']}: Sprint ${z['Sprint-ID']} gibt es nicht`));
    if (inSprint.has(z['Objekt-ID']!)) out.push(find('Sprint-Zuordnung', 'sprint-twice', `Objekt ${z['Objekt-ID']} steht in mehreren Sprints`));
    inSprint.add(z['Objekt-ID']!);
  }

  // --- audiences and risks. Scope is "Projekt" or "Themenblock=<id>", optionally with "; Felder=A|B"; other text is allowed but not understood by the app.
  const LEVEL = ['Niedrig', 'Mittel', 'Hoch'];
  unique('Adressaten', 'Profil', T('Adressaten').rows.map((a) => a['Profil']!));
  const aids = T('Adressaten').rows.map((a) => a['ID'] ?? '').filter(Boolean);
  unique('Adressaten', 'ID', aids);
  for (const id of aids) if (!/^A\d+$/.test(id)) out.push(find('Adressaten', 'audience-id', `Profil-ID „${id}“ ist ungültig (erwartet A1, A2 …)`));
  for (const a of T('Adressaten').rows) {
    const parts = (a['Scope'] ?? '').split(';').map((x) => x.trim()).filter(Boolean);
    if (!parts.length || !parts.every((p) => p === 'Projekt' || /^Themenblock=|^Felder=/.test(p))) { out.push(find('Adressaten', 'audience-scope', `${a['Profil']}: Scope „${a['Scope']}“ wird von der App nicht verstanden; das Profil wird nicht importiert`, 'warn')); continue; }
    for (const p of parts) {
      if (p.startsWith('Themenblock=') && !blockIds.has(p.slice(12))) out.push(find('Adressaten', 'audience-block', `${a['Profil']}: Themenblock ${p.slice(12)} gibt es nicht`));
      if (p.startsWith('Felder=')) for (const n of p.slice(7).split('|').filter(Boolean)) if (!fields.some((f) => f['Name'] === n)) out.push(find('Adressaten', 'audience-field', `${a['Profil']}: Feld „${n}“ gibt es nicht`));
    }
  }
  unique('Risiken', 'Risiko-ID', T('Risiken').rows.map((k) => k['ID']!));
  for (const k of T('Risiken').rows) for (const col of ['Wahrscheinlichkeit', 'Auswirkung']) if (!LEVEL.includes(k[col]!)) out.push(find('Risiken', 'risk-level', `${k['ID']}: ${col} „${k[col]}“ ist nicht Niedrig, Mittel oder Hoch`));

  // --- rules: typed, references are field ids
  const fieldIds = new Set(fields.map((f) => f['Feld-ID']));
  for (const r of rules) {
    if (!RULE_TYPES.includes(r['Typ']!)) { out.push(find('Regeln', 'rule-type', `${r['ID']}: Typ „${r['Typ']}“ unbekannt`)); continue; }
    for (const side of ['Quelle', 'Ziel'] as const) if (!fieldIds.has(r[side]) && !['Vorgänger', 'Projekt'].includes(r[side]!)) out.push(find('Regeln', 'rule-ref', `${r['ID']}: ${side} „${r[side]}“ ist keine Feld-ID`));
  }

  // --- milestones, delegations, layout
  for (const m of T('Meilensteine').rows) if (!objectIds.has(m['Objekt-ID'])) out.push(find('Meilensteine', 'milestone-ref', `Objekt ${m['Objekt-ID']} gibt es nicht`));
  const names = new Set(fields.map((f) => f['Name']));
  const origin = T('Delegation Ursprung').rows;
  for (const d of T('Delegationen').rows) {
    const groups = (['Bearbeitbar', 'Nur lesen', 'Weglassen'] as const).map((g) => (d[g] ?? '').split(';').map((x) => x.trim()).filter(Boolean));
    const all = groups.flat();
    for (const n of all) if (!names.has(n)) out.push(find('Delegationen', 'delegation-field', `${d['ID']}: Feld „${n}“ gibt es nicht`));
    for (const n of new Set(all.filter((x, i) => all.indexOf(x) !== i))) out.push(find('Delegationen', 'delegation-overlap', `${d['ID']}: Feld „${n}“ steht in mehr als einer Gruppe`));
    for (const n of names) if (!all.includes(n!)) out.push(find('Delegationen', 'delegation-unassigned', `${d['ID']}: Feld „${n}“ ist keiner Gruppe zugeordnet (Datenminimierung: ausdrücklich weglassen)`, 'warn'));
    if (!/^\d+$/.test(d['Ausgangsrevision']!)) out.push(find('Delegationen', 'delegation-revision', `${d['ID']}: Ausgangsrevision fehlt`));
    for (const o of origin.filter((x) => x['Delegations-ID'] === d['ID'])) if (!objectIds.has(o['ID'])) out.push(find('Delegation Ursprung', 'delegation-ref', `${d['ID']}: Objekt ${o['ID']} gibt es nicht`));
    if (d['Status'] === 'Ausgegeben' && !origin.some((x) => x['Delegations-ID'] === d['ID'])) out.push(find('Delegation Ursprung', 'delegation-baseline', `${d['ID']}: Ausgegeben, aber ohne Ausgangsstand für den Dreiwege-Abgleich`));
  }
  for (const l of T('Eingabelayout').rows) {
    if (!fieldIds.has(l['Feld-ID'])) out.push(find('Eingabelayout', 'layout-ref', `Feld ${l['Feld-ID']} gibt es nicht`));
    if (!['half', 'wide'].includes(l['Breite']!)) out.push(find('Eingabelayout', 'layout-width', `${l['Feld-ID']}: Breite „${l['Breite']}“ (erlaubt: half, wide)`));
  }
  for (const f of fields) if (!T('Eingabelayout').rows.some((l) => l['Feld-ID'] === f['Feld-ID'])) out.push(find('Eingabelayout', 'layout-missing', `${f['Feld-ID']} „${f['Name']}“ steht nicht im Eingabelayout`, 'warn'));
  for (const p of managementProblems((n) => T(n).rows, objectIds as Set<string>, new Set(T('Sprints').rows.map((x) => x['Sprint-ID']!)))) out.push(find(p.sheet, p.code, p.message));
  return out;
}

/**
 * Columns are recognised by their name, not their position (the work packages keep their own order: they define the project's columns).
 * Field definitions follow the order of the work package columns, so sorting that sheet changes nothing. Unknown or double columns are left
 * as they are and reported by the check.
 */
export function normalizeSheets(sheets: Record<string, string[][]>): Record<string, string[][]> {
  const out = { ...sheets };
  for (const [name, spec] of Object.entries(SHEETS)) {
    const rows = out[name];
    if (!rows?.length || !spec.columns.length || name === 'Arbeitspakete') continue;
    const all = [...spec.columns, ...(TAIL[name] ?? [])], heads = rows[0]!.map((h) => String(h).trim());
    if (new Set(heads).size !== heads.length || heads.some((h) => !all.includes(h)) || spec.columns.some((h) => !heads.includes(h))) continue;
    const wanted = heads.some((h) => !spec.columns.includes(h)) ? all : spec.columns;
    const at = wanted.map((h) => heads.indexOf(h));
    out[name] = [wanted, ...rows.slice(1).map((r) => at.map((i) => (i < 0 ? '' : r[i] ?? '')))];
  }
  const fields = out['Felddefinitionen'], order = out['Arbeitspakete']?.[0]?.map((h) => String(h).trim());
  if (fields && order) {
    const place = (r: string[]) => { const i = order.indexOf(String(r[1] ?? '').trim()); return i < 0 ? order.length : i; };
    out['Felddefinitionen'] = [fields[0]!, ...fields.slice(1).sort((a, b) => place(a) - place(b))];
  }
  return out;
}

export function checkMaster(...args: Parameters<typeof checkPlain>): ReturnType<typeof checkPlain> {
  let joined: Record<string, string[][]>;
  try { joined = joinLong(args[0] as Record<string, string[][]>); } catch (e) { return [{ severity: 'error', code: 'text', sheet: TEXT_SHEET, message: (e as Error).message }]; }
  const all = checkPlain(normalizeSheets(joined), ...(args.slice(1) as []));
  const out = all.slice(0, MAX_FINDINGS).map((f) => { const [kind, fix] = describe(f.code); return { ...f, kind, fix, blocks: f.severity === 'error' }; });
  const hidden = all.slice(MAX_FINDINGS);
  if (hidden.length) out.push({ severity: hidden.some((f) => f.severity === 'error') ? 'error' : 'warn', code: 'more', sheet: '', message: `${hidden.length} weitere Meldungen sind nicht aufgeführt.`, kind: 'Warnung', fix: 'Zuerst die genannten Fehler beheben.', blocks: hidden.some((f) => f.severity === 'error') });
  return out;
}
