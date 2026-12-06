// V2 master workbook contract (phase A of epic #5): sheet and column spec plus a checker for the whole workbook.
// Pure domain code: input is the content of the sheets (first row = headers), output is a list of findings. No Excel, no I/O.
// The checker is the executable form of docs/v2/02-excel-vertrag.md and docs/adr/0019-excel-format-contract.md.

export type Sheets = Record<string, string[][]>;
export interface Finding { severity: 'error' | 'warn'; code: string; sheet: string; message: string }

export const FORMAT_VERSION = 2;
/** Required sheets with their exact column headers, in order. Optional sheets are checked when present. */
export const SHEETS: Record<string, { required: boolean; columns: string[] }> = {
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
  'Sprints': { required: false, columns: ['Sprint-ID', 'Ziel', 'Start', 'Ende'] },
  'Kanban': { required: false, columns: ['Spalte', 'WIP-Limit'] },
  'Adressaten': { required: false, columns: ['Profil', 'Ansichten', 'Scope'] },
  'Risiken': { required: false, columns: ['ID', 'Risiko', 'Wahrscheinlichkeit', 'Auswirkung', 'Maßnahme', 'Verantwortlicher'] },
};
export const FIELD_TYPES = ['Auto-ID', 'Text', 'Langtext', 'Zahl', 'Währung', 'Prozent', 'Datum', 'Ja/Nein', 'Einzelauswahl', 'Mehrfachauswahl', 'Status', 'Referenz', 'Formel'];
export const LIST_TYPES = ['Einzelauswahl', 'Status', 'Referenz'];
export const RULE_TYPES = ['Pflicht', 'Voraussetzung', 'Eindeutigkeit', 'Abhängige Auswahl'];
export const LINK_TYPES = ['EA', 'AA', 'EE', 'AE'];
export const REGEX_MAX = 200;

const find = (sheet: string, code: string, message: string, severity: Finding['severity'] = 'error'): Finding => ({ severity, code, sheet, message });
const table = (rows: string[][] | undefined) => {
  const [first = [], ...body] = rows ?? [];
  const head = first.map((h) => String(h).trim());
  return { head, rows: body.map((r) => Object.fromEntries(head.map((h, i) => [h, String(r[i] ?? '').trim()]))) as Record<string, string>[] };
};
const dateOf = (s: string) => (/^\d{4}-\d{2}-\d{2}$/.test(s) ? Date.parse(s + 'T00:00:00Z') : NaN);
const DAY = 86400000;

/** Formula language: numbers, [Field name], + - * / and parentheses. Nothing else is accepted, nothing is executed as code. */
export function evalFormula(expr: string, value: (field: string) => number | null): number | string {
  const tokens = expr.match(/\[[^\]]+\]|\d+(?:\.\d+)?|[()+\-*/]|\s+|./g) ?? [];
  const t = tokens.filter((x) => !/^\s+$/.test(x));
  let i = 0;
  const fail = (m: string): never => { throw new Error(m); };
  const primary = (): number => {
    const x = t[i++];
    if (x === undefined) return fail('Ausdruck endet zu früh');
    if (x === '(') { const v = sum(); if (t[i++] !== ')') fail('Klammer fehlt'); return v; }
    if (x === '-') return -primary();
    if (/^\d/.test(x)) return Number(x);
    if (x.startsWith('[') && x.endsWith(']')) { const v = value(x.slice(1, -1)); if (v === null) fail('Feld fehlt oder ist keine Zahl: ' + x.slice(1, -1)); return v as number; }
    return fail('Nicht erlaubtes Zeichen: ' + x);
  };
  const product = (): number => { let v = primary(); while (t[i] === '*' || t[i] === '/') { const op = t[i++]; const r = primary(); if (op === '/' && r === 0) fail('Division durch null'); v = op === '*' ? v * r : v / r; } return v; };
  const sum = (): number => { let v = product(); while (t[i] === '+' || t[i] === '-') { const op = t[i++]; const r = product(); v = op === '+' ? v + r : v - r; } return v; };
  try { const v = sum(); if (i < t.length) return 'Unerwartet: ' + t[i]; return v; } catch (e) { return (e as Error).message; }
}

/** Heuristic against catastrophic backtracking: nested quantifiers and alternation under a quantifier are rejected. */
export function regexProblem(pattern: string): string | null {
  if (pattern.length > REGEX_MAX) return `Muster länger als ${REGEX_MAX} Zeichen`;
  try { new RegExp(pattern); } catch { return 'Muster ist kein gültiger regulärer Ausdruck'; }
  if (/\([^)]*[+*}][^)]*\)[+*{]/.test(pattern)) return 'verschachtelte Quantoren (ReDoS-Gefahr)';
  if (/\([^)]*\|[^)]*\)[+*]/.test(pattern)) return 'Alternative unter Quantor (ReDoS-Gefahr)';
  if (/\\[1-9]/.test(pattern) || /\(\?[=!<]/.test(pattern)) return 'Rückverweis oder Lookaround liegt außerhalb der gemeinsamen Teilmenge';
  return null;
}

