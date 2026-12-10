// Delegation workbook: a cover sheet that explains the fields, and an entry sheet in which only the
// cells to be filled in are unlocked. Sheet protection without a password: it prevents slips, it is no access control.
import { randomUUID } from 'node:crypto';
import { ROW_KEY } from '../domain/delegation.js';
import { colName } from '../domain/columns.js';
import { MARKER, META_SHEET } from '../domain/delegation.js';
import { fieldGuide } from '../domain/guide.js';
import type { Gate, ProjectData } from '../domain/model.js';
import { gateDescription, gatePass, satisfied } from '../domain/rules.js';
import { columnKind, fieldDef } from '../domain/v2/kinds.js';
import { dateKey, kindOf, numberValue, stepStatus } from '../domain/values.js';
import { escape, zip } from './xlsx.js';

/** Per column: not handed over, shown locked, or open for input. */
export type Mode = 'omit' | 'read' | 'write';

const NS = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const REL = 'http://schemas.openxmlformats.org/package/2006/relationships';
const OFFICE = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const TYPE = 'application/vnd.openxmlformats-officedocument.spreadsheetml';

// cell styles
const PLAIN = 0, HEAD = 1, INPUT = 2, WRAP = 3, TITLE = 4, LOCKED = 5;
/** Typed cells: [open, locked] style per kind. */
const TYPED = { date: [6, 7], number: [8, 9], currency: [10, 11], percent: [12, 13] } as const;
type Typed = keyof typeof TYPED;
const FORMATS: Record<Typed, number> = { date: 164, number: 0, currency: 165, percent: 166 };
const typedXfs = Object.keys(TYPED).map((k) => `<xf numFmtId="${FORMATS[k as Typed]}" fillId="3" borderId="1" applyNumberFormat="1" applyFill="1" applyBorder="1" applyProtection="1"><protection locked="0"/></xf>`
  + `<xf numFmtId="${FORMATS[k as Typed]}" fillId="4" borderId="1" applyNumberFormat="1" applyFill="1" applyBorder="1"/>`).join('');

function typedKind(data: ProjectData, col: number): Typed | null {
  const kind = columnKind(data, col), type = fieldDef(data, col)?.type;
  return kind === 'date' ? 'date' : kind !== 'number' ? null : type === 'Währung' ? 'currency' : type === 'Prozent' ? 'percent' : 'number';
}
/** The number Excel stores, or null if the value cannot be one (it then stays text). */
function serial(kind: Typed, value: string): string | null {
  if (kind === 'date') {
    const key = dateKey(value);
    const n = key ? Date.parse(key + 'T00:00:00Z') / 86400000 + 25569 : 0;
    return n >= 61 ? String(n) : null;
  }
  const n = numberValue(value);
  return Number.isFinite(n) ? String(kind === 'percent' ? n / 100 : n) : null;
}
const STYLES = `<styleSheet xmlns="${NS}">
<numFmts count="3"><numFmt numFmtId="164" formatCode="dd\\.mm\\.yyyy"/><numFmt numFmtId="165" formatCode="#,##0.00\\ &quot;€&quot;"/><numFmt numFmtId="166" formatCode="0.0#######%"/></numFmts>
<fonts count="3"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="16"/><name val="Calibri"/></font></fonts>
<fills count="5"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>
<fill><patternFill patternType="solid"><fgColor rgb="FFD9E2EC"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FFFFF2B3"/></patternFill></fill>
<fill><patternFill patternType="solid"><fgColor rgb="FFEEEEEE"/></patternFill></fill></fills>
<borders count="2"><border/><border><left style="thin"/><right style="thin"/><top style="thin"/><bottom style="thin"/></border></borders>
<cellStyleXfs count="1"><xf/></cellStyleXfs>
<cellXfs count="14">
<xf/>
<xf fontId="1" fillId="2" borderId="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment wrapText="1" vertical="top"/></xf>
<xf numFmtId="49" fillId="3" borderId="1" applyNumberFormat="1" applyFill="1" applyBorder="1" applyProtection="1"><protection locked="0"/></xf>
<xf borderId="1" applyBorder="1" applyAlignment="1"><alignment wrapText="1" vertical="top"/></xf>
<xf fontId="2" applyFont="1"/>
<xf numFmtId="49" fillId="4" borderId="1" applyNumberFormat="1" applyFill="1" applyBorder="1"/>
${typedXfs}
</cellXfs><dxfs count="1"><dxf><fill><patternFill patternType="solid"><bgColor rgb="FFEEEEEE"/></patternFill></fill></dxf></dxfs></styleSheet>`;

