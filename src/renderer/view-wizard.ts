// Import wizard: leads through a real Excel sheet step by step – file and rows, columns, process steps, rules and structure, labels and help, summary.
import { colName } from '../domain/columns.js';
import { KINDS, type Kind } from '../domain/model.js';
import type { Prepared, Role } from '../domain/import.js';
import { buildProject, chainDeps, detectLayout, prepareSheet, suggestColumns, withoutFooter, type ColumnPlan, type WizardPlan } from '../domain/wizard.js';
import { pt, run, showError } from './context.js';
import { button, field, h, select, table } from './dom.js';
import { tip } from './help.js';
import { KIND_LABELS } from './labels.js';
import { openWorkbook, type Workbook } from './xlsx-read.js';

const STEPS = ['Datei und Zeilen', 'Spalten', 'Prozessschritte', 'Regeln und Struktur', 'Beschriftung und Hilfe', 'Zusammenfassung'];
const ROLES: [Role, string][] = [['data', 'Stammdatum'], ['step', 'Prozessschritt'], ['label', 'Anzeigename'], ['id', 'Objekt-ID']];

export function wizardPanel(root: HTMLElement, name: () => string, done: (uuid: string) => Promise<void>) {
  let book: Workbook | null = null;
  let sheetIndex = 0;
  let rows = { header: 0, typeRow: 0, priorityRow: 0, dataStart: 0 };
  let footer = 0;
  let prepared: Prepared | null = null;
  let columns: ColumnPlan[] = [];
  let order: number[] = [];
  let deps: Record<number, number[]> = {};
  let idMode: 'generate' | 'compose' | 'column' = 'generate';
  let idParts: number[] = [];
  let idColumn = -1;
  let labelColumn = -1;
  let intro = '';
  let step = 0;
  const stage = h('div');

  const recordOf = (n: number) => (n ? book!.read(sheetIndex).records.find((r) => r.number === n)?.values : undefined);
  const prepare = () => {
    const sheet = book!.read(sheetIndex);
    const cut = withoutFooter(prepareSheet(sheet, rows.header, 0, rows.dataStart));
    prepared = cut.prepared; footer = cut.removed;
    columns = suggestColumns(prepared, recordOf(rows.typeRow), recordOf(rows.priorityRow));
    const labelGuess = columns.findIndex((c) => c.role === 'data' && /standort|name|adresse|objekt/i.test(c.name));
    labelColumn = labelGuess;
    idParts = columns.filter((c) => c.role === 'data' && c.index <= 3).map((c) => c.index).slice(0, 4);
    idMode = columns.some((c) => /^(objekt-?id|id)$/i.test(c.name)) ? 'column' : 'compose';
    idColumn = columns.find((c) => /^(objekt-?id|id)$/i.test(c.name))?.index ?? -1;
    order = columns.filter((c) => c.include && c.role === 'step').map((c) => c.index);
    deps = chainDeps(order);
  };
  const stepColumns = () => columns.filter((c) => c.include && c.role === 'step');
  const plan = (): WizardPlan => ({ columns, order, deps, intro, ...(labelColumn >= 0 ? { label: labelColumn } : {}),
    id: idMode === 'generate' ? { mode: 'generate' } : idMode === 'compose' ? { mode: 'compose', indices: idParts } : { mode: 'column', index: idColumn } });

  const nav = (next: () => void | Promise<void>, last = false) => h('div', { className: 'toolbar' },
    ...(step > 0 ? [button('Zurück', () => { step--; draw(); })] : []),
    button(last ? 'Projekt anlegen' : 'Weiter', () => run(async () => { await next(); }), { className: 'primary' }),
    button('Assistent beenden', () => root.replaceChildren()));
  const go = () => { step++; draw(); };

  function draw() {
    showError(null);
    const body: Node[] = [];
    if (step === 0) body.push(...pageFile());
    else if (step === 1) body.push(...pageColumns());
    else if (step === 2) body.push(...pageSteps());
    else if (step === 3) body.push(...pageRules());
    else if (step === 4) body.push(...pageHelp());
    else body.push(...pageSummary());
    stage.replaceChildren(h('p', { role: 'status' }, `Schritt ${step + 1} von ${STEPS.length}: ${STEPS[step]}`), h('ol', { className: 'terms', 'aria-label': 'Schritte des Assistenten' }, ...STEPS.map((s, i) => h('li', { 'aria-current': i === step ? 'step' : undefined }, i === step ? h('strong', {}, s) : s))), ...body);
  }

  // ---- 1: file, sheet, rows
  function pageFile(): Node[] {
    const file = h('input', { type: 'file', accept: '.xlsx' });
    const info = h('div');
    const sheetSel = book ? select(book.sheets.map((s, i) => [i, s]), sheetIndex, { 'aria-label': 'Tabellenblatt' }) : null;
    const num = (label: string, key: 'header' | 'typeRow' | 'priorityRow' | 'dataStart') => h('input', { type: 'number', min: '0', value: String(rows[key]), 'aria-label': label,
      onchange: (e: Event) => { rows[key] = Number((e.target as HTMLInputElement).value); } });
    const preview = () => {
      if (!book) return;
      const recs = book.read(sheetIndex).records.slice(0, 8);
      info.replaceChildren(table(['Zeile', ...Array.from({ length: Math.min(8, Math.max(...recs.map((r) => r.values.length), 1)) }, (_, i) => colName(i))], recs.map((r) => [String(r.number), ...Array.from({ length: Math.min(8, Math.max(...recs.map((x) => x.values.length), 1)) }, (_, i) => String(r.values[i] ?? '').replace(/\s+/g, ' ').slice(0, 30))]), 'Vorschau der ersten Zeilen'));
    };
    const detect = () => { rows = { ...detectLayout(book!.read(sheetIndex)) }; };
    file.onchange = () => run(async () => {
      book = await openWorkbook(file.files![0]!);
      sheetIndex = 0; detect(); draw();
    });
    if (sheetSel) sheetSel.onchange = () => { sheetIndex = Number(sheetSel.value); detect(); draw(); };
    preview();
    return [h('p', { className: 'muted' }, 'Der Assistent führt Sie in sechs Schritten zu einem einfachen Projekt. Er liest die Datei nur; die Originaldatei bleibt unverändert. ', tip('wizard')),
      field('Excel-Datei (.xlsx)', file), ...(sheetSel ? [field('Tabellenblatt', sheetSel),
        h('p', {}, `Erkannt: Spaltenüberschriften in Zeile ${rows.header}` + (rows.typeRow ? `, Eingabetypen in Zeile ${rows.typeRow}` : '') + (rows.priorityRow ? `, Wichtigkeit (m/s) in Zeile ${rows.priorityRow}` : '') + `, Daten ab Zeile ${rows.dataStart}. Korrigieren Sie die Zeilen, wenn die Erkennung nicht passt.`),
        h('div', { className: 'grid' }, field('Zeile mit den Spaltenüberschriften', num('Zeile mit den Spaltenüberschriften', 'header')), field('Zeile mit den Eingabetypen (0 = keine)', num('Zeile mit den Eingabetypen', 'typeRow')),
          field('Zeile mit der Wichtigkeit (0 = keine)', num('Zeile mit der Wichtigkeit', 'priorityRow')), field('Erste Datenzeile', num('Erste Datenzeile', 'dataStart'))), info] : []),
      nav(() => { if (!book) throw Error('Bitte zuerst eine Excel-Datei wählen.'); prepare(); go(); })];
  }

  // ---- 2: columns
  function pageColumns(): Node[] {
    const p = prepared!;
    const idSel = select([['generate', 'Automatisch nummerieren (PT-000006 …)'], ['compose', 'Aus Spalten zusammensetzen'], ['column', 'Eine Spalte enthält die Objekt-ID']], idMode, { 'aria-label': 'Objekt-ID bilden' });
    const area = h('div');
    const drawId = () => {
      if (idMode === 'compose') area.replaceChildren(h('fieldset', {}, h('legend', {}, 'Die ID besteht aus diesen Spalten (in der Reihenfolge der Tabelle)'), ...columns.map((c) => h('label', { className: 'check' },
        h('input', { type: 'checkbox', checked: idParts.includes(c.index), 'aria-label': c.name + ' Teil der Objekt-ID', onchange: (e: Event) => { idParts = (e.target as HTMLInputElement).checked ? [...idParts, c.index].sort((a, b) => a - b) : idParts.filter((x) => x !== c.index); } }), c.name))));
      else if (idMode === 'column') area.replaceChildren(field('Spalte mit der Objekt-ID', select(columns.map((c): [string, string] => [String(c.index), c.name]), idColumn, { 'aria-label': 'Spalte mit der Objekt-ID', onchange: (e: Event) => { idColumn = Number((e.target as HTMLSelectElement).value); } })));
      else area.replaceChildren();
    };
    idSel.onchange = () => { idMode = idSel.value as typeof idMode; if (idMode === 'column' && idColumn < 0) idColumn = columns[0]!.index; drawId(); };
    drawId();
    const labelSel = select([['-1', '– erste ID-Spalte –'], ...columns.map((c): [string, string] => [String(c.index), c.name])], labelColumn, { 'aria-label': 'Anzeigename', onchange: (e: Event) => { labelColumn = Number((e.target as HTMLSelectElement).value); } });
    return [h('p', { className: 'muted' }, `${p.rows.length} Objekte.` + (footer ? ` ${footer} Summenzeile(n) am Ende werden nicht übernommen.` : '') + (book?.validations ? ' Auswahllisten und Prüfungen der Excel-Datei werden nicht übernommen.' : '') + ` Wählen Sie die Spalten, die ins Projekt kommen, und legen Sie fest, was sie sind. Typ und Wichtigkeit stammen, soweit vorhanden, aus den Hinweiszeilen. `, tip('mapping')),
      table(['Übernehmen', 'Excel', 'Name im Projekt', 'Art', 'Beispiel'], columns.map((c) => {
        const role = select(ROLES.filter(([r]) => r === 'data' || r === 'step'), c.role === 'step' ? 'step' : 'data', { 'aria-label': 'Art von ' + c.name, onchange: (e: Event) => { c.role = (e.target as HTMLSelectElement).value as Role; c.group = c.role === 'step' ? 'Prozess' : 'Stammdaten'; if (c.role === 'step' && c.kind === 'text') c.kind = 'status'; if (c.role === 'data') c.kind = 'text'; draw(); } });
        return [h('input', { type: 'checkbox', checked: c.include, 'aria-label': c.name + ' übernehmen', onchange: (e: Event) => { c.include = (e.target as HTMLInputElement).checked; } }),
          'Spalte ' + colName(p.indices[c.index]!), h('input', { type: 'text', value: c.name, maxLength: 120, 'aria-label': 'Name der Spalte ' + colName(p.indices[c.index]!), onchange: (e: Event) => { c.name = (e.target as HTMLInputElement).value; } }), h('span', { className: 'toolbar' }, role, ...(c.role === 'data' ? [select([['text', 'Text'], ['number', 'Zahl'], ['date', 'Datum']], c.kind, { 'aria-label': 'Datentyp von ' + c.name, onchange: (e: Event) => { c.kind = (e.target as HTMLSelectElement).value as Kind; } })] : [])),
          [...new Set(p.rows.map((r) => r[c.index]!).filter((v) => v.trim()))].slice(0, 2).join(' · ') || '—'];
      }), 'Spalten der Datei'),
      h('div', { className: 'grid' }, field('Objekt-ID', idSel), field('Anzeigename (Titel eines Objekts)', labelSel)), area,
      nav(() => { if (!columns.some((c) => c.include)) throw Error('Bitte mindestens eine Spalte übernehmen.'); if (idMode === 'compose' && !idParts.length) throw Error('Bitte Spalten für die Objekt-ID wählen.');
        order = [...order.filter((i) => stepColumns().some((c) => c.index === i)), ...stepColumns().map((c) => c.index).filter((i) => !order.includes(i))];
        deps = Object.fromEntries(order.map((c) => [c, (deps[c] ?? []).filter((d) => order.includes(d))])); go(); })];
  }

  // ---- 3: process steps
  function pageSteps(): Node[] {
    const list = h('div');
    const move = (i: number, d: number) => { const j = i + d; if (j < 0 || j >= order.length) return; [order[i], order[j]] = [order[j]!, order[i]!]; drawList(); };
    const drawList = () => list.replaceChildren(order.length ? table(['Reihenfolge', 'Prozessschritt', 'Eingabetyp', 'Pflicht'], order.map((idx, i) => {
      const c = columns.find((x) => x.index === idx)!;
      return [h('span', { className: 'toolbar' }, String(i + 1), button('↑', () => move(i, -1), { 'aria-label': c.name + ' nach oben' }), button('↓', () => move(i, 1), { 'aria-label': c.name + ' nach unten' })), c.name,
        select(KINDS.map((k): [string, string] => [k, KIND_LABELS[k]]), c.kind, { 'aria-label': 'Eingabetyp ' + c.name, onchange: (e: Event) => { c.kind = (e.target as HTMLSelectElement).value as Kind; } }),
        h('input', { type: 'checkbox', checked: c.required, 'aria-label': c.name + ' ist Pflicht', onchange: (e: Event) => { c.required = (e.target as HTMLInputElement).checked; } })];
    }), 'Prozessschritte') : h('p', { className: 'muted' }, 'Es ist noch kein Schritt gewählt. Gehen Sie zurück und wählen Sie bei Spalten die Art „Prozessschritt“.'));
    drawList();
    return [h('p', { className: 'muted' }, 'Prozessschritte sind die Spalten, die der Reihe nach erledigt werden. Pflicht heißt: Ohne diesen Schritt ist ein Objekt nicht abgeschlossen. Nicht Pflicht („should have“) ist optional.'), list,
      nav(() => { if (!order.length) throw Error('Mindestens ein Prozessschritt ist nötig.'); go(); })];
  }

  // ---- 4: rules and structure
  function pageRules(): Node[] {
    const box = h('div');
    const nameOf = (i: number) => columns.find((c) => c.index === i)!.name;
    const drawRules = () => box.replaceChildren(table(['Prozessschritt', 'Voraussetzung: diese Schritte müssen vorher erledigt sein'], order.map((idx, pos) => [nameOf(idx), pos ? h('span', { className: 'toolbar' }, ...order.slice(0, pos).map((d) => h('label', { className: 'check' },
      h('input', { type: 'checkbox', checked: (deps[idx] ?? []).includes(d), 'aria-label': `${nameOf(idx)} braucht ${nameOf(d)}`, onchange: (e: Event) => { deps[idx] = (e.target as HTMLInputElement).checked ? [...(deps[idx] ?? []), d] : (deps[idx] ?? []).filter((x) => x !== d); } }), nameOf(d)))) : 'keine (erster Schritt)']), 'Regeln'));
    drawRules();
    const groups = h('div', {}, table(['Feld', 'Gruppe im Eingabeformular'], columns.filter((c) => c.include).map((c) => [c.name,
      h('input', { type: 'text', value: c.group, maxLength: 60, 'aria-label': 'Gruppe von ' + c.name, onchange: (e: Event) => { c.group = (e.target as HTMLInputElement).value; } })]), 'Gruppen'));
    return [h('h3', {}, 'Regeln'), h('p', { className: 'muted' }, 'Ein Schritt ist erst möglich, wenn seine Voraussetzungen erledigt sind. Voreingestellt ist die Reihenfolge der Tabelle. ', tip('deps')),
      h('div', { className: 'toolbar' }, button('Strikte Reihenfolge', () => { deps = chainDeps(order); drawRules(); }), button('Keine Abhängigkeiten', () => { deps = Object.fromEntries(order.map((c) => [c, []])); drawRules(); })), box,
      h('h3', {}, 'Struktur'), h('p', { className: 'muted' }, 'Gruppen gliedern das Eingabeformular, zum Beispiel „Stammdaten“, „Auskundung“, „Montage“.'), groups, nav(go)];
  }

  // ---- 5: labels and help
  function pageHelp(): Node[] {
    const introBox = h('textarea', { rows: 3, maxLength: 8000, 'aria-label': 'Beschreibung des Projekts', value: intro });
    introBox.value = intro;
    introBox.onchange = () => { intro = introBox.value; };
    return [h('p', { className: 'muted' }, 'Tragen Sie ein, was die Anwender wissen müssen. Die Texte erscheinen am Feld und im Deckblatt einer Delegation. Leere Felder bleiben ohne Erklärung.'),
      field('Beschreibung des Projekts (Ziel und Zusammenhänge)', introBox),
      table(['Feld', 'Erklärung', 'Bedeutung der Werte'], columns.filter((c) => c.include).map((c) => [c.name,
        h('input', { type: 'text', value: c.help, maxLength: 4000, 'aria-label': 'Erklärung zu ' + c.name, onchange: (e: Event) => { c.help = (e.target as HTMLInputElement).value; } }),
        h('input', { type: 'text', value: c.values, maxLength: 4000, 'aria-label': 'Bedeutung der Werte von ' + c.name, onchange: (e: Event) => { c.values = (e.target as HTMLInputElement).value; } })]), 'Beschriftung und Hilfe'),
      nav(go)];
  }

  // ---- 6: summary
  function pageSummary(): Node[] {
    const data = buildProject(prepared!, plan());
    const projectName = h('input', { type: 'text', maxLength: 120, value: name() === 'Neues Projekt' ? (book?.sheets[sheetIndex] ?? '') : name(), 'aria-label': 'Name des neuen Projekts' });
    const stepsText = data.steps.map((s) => data.headers[s.col] + (s.required ? '' : ' (optional)') + (s.deps.length ? ' ← ' + s.deps.map((d) => data.headers[d]).join(', ') : '')).join('\n');
    return [h('p', { role: 'status' }, `${data.rows.length} Objekte, ${data.headers.length} Felder, ${data.steps.length} Prozessschritte, Objekt-ID: ${data.headers[data.id]}.`),
      field('Name des neuen Projekts', projectName), h('h3', {}, 'Prozessschritte und Voraussetzungen'), h('pre', { 'aria-label': 'Prozessschritte' }, stepsText),
      h('p', { className: 'muted' }, `Eingabegruppen: ${[...new Set((data.layout ?? []).map((l) => l.group))].join(', ') || 'keine'}. Erklärungen: ${data.help?.fields.length ?? 0} Feld(er)${data.help?.intro ? ' und eine Projektbeschreibung' : ''}. Die Originaldatei wird nicht gespeichert.`),
      nav(async () => { if (!projectName.value.trim()) throw Error('Bitte einen Projektnamen eingeben.'); root.replaceChildren(); await done(await pt['createFromImport']!(projectName.value.trim(), data)); }, true)];
  }

  root.replaceChildren(h('section', { 'aria-label': 'Import-Assistent' }, h('h2', {}, 'Import-Assistent'), stage));
  draw();
}