export function checkMaster(sheets: Sheets): Finding[] {
  const out: Finding[] = [];
  for (const [name, spec] of Object.entries(SHEETS)) {
    const rows = sheets[name];
    if (!rows) { if (spec.required) out.push(find(name, 'sheet-missing', `Blatt „${name}“ fehlt`)); continue; }
    if (spec.columns.length && JSON.stringify(rows[0]?.map((h) => String(h).trim())) !== JSON.stringify(spec.columns)) out.push(find(name, 'header', `Kopfzeile weicht ab; erwartet: ${spec.columns.join(' | ')}`));
  }
  if (out.some((f) => f.code === 'sheet-missing' || f.code === 'header')) return out;

  const T = (n: string) => table(sheets[n]);
  const fields = T('Felddefinitionen').rows, packages = T('Arbeitspakete'), lists = T('Wertelisten').rows, ranges = T('Nummernkreise').rows;
  const regexes = T('Regex-Regeln').rows, formulas = T('Formeln').rows, rules = T('Regeln').rows, links = T('Abhängigkeiten').rows;
  const unique = (sheet: string, what: string, values: string[]) => { for (const v of new Set(values.filter((x, i) => values.indexOf(x) !== i))) out.push(find(sheet, 'duplicate-id', `${what} „${v}“ kommt mehrfach vor`)); };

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

  // --- lists: cells hold the display value, resolved to the stable entry id; dependent lists
  const entries = (list: string) => lists.filter((l) => l['Liste'] === list);
  const resolve = (list: string, shown: string) => { const m = entries(list).filter((l) => l['Anzeigewert'] === shown); return m.length === 1 ? m[0]! : null; };
  for (const list of new Set(lists.map((l) => l['Liste']))) unique('Wertelisten', `Anzeigewert in „${list}“`, entries(list!).map((l) => l['Anzeigewert']!));
  for (const f of fields.filter((x) => LIST_TYPES.includes(x['Typ']!))) {
    if (!f['Liste'] || !entries(f['Liste']).length) { out.push(find('Felddefinitionen', 'list-missing', `${f['Feld-ID']}: Liste „${f['Liste']}“ fehlt`)); continue; }
    for (const o of objects) {
      const shown = o[f['Name']!] ?? '';
      if (!shown) { if (f['Pflicht'] === 'Ja') out.push(find('Arbeitspakete', 'required-empty', `${o[idCol]}: Pflichtfeld „${f['Name']}“ ist leer`)); continue; }
      const hit = resolve(f['Liste']!, shown);
      if (!hit) out.push(find('Arbeitspakete', 'list-value', `${o[idCol]}: „${shown}“ ist kein eindeutiger Eintrag der Liste „${f['Liste']}“`));
      else if (hit['Aktiv'] !== 'Ja') out.push(find('Arbeitspakete', 'list-inactive', `${o[idCol]}: Eintrag „${shown}“ ist inaktiv`, 'warn'));
    }
    if (f['Abhängiges Feld']) {
      const parent = fields.find((x) => x['Feld-ID'] === f['Abhängiges Feld']);
      if (!parent) { out.push(find('Felddefinitionen', 'dependent-field', `${f['Feld-ID']}: Abhängiges Feld ${f['Abhängiges Feld']} gibt es nicht`)); continue; }
      for (const o of objects) {
        const child = resolve(f['Liste']!, o[f['Name']!] ?? ''), top = resolve(parent['Liste'] ?? '', o[parent['Name']!] ?? '');
        if (child && top && child['Übergeordnete ID'] !== top['ID']) out.push(find('Arbeitspakete', 'dependent-value', `${o[idCol]}: „${o[f['Name']!]}“ gehört nicht zu „${o[parent['Name']!]}“`));
      }
    }
  }

  // --- regular expressions and number ranges
  for (const r of regexes) { const p = regexProblem(r['Muster'] ?? ''); if (p) out.push(find('Regex-Regeln', 'regex', `${r['ID']}: ${p}`)); }
  const regexOf = (id: string) => regexes.find((r) => r['ID'] === id);
  for (const f of fields) if (f['Regex-ID'] && !regexOf(f['Regex-ID']!)) out.push(find('Felddefinitionen', 'regex-ref', `${f['Feld-ID']}: Regex ${f['Regex-ID']} gibt es nicht`));
  for (const f of fields.filter((x) => x['Regex-ID'] && regexOf(x['Regex-ID']!) && !regexProblem(regexOf(x['Regex-ID']!)!['Muster']!))) {
    const re = new RegExp(regexOf(f['Regex-ID']!)!['Muster']!);
    for (const o of objects) if (o[f['Name']!] && !re.test(o[f['Name']!]!)) out.push(find('Arbeitspakete', 'regex-value', `${o[idCol]}: „${o[f['Name']!]}“ verletzt ${f['Regex-ID']}`));
  }
  const reserved: { id: string; from: number; to: number }[] = [];
  for (const nk of ranges) {
    if (!/^[^{}]*(\{(YYYY|SEQ:\d+)\}[^{}]*)+$/.test(nk['Schema']!) || !/\{SEQ:\d+\}/.test(nk['Schema']!)) out.push(find('Nummernkreise', 'schema', `${nk['ID']}: Schema „${nk['Schema']}“ ungültig`));
    if (nk['Regex-ID'] && !regexOf(nk['Regex-ID']!)) out.push(find('Nummernkreise', 'regex-ref', `${nk['ID']}: Regex ${nk['Regex-ID']} gibt es nicht`));
    const used = fields.filter((f) => f['Nummernkreis'] === nk['ID']);
    if (!used.length) out.push(find('Nummernkreise', 'range-unused', `${nk['ID']} wird von keinem Feld benutzt`, 'warn'));
    const last = Number(nk['Letzter Wert']);
    const seqs = used.flatMap((f) => objects.map((o) => Number(/(\d+)$/.exec(o[f['Name']!] ?? '')?.[1] ?? NaN))).filter((n) => !Number.isNaN(n));
    if (seqs.length && Math.max(...seqs) > last) out.push(find('Nummernkreise', 'counter-behind', `${nk['ID']}: Zähler ${last} liegt unter der höchsten vergebenen Nummer ${Math.max(...seqs)}`));
    if (nk['Reserviert von'] || nk['Reserviert bis']) {
      const from = Number(nk['Reserviert von']), to = Number(nk['Reserviert bis']);
      if (!(from > last) || !(to >= from)) out.push(find('Nummernkreise', 'reservation', `${nk['ID']}: Reservierung ${from}–${to} muss hinter dem Zähler ${last} liegen`));
      else reserved.push({ id: nk['ID']!, from, to });
      if (!nk['Delegation']) out.push(find('Nummernkreise', 'reservation', `${nk['ID']}: Reservierung ohne Delegation`));
    }
  }
  reserved.sort((a, b) => a.from - b.from);
  for (let i = 1; i < reserved.length; i++) if (reserved[i]!.id === reserved[i - 1]!.id && reserved[i]!.from <= reserved[i - 1]!.to) out.push(find('Nummernkreise', 'reservation-overlap', `Reservierungen von ${reserved[i]!.id} überlappen`));

  // --- formulas: safe expression language, stored values are recomputed
  for (const fx of formulas) {
    const target = fx['Zielart'] === 'Feld' ? fields.find((f) => f['Feld-ID'] === fx['Ziel']) : null;
    if (fx['Zielart'] === 'Feld' && (!target || target['Typ'] !== 'Formel')) { out.push(find('Formeln', 'formula-target', `${fx['ID']}: Ziel ${fx['Ziel']} ist kein Formelfeld`)); continue; }
    if (fx['Zielart'] !== 'Feld' && fx['Zielart'] !== 'Projekt') { out.push(find('Formeln', 'formula-target', `${fx['ID']}: Zielart „${fx['Zielart']}“ unbekannt`)); continue; }
    if (fx['Zielart'] === 'Projekt') continue; // aggregations over all objects are specified in phase B
    for (const o of objects) {
      const v = evalFormula(fx['Ausdruck']!, (name) => { const x = o[name]; return x !== undefined && x !== '' && !Number.isNaN(Number(x)) ? Number(x) : null; });
      if (typeof v === 'string') { out.push(find('Formeln', 'formula-eval', `${fx['ID']}: ${v}`)); break; }
      if (Math.abs(Number(o[target!['Name']!]) - v) > 1e-9) out.push(find('Arbeitspakete', 'formula-value', `${o[idCol]}: „${target!['Name']}“ ist ${o[target!['Name']!]}, berechnet ${v}`));
    }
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
  const cyclic = (n: string): boolean => { if (state.get(n) === 1) return true; if (state.get(n) === 2) return false; state.set(n, 1); for (const m of next.get(n) ?? []) if (cyclic(m)) return true; state.set(n, 2); return false; };
  if ([...next.keys()].some(cyclic)) out.push(find('Abhängigkeiten', 'cycle', 'Die Abhängigkeiten enthalten einen Zyklus'));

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
  return out;
}