interface Cell { v: string; s: number; n?: boolean }
interface Check { ref: string; formula: string; custom?: boolean; title?: string; error?: string }
const cell = (v: string, s = PLAIN): Cell => ({ v, s });

function sheet(rows: Cell[][], widths: number[], extra: { freeze?: boolean; validations?: Check[]; shade?: { ref: string; formula: string }[]; hidden?: number; columnStyles?: (number | undefined)[] } = {}): string {
  const data = rows.map((r, i) => `<row r="${i + 1}">` + r.map((c, j) =>
    c.n ? `<c r="${colName(j)}${i + 1}" s="${c.s}"><v>${c.v}</v></c>` : `<c r="${colName(j)}${i + 1}" s="${c.s}" t="inlineStr"><is><t xml:space="preserve">${escape(c.v)}</t></is></c>`).join('') + '</row>').join('');
  const views = extra.freeze ? '<sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>' : '';
  const cols = '<cols>' + widths.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"${extra.hidden === i ? ' hidden="1"' : ''}${extra.columnStyles?.[i] === undefined ? '' : ` style="${extra.columnStyles[i]}"`}/>`).join('') + '</cols>';
  const checks = extra.validations?.length ? `<dataValidations count="${extra.validations.length}">` + extra.validations.map((v) =>
    `<dataValidation type="${v.custom ? 'custom' : 'list'}" allowBlank="1" showErrorMessage="1" errorTitle="${escape(v.title ?? 'Ungültiger Wert')}" error="${escape(v.error ?? 'Bitte einen Wert aus der Liste wählen.')}" sqref="${v.ref}"><formula1>${escape(v.formula)}</formula1></dataValidation>`).join('') + '</dataValidations>' : '';
  const shade = (extra.shade ?? []).map((s, i) => `<conditionalFormatting sqref="${s.ref}"><cfRule type="expression" dxfId="0" priority="${i + 1}"><formula>${escape(s.formula)}</formula></cfRule></conditionalFormatting>`).join('');
  return `<worksheet xmlns="${NS}">${views}${cols}<sheetData>${data}</sheetData><sheetProtection sheet="1" objects="1" scenarios="1" formatColumns="0" formatRows="0"/>${shade}${checks}</worksheet>`;
}

/** Numbers reserved for this delegation: new objects may be entered under these ids. */
export interface Reserved { delegation: string; counter: string; ids: string[] }

/** The columns a rule reads. Excel can check it only when all of them are in the file. */
const refsOf = (g: Gate) => [g.source, ...(g.op === 'dateOrder' ? [g.compare!] : []), ...(g.whenDate == null ? [] : [g.whenDate])];
const excelCan = (g: Gate, inFile: (col: number) => boolean) => refsOf(g).every(inFile);
/** A cell as Excel date: a number as it is, otherwise the texts JJJJ-MM-TT or TT.MM.JJJJ; "" when it is neither. */
const dateTerm = (r: string) => {
  const t = `TRIM(${r})`;
  // DATE() rolls 31.02. over into March: the day and month of the result must be the ones written
  const checked = (y: string, m: string, d: string) => `IF(AND(MONTH(DATE(${y},${m},${d}))=--${m},DAY(DATE(${y},${m},${d}))=--${d}),DATE(${y},${m},${d}),"")`;
  const month = `MID(${t},FIND(".",${t})+1,FIND(".",${t},FIND(".",${t})+1)-FIND(".",${t})-1)`;
  return `IF(ISNUMBER(${r}),${r},IFERROR(IF(MID(${t},5,1)="-",${checked(`LEFT(${t},4)`, `MID(${t},6,2)`, `RIGHT(${t},2)`)},${checked(`RIGHT(${t},4)`, month, `LEFT(${t},FIND(".",${t})-1)`)}),""))`;
};

