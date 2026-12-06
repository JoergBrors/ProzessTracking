import { prepareSheet, projectFromMapping, suggestKind, suggestRoles, type Prepared, type Role, type Definition } from '../domain/import.js';
import { colName } from '../domain/columns.js';
import { KINDS, type Kind } from '../domain/model.js';
import { pt, run, showError } from './context.js';
import { button, field, h, select, table } from './dom.js';
import { tip, tipped } from './help.js';
import { KIND_LABELS } from './labels.js';
import { openWorkbook, type Workbook } from './xlsx-read.js';

const ROLES: [Role, string][] = [['data', 'Stammdatum'], ['id', 'Objekt-ID'], ['label', 'Anzeigename'], ['step', 'Prozessschritt'], ['ignore', 'Ignorieren']];

export function importPanel(root: HTMLElement, name: () => string, done: (uuid: string) => Promise<void>, preset?: File) {
  let book: Workbook;
  const file = h('input', { type: 'file', accept: '.xlsx' });
  const body = h('div');
  const load = (chosen: File) => run(async () => {
    body.replaceChildren();
    book = await openWorkbook(chosen);
    mapping();
  });
  file.onchange = () => load(file.files![0]!);
  root.replaceChildren(h('section', {}, h('h2', {}, 'Excel importieren'), field('Excel-Datei (.xlsx)', file), body, button('Import abbrechen', () => root.replaceChildren())));
  file.focus();
  if (preset) void load(preset);

  function mapping() {
    const sheetChoice = select(book.sheets.map((s, i) => [i, s]), 0);
    const header = h('input', { type: 'number', min: '0', value: '1' });
    const sub = h('input', { type: 'number', min: '0', value: '0' });
    const start = h('input', { type: 'number', min: '1', value: '2' });
    const columns = h('div');
    let prepared: Prepared | null = null;
    let definitions = new Map<number, Definition>();
    let formulas = 0, skippedRows = 0;
    const generate = h('input', { type: 'checkbox' });

    const draw = (keepData: boolean) => {
      showError(null);
      try {
        const sheet = book.read(Number(sheetChoice.value));
        if (!keepData) {
          definitions = new Map();
          if (Number(header.value) !== 0 && !sheet.records.some((r) => r.number === Number(header.value))) header.value = String(sheet.records[0]!.number);
          start.value = String(Math.max(Number(header.value), Number(sub.value)) + 1);
        }
        prepared = prepareSheet(sheet, Number(header.value), Number(sub.value), Number(start.value));
        formulas = sheet.formulas;
        skippedRows = sheet.records.filter((r) => r.number < prepared!.dataStart).length;
        const suggested = suggestRoles(prepared);
        if (!keepData) generate.checked = suggested.generateId;
        const p = prepared;
        const rows = p.headers.map((title, i) => {
          const source = p.indices[i]!;
          // No process column is selected automatically (ADR 0007).
          const d = definitions.get(source) ?? { name: title, role: suggested.roles[i] === 'step' ? 'data' as Role : suggested.roles[i]!, kind: suggestKind(title) };
          definitions.set(source, d);
          const nameInput = h('input', { type: 'text', value: d.name, 'aria-label': 'Name der Spalte ' + colName(source), oninput: () => { d.name = nameInput.value; } });
          const role = select(ROLES, d.role, { 'aria-label': 'Rolle der Spalte ' + colName(source) });
          const check = h('input', { type: 'checkbox', 'aria-label': title + ' als Prozessschritt' });
          const kind = select(KINDS.map((k) => [k, KIND_LABELS[k]]), d.kind, { 'aria-label': 'Eingabetyp ' + title, onchange: () => { d.kind = kind.value as Kind; } });
          const sync = () => { check.checked = d.role === 'step'; check.disabled = ['id', 'label', 'ignore'].includes(d.role); kind.disabled = d.role !== 'step'; };
          role.onchange = () => { d.role = role.value as Role; if (d.role === 'id') generate.checked = false; sync(); };
          check.onchange = () => { d.role = check.checked ? 'step' : 'data'; role.value = d.role; sync(); };
          sync();
          const examples = [...new Set(p.rows.map((r) => r[i]!).filter((v) => v.trim()))].slice(0, 3).join(' · ') || '—';
          return [check, h('span', {}, title, h('br'), h('small', { className: 'muted' }, 'Excel ' + colName(source))), nameInput, role, kind, examples];
        });
        columns.replaceChildren(h('p', {}, `${p.rows.length} Objekte ab Zeile ${p.dataStart}`), table(['Prozess', 'Spalte', 'Anzeigename', 'Rolle', 'Eingabetyp', 'Beispiele'], rows, 'Spaltenzuordnung'));
      } catch (e) {
        prepared = null;
        columns.replaceChildren();
        showError(e);
      }
    };
    sheetChoice.onchange = header.onchange = sub.onchange = () => draw(false);
    start.onchange = () => draw(true);

    const apply = () => run(async () => {
      if (!prepared) throw Error('Bitte zuerst die Zeilenauswahl korrigieren.');
      const list = prepared.indices.map((i) => definitions.get(i)!);
      const data = projectFromMapping(prepared, list, generate.checked);
      const ignored = list.filter((d) => d.role === 'ignore').map((d) => d.name);
      const report = [
        `${data.rows.length} Objekte, ${data.steps.length} Prozessschritte.`,
        'Nicht übernommen werden:',
        `• weitere Tabellenblätter: ${book.sheets.filter((_, i) => i !== Number(sheetChoice.value)).join(', ') || 'keine'}`,
        `• ignorierte Spalten: ${ignored.join(', ') || 'keine'}`,
        `• Zeilen vor dem Datenbeginn (inkl. Kopfzeilen): ${skippedRows}`,
        `• Formeln: ${formulas} (nur der zuletzt gespeicherte Wert wird übernommen)`,
        '• Formatierungen und Zelltypen (Datumsseriennummern ohne Datumstyp bleiben Zahlen)',
        'Die Originaldatei wird nicht gespeichert. Importieren?',
      ].join('\n');
      if (!confirm(report)) return;
      await done(await pt['createFromImport']!(name(), data));
    });

    body.replaceChildren(h('div', { className: 'toolbar' }, field('Tabellenblatt', sheetChoice), tipped('Kopfzeile (0 = keine)', header, 'header'), tipped('Unterkopfzeile (0 = keine)', sub, 'subheader'), tipped('Erste Datenzeile', start, 'datastart')),
      h('div', { className: 'toolbar' }, h('label', { className: 'check' }, generate, 'Automatische Objekt-ID erzeugen'), tip('objectid'),
        h('span', { className: 'terms' }, h('span', {}, 'Prozessspalte ', tip('mapping')), h('span', {}, 'Anzeigename ', tip('label')))), columns, button('Importieren …', apply, { className: 'primary' }));
    draw(false);
  }
}
