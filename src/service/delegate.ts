// Delegation workbook: a cover sheet that explains the fields, and an entry sheet in which only the
// cells to be filled in are unlocked. Sheet protection without a password: it prevents slips, it is no access control.
import { colName } from '../domain/columns.js';
import { MARKER, META_SHEET } from '../domain/delegation.js';
import { fieldGuide } from '../domain/guide.js';
import type { ProjectData } from '../domain/model.js';
import { waiting } from '../domain/rules.js';
import { escape, zip } from './xlsx.js';

/** Per column: not handed over, shown locked, or open for input. */
export type Mode = 'omit' | 'read' | 'write';

const NS = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const REL = 'http://schemas.openxmlformats.org/package/2006/relationships';
const OFFICE = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const TYPE = 'application/vnd.openxmlformats-officedocument.spreadsheetml';

// cell styles
const PLAIN = 0, HEAD = 1, INPUT = 2, WRAP = 3, TITLE = 4, LOCKED = 5;
const STYLES = `<styleSheet xmlns="${NS}">
<fonts count="3"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="16"/><name val="Calibri"/></font></fonts>
<fills count="5"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>
<fill><patternFill patternType="solid"><fgColor rgb="FFD9E2EC"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FFFFF2B3"/></patternFill></fill>
<fill><patternFill patternType="solid"><fgColor rgb="FFEEEEEE"/></patternFill></fill></fills>
<borders count="2"><border/><border><left style="thin"/><right style="thin"/><top style="thin"/><bottom style="thin"/></border></borders>
<cellStyleXfs count="1"><xf/></cellStyleXfs>
<cellXfs count="6">
<xf/>
<xf fontId="1" fillId="2" borderId="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment wrapText="1" vertical="top"/></xf>
<xf numFmtId="49" fillId="3" borderId="1" applyNumberFormat="1" applyFill="1" applyBorder="1" applyProtection="1"><protection locked="0"/></xf>
<xf borderId="1" applyBorder="1" applyAlignment="1"><alignment wrapText="1" vertical="top"/></xf>
<xf fontId="2" applyFont="1"/>
<xf numFmtId="49" fillId="4" borderId="1" applyNumberFormat="1" applyFill="1" applyBorder="1"/>
</cellXfs></styleSheet>`;

interface Cell { v: string; s: number }
const cell = (v: string, s = PLAIN): Cell => ({ v, s });

function sheet(rows: Cell[][], widths: number[], extra: { freeze?: boolean; validations?: { ref: string; choices: string[] }[] } = {}): string {
  const data = rows.map((r, i) => `<row r="${i + 1}">` + r.map((c, j) =>
    `<c r="${colName(j)}${i + 1}" s="${c.s}" t="inlineStr"><is><t xml:space="preserve">${escape(c.v)}</t></is></c>`).join('') + '</row>').join('');
  const views = extra.freeze ? '<sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>' : '';
  const cols = '<cols>' + widths.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('') + '</cols>';
  const checks = extra.validations?.length ? `<dataValidations count="${extra.validations.length}">` + extra.validations.map((v) =>
    `<dataValidation type="list" allowBlank="1" showErrorMessage="1" errorTitle="Ungültiger Wert" error="Bitte einen Wert aus der Liste wählen." sqref="${v.ref}"><formula1>"${escape(v.choices.join(','))}"</formula1></dataValidation>`).join('') + '</dataValidations>' : '';
  return `<worksheet xmlns="${NS}">${views}${cols}<sheetData>${data}</sheetData><sheetProtection sheet="1" objects="1" scenarios="1" formatColumns="0" formatRows="0"/>${checks}</worksheet>`;
}

/** Numbers reserved for this delegation: new objects may be entered under these ids. */
export interface Reserved { delegation: string; counter: string; ids: string[] }

/** The workbook and what it contains: the service stores the content as the trusted baseline of this delegation. */
export interface Handout { file: Buffer; objects: string[]; columns: string[]; values: string[][] }