/** The cover sheet says for every requirement of a field to be filled in whether only the app checks it. */
function requirementTexts(data: ProjectData, texts: string[], mode: Mode, col: number, inFile: (col: number) => boolean): string[] {
  const t = data.steps.find((s) => s.col === col);
  if (!t || mode !== 'write') return texts;
  return texts.map((text, i) => (i >= t.deps.length && !excelCan(t.gates![i - t.deps.length]!, inFile) ? text + ' (prüft erst die App beim Einlesen)' : text));
}

/** The workbook and what it contains: the service stores the content as the trusted baseline of this delegation. */
export interface Handout { file: Buffer; objects: string[]; columns: string[]; values: string[][]; /** keys of the rows for new objects */ fresh: string[] }

export function delegationWorkbook(data: ProjectData, project: { uuid: string; name: string }, rowIndices: number[], modes: Mode[], today: string, issuedId: string, reserved?: Reserved, meta?: { recipient?: string; description?: string; due?: string }, blank = 0, openEnd = false): Handout {
  const projectName = project.name;
  if (!Number.isInteger(blank) || blank < 0 || blank > 500) throw Error('Neue Objekte: 0 bis 500 leere Zeilen.');
  if ((!rowIndices.length && !blank && !reserved && !openEnd) || rowIndices.some((i) => !Number.isInteger(i) || !data.rows[i])) throw Error('Bitte mindestens ein Objekt auswählen.');
  if (modes.length !== data.headers.length || modes.some((m) => !['omit', 'read', 'write'].includes(m))) throw Error('Ungültige Feldauswahl.');
  // The object ID is always included and never editable.
  const columns = data.headers.map((_, col) => ({ col, mode: col === data.id ? 'read' as Mode : modes[col]! }))
    .filter((c) => c.mode !== 'omit').sort((a, b) => Number(b.col === data.id) - Number(a.col === data.id));
  if (!columns.some((c) => c.mode === 'write')) throw Error('Bitte mindestens ein Feld zum Ausfüllen wählen.');
  const guides = columns.map((c) => ({ ...c, guide: fieldGuide(data, c.col) }));
  const columnOf = new Map(guides.map((g) => [g.guide.name, g.col]));

  const cover: Cell[][] = [
    [cell('Erfassungsauftrag: ' + projectName, TITLE)],
    [cell(`Stand ${today} · ${rowIndices.length} Objekt(e)` + (blank ? ` · ${blank} leere Zeile(n) für neue Objekte` : ''))],
    ...(meta?.recipient ? [[cell('Empfänger: ' + meta.recipient)]] : []),
    ...(meta?.description ? [[cell('Auftrag: ' + meta.description, WRAP)]] : []),
    ...(meta?.due ? [[cell('Rückgabe bis: ' + meta.due)]] : []),
    [cell('Delegations-ID: ' + issuedId)],
    [],
    ...(data.help?.intro ? [[cell('Über dieses Projekt', HEAD)], [cell(data.help.intro, WRAP)], []] : []),
    [cell('So füllen Sie die Datei aus', HEAD)],
    [cell('1. Wechseln Sie auf das Blatt „Erfassung“.')],
    [cell('2. Füllen Sie nur die gelben Felder. Graue Felder sind gesperrt. Schritte mit Vorgänger sind grau, bis der Vorgänger erledigt ist; dann stehen alle Werte zur Auswahl. Kann der Vorgänger in dieser Datei nicht ausgefüllt werden, ist die Zelle gesperrt.')],
    [cell(blank ? '3. Lassen Sie vorhandene Objekt-IDs, Spalten und Zeilen unverändert.' : '3. Lassen Sie Objekt-ID, Spalten und Zeilen unverändert.')],
    ...(blank ? [[cell(`Neue Objekte: Die letzten ${blank} Zeilen sind leer. Tragen Sie dort eine noch nicht vergebene Objekt-ID und die gelben Felder ein; leere Zeilen verfallen.`)]] : []),
    ...(reserved ? [[cell(`Neue Objekte: Die letzten ${reserved.ids.length} Zeilen haben eine reservierte Nummer (${reserved.ids[0]} bis ${reserved.ids[reserved.ids.length - 1]}). Füllen Sie nur so viele Zeilen aus, wie Sie brauchen; leere Zeilen verfallen.`)]] : []),
    ...(openEnd ? [[cell('Neue Objekte: Sie können unterhalb der letzten Zeile beliebig viele weitere Zeilen ausfüllen oder einfügen. Jede braucht eine eigene, noch nicht vergebene Objekt-ID.')]] : []),
    [cell('4. Speichern Sie die Datei als .xlsx und senden Sie sie zurück. Sie kann personenbezogene Daten enthalten.')],
    [],
    ['Feld', 'Ausfüllen?', 'Art', 'Eingabe', 'Erklärung', 'Bedeutung der Werte', 'Voraussetzungen'].map((v) => cell(v, HEAD)),
    ...guides.map(({ mode, guide }) => [
      cell(guide.name, WRAP), cell(mode === 'write' ? 'Ja (gelb)' : 'Nein (gesperrt)', WRAP),
      cell(guide.type + (guide.required === null ? '' : guide.required ? ', Pflicht' : ', optional'), WRAP),
      cell(mode === 'write' ? guide.input : '–', WRAP), cell(guide.own, WRAP), cell(guide.meanings, WRAP), cell(requirementTexts(data, guide.requirements, mode, columnOf.get(guide.name)!, (c) => columns.some((x) => x.col === c)).join('\n'), WRAP),
    ]),
    [],
    [cell('Beispiel (erfundene Werte)', HEAD)],
    guides.map((g) => cell(g.guide.name, HEAD)),
    guides.map((g) => cell(g.guide.example, g.mode === 'write' ? WRAP : LOCKED)),
  ];

  // Rules: a step stays open for input if its requirements can be met in this file; dropdown and grey shading follow them.
  const position = new Map(guides.map((g, i) => [g.col, i]));
  const writableCols = new Set(guides.filter((g) => g.mode === 'write').map((g) => g.col));
  const requirements = (col: number): Gate[] => {
    const t = data.steps.find((t) => t.col === col);
    return t ? [...t.deps.map((d): Gate => ({ source: d, op: 'done' })), ...(t.gates ?? []).filter((g) => excelCan(g, (c) => position.has(c)) && !(g.whenDate != null && data.rel?.plan?.deadlineWorkdays))] /* Excel would count calendar days */ : [];
  };
  const live = (g: Gate) => g.whenDate != null || refsOf(g).some((c) => writableCols.has(c));
  const holds = (row: string[], g: Gate) => (g.op === 'done' ? satisfied(data, row, g.source) : gatePass(data, row, g));
  const open = (row: string[], col: number): boolean => {
    if (!writableCols.has(col)) return false;
    const t = data.steps.find((t) => t.col === col);
    return !t || stepStatus(t, row[col]) !== 'Offen' || !requirements(col).some((g) => !live(g) && !holds(row, g));
  };
  const line = (row: string[]) => guides.map((g) => {
    const value = row[g.col] ?? '', open_ = open(row, g.col), kind = g.col === data.id ? null : typedKind(data, g.col);
    const number = kind && value.trim() ? serial(kind, value) : null;
    if (!kind || (value.trim() && number === null)) return cell(value, open_ ? INPUT : LOCKED);
    return { v: number ?? '', s: TYPED[kind][open_ ? 0 : 1], n: true };
  });
  // Rows for new objects carry a hidden key, so that a repeated return finds the object it created.
  const empty = (id: string) => line(data.headers.map((_, col) => (col === data.id ? id : '')));
  const fresh: string[] = [];
  const newRows = [
    ...(reserved?.ids ?? []).map((id) => empty(id)),
    ...Array.from({ length: blank }, () => empty('').map((c, i) => (guides[i]!.col === data.id ? cell('', INPUT) : c))),
  ].map((cells) => { const key = randomUUID(); fresh.push(key); return [...cells, cell(key, LOCKED)]; });
  const entry: Cell[][] = [
    [...guides.map((g) => cell(g.guide.name, HEAD)), ...(newRows.length ? [cell(ROW_KEY, HEAD)] : [])],
    ...rowIndices.map((r) => line(data.rows[r]!)),
    ...newRows,
  ];
  const cellOf = (col: number) => `$${colName(position.get(col)!)}2`;
  const term = (g: Gate): string => {
    if (g.whenDate == null) return check(g);
    const when = dateTerm(cellOf(g.whenDate));
    // the rule applies from `days` calendar days before the date; before that, and without a date, nothing is required
    return `IF(IFERROR((${when})-TODAY()<=${g.days ?? 0},FALSE),${check(g)},TRUE)`;
  };
  const check = (g: Gate): string => {
    const t = data.steps.find((t) => t.col === g.source), ref = cellOf(g.source);
    if (g.op === 'dateOrder') { const a = dateTerm(ref), b = dateTerm(cellOf(g.compare!)); return `IFERROR(--(${a})<=--(${b}),FALSE)`; }
    if (g.op === 'equals') return `TRIM(${ref})="${String(g.expected ?? '').trim().replace(/"/g, '""')}"`;
    if (g.op === 'positive') return `IFERROR(--${ref}>0,FALSE)`;
    const status = !!t && kindOf(t) === 'status';
    if (g.op === 'filled') return status ? `OR(${ref}="In Bearbeitung",${ref}="Erledigt")` : `TRIM(${ref})<>""`;
    if (status) return t!.required ? `${ref}="Erledigt"` : `OR(${ref}="Erledigt",${ref}="Nicht erforderlich")`;
    return t && kindOf(t) === 'approval' ? `${ref}="Ja"` : `${ref}<>""`;
  };
  // Hidden sheet with the dropdown contents: Excel cannot switch between two lists written into the rule itself.
  const lists: string[][] = [];
  const range = (values: string[]): string => {
    let i = lists.findIndex((l) => l.join() === values.join());
    if (i < 0) i = lists.push(values) - 1;
    return `_Listen!$${colName(i)}$1:$${colName(i)}$${Math.max(values.length, 1)}`;
  };
  const validations: Check[] = [], shade: { ref: string; formula: string }[] = [];
  guides.forEach((g, i) => {
    if (g.mode !== 'write') return;
    // rules reach as far as rows may be filled in (a project holds at most 10,000 objects)
    const ref = `${colName(i)}2:${colName(i)}${openEnd ? 10_001 : entry.length}`;
    const need = requirements(g.col).filter(live);
    const met = need.length > 1 ? `AND(${need.map(term).join(',')})` : need.length ? term(need[0]!) : '';
    const hint = { title: 'Noch nicht möglich', error: ('Erst möglich, wenn: ' + need.map((r) => gateDescription(data, r)).join('; ')).slice(0, 220) };
    if (met) shade.push({ ref, formula: `NOT(${met})` });
    const t = data.steps.find((t) => t.col === g.col);
    // A required step can never be "not required".
    const choices = t && t.required ? g.guide.choices.filter((c) => c !== 'Nicht erforderlich') : g.guide.choices;
    if (choices.length) {
      const early = !t ? [] : kindOf(t) === 'status' ? (t.required ? ['Offen'] : ['Offen', 'Nicht erforderlich']) : kindOf(t) === 'approval' ? ['Nein'] : [];
      validations.push(met ? { ref, formula: `IF(${met},${range(choices)},${range(early)})`, ...hint } : { ref, formula: fieldDef(data, g.col)?.list ? range(choices) : `"${choices.join(',')}"` }); // entries of a project list may hold commas
    } else {
      const kind = typedKind(data, g.col), first = `${colName(i)}2`;
      const value = !kind ? '' : kind === 'date' ? `AND(ISNUMBER(${first}),${first}>=61,${first}<2958466)` : `ISNUMBER(${first})`;
      const wrong = kind === 'date' ? 'Bitte ein Datum eingeben, zum Beispiel 08.12.2026.' : 'Bitte eine Zahl eingeben.';
      if (met && value) validations.push({ ref, formula: `AND(${value},${met})`, custom: true, title: 'Ungültiger Wert', error: (wrong + ' ' + hint.error).slice(0, 220) });
      else if (met) validations.push({ ref, formula: met, custom: true, ...hint });
      else if (value) validations.push({ ref, formula: value, custom: true, error: wrong });
    }
  });

  // What was handed out, so that the return can be compared against it.
  const writable = guides.filter((g) => g.mode === 'write');
  const origin: Cell[][] = [
    [cell(MARKER), cell('1'), cell(issuedId)],
    [cell('Projekt'), cell(project.uuid), ...(reserved ? [cell(reserved.delegation), cell(reserved.counter)] : [])],
    [cell('Felder'), ...writable.map((g) => cell(g.guide.name))],
    ...rowIndices.map((r) => [cell(data.rows[r]![data.id]!), ...writable.map((g) => cell(data.rows[r]![g.col]!))]),
  ];

  const sheets = [
    { name: 'Deckblatt', xml: sheet(cover, [26, 22, 20, 30, 40, 30, 40]) },
    { name: 'Erfassung', xml: sheet(entry, [...guides.map(() => 22), ...(newRows.length ? [10] : [])], { freeze: true, validations, shade, ...(newRows.length ? { hidden: guides.length } : {}),
      // unlocked column styles apply to every cell below the written rows
      ...(openEnd ? { columnStyles: guides.map((g) => { const kind = g.col === data.id ? null : typedKind(data, g.col); return g.mode !== 'write' && g.col !== data.id ? undefined : kind ? TYPED[kind][0] : INPUT; }) } : {}) }) },
    { name: META_SHEET, xml: sheet(origin, [24]), hidden: true },
    ...(lists.length ? [{ name: '_Listen', xml: sheet(Array.from({ length: Math.max(...lists.map((l) => l.length)) }, (_, r) => lists.map((l) => cell(l[r] ?? ''))), lists.map(() => 22)), hidden: true }] : []),
  ];
  const files: Record<string, string> = {
    '[Content_Types].xml': `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="${TYPE}.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="${TYPE}.styles+xml"/>`
      + sheets.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="${TYPE}.worksheet+xml"/>`).join('') + '</Types>',
    '_rels/.rels': `<Relationships xmlns="${REL}"><Relationship Id="rId1" Type="${OFFICE}/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
    'xl/workbook.xml': `<workbook xmlns="${NS}" xmlns:r="${OFFICE}"><sheets>` + sheets.map((s, i) => `<sheet name="${s.name}" sheetId="${i + 1}"${'hidden' in s ? ' state="veryHidden"' : ''} r:id="rId${i + 1}"/>`).join('') + '</sheets></workbook>',
    'xl/_rels/workbook.xml.rels': `<Relationships xmlns="${REL}">` + sheets.map((_, i) => `<Relationship Id="rId${i + 1}" Type="${OFFICE}/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')
      + `<Relationship Id="rId${sheets.length + 1}" Type="${OFFICE}/styles" Target="styles.xml"/></Relationships>`,
    'xl/styles.xml': STYLES,
  };
  sheets.forEach((s, i) => (files[`xl/worksheets/sheet${i + 1}.xml`] = s.xml));
  // reserved rows without a key stay recognisable by their number; only free rows depend on the key
  return {
    fresh: blank ? fresh.slice(-blank) : [], file: zip(files), objects: rowIndices.map((r) => data.rows[r]![data.id]!), columns: writable.map((g) => g.guide.name),
    values: rowIndices.map((r) => writable.map((g) => data.rows[r]![g.col]!)),
  };
}