export function delegationWorkbook(data: ProjectData, project: { uuid: string; name: string }, rowIndices: number[], modes: Mode[], today: string, issuedId: string, reserved?: Reserved, meta?: { recipient?: string; description?: string; due?: string }): Handout {
  const projectName = project.name;
  if (!rowIndices.length || rowIndices.some((i) => !Number.isInteger(i) || !data.rows[i])) throw Error('Bitte mindestens ein Objekt auswählen.');
  if (modes.length !== data.headers.length || modes.some((m) => !['omit', 'read', 'write'].includes(m))) throw Error('Ungültige Feldauswahl.');
  // The object ID is always included and never editable.
  const columns = data.headers.map((_, col) => ({ col, mode: col === data.id ? 'read' as Mode : modes[col]! }))
    .filter((c) => c.mode !== 'omit').sort((a, b) => Number(b.col === data.id) - Number(a.col === data.id));
  if (!columns.some((c) => c.mode === 'write')) throw Error('Bitte mindestens ein Feld zum Ausfüllen wählen.');
  const guides = columns.map((c) => ({ ...c, guide: fieldGuide(data, c.col) }));

  const cover: Cell[][] = [
    [cell('Erfassungsauftrag: ' + projectName, TITLE)],
    [cell(`Stand ${today} · ${rowIndices.length} Objekt(e)`)],
    ...(meta?.recipient ? [[cell('Empfänger: ' + meta.recipient)]] : []),
    ...(meta?.description ? [[cell('Auftrag: ' + meta.description, WRAP)]] : []),
    ...(meta?.due ? [[cell('Rückgabe bis: ' + meta.due)]] : []),
    [cell('Delegations-ID: ' + issuedId)],
    [],
    ...(data.help?.intro ? [[cell('Über dieses Projekt', HEAD)], [cell(data.help.intro, WRAP)], []] : []),
    [cell('So füllen Sie die Datei aus', HEAD)],
    [cell('1. Wechseln Sie auf das Blatt „Erfassung“.')],
    [cell('2. Füllen Sie nur die gelben Felder. Graue Felder sind gesperrt. Gesperrt sind auch Schritte, deren Vorgänger beim Ausgeben noch nicht erledigt war; sie bleiben offen.')],
    [cell('3. Lassen Sie Objekt-ID, Spalten und Zeilen unverändert.')],
    ...(reserved ? [[cell(`Neue Objekte: Die letzten ${reserved.ids.length} Zeilen haben eine reservierte Nummer (${reserved.ids[0]} bis ${reserved.ids[reserved.ids.length - 1]}). Füllen Sie nur so viele Zeilen aus, wie Sie brauchen; leere Zeilen verfallen.`)]] : []),
    [cell('4. Speichern Sie die Datei als .xlsx und senden Sie sie zurück. Sie kann personenbezogene Daten enthalten.')],
    [],
    ['Feld', 'Ausfüllen?', 'Art', 'Eingabe', 'Erklärung', 'Bedeutung der Werte', 'Voraussetzungen'].map((v) => cell(v, HEAD)),
    ...guides.map(({ mode, guide }) => [
      cell(guide.name, WRAP), cell(mode === 'write' ? 'Ja (gelb)' : 'Nein (gesperrt)', WRAP),
      cell(guide.type + (guide.required === null ? '' : guide.required ? ', Pflicht' : ', optional'), WRAP),
      cell(mode === 'write' ? guide.input : '–', WRAP), cell(guide.own, WRAP), cell(guide.meanings, WRAP), cell(guide.requirements.join('\n'), WRAP),
    ]),
    [],
    [cell('Beispiel (erfundene Werte)', HEAD)],
    guides.map((g) => cell(g.guide.name, HEAD)),
    guides.map((g) => cell(g.guide.example, g.mode === 'write' ? WRAP : LOCKED)),
  ];

  const entry: Cell[][] = [
    guides.map((g) => cell(g.guide.name, HEAD)),
    ...rowIndices.map((r) => guides.map((g) => cell(data.rows[r]![g.col]!, g.mode === 'write' && !waiting(data, data.rows[r]!, g.col, today) ? INPUT : LOCKED))),
    ...(reserved?.ids ?? []).map((id) => guides.map((g) => (g.col === data.id ? cell(id, LOCKED) : cell('', g.mode === 'write' ? INPUT : LOCKED)))),
  ];
  const validations = guides.flatMap((g, i) => (g.mode === 'write' && g.guide.choices.length
    ? [{ ref: `${colName(i)}2:${colName(i)}${rowIndices.length + (reserved?.ids.length ?? 0) + 1}`, choices: g.guide.choices }] : []));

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
    { name: 'Erfassung', xml: sheet(entry, guides.map(() => 22), { freeze: true, validations }) },
    { name: META_SHEET, xml: sheet(origin, [24]), hidden: true },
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
  return {
    file: zip(files), objects: rowIndices.map((r) => data.rows[r]![data.id]!), columns: writable.map((g) => g.guide.name),
    values: rowIndices.map((r) => writable.map((g) => data.rows[r]![g.col]!)),
  };
}
