import { STATUS, type ProjectData } from '../domain/model.js';
import { viewIndex } from '../domain/views.js';
import { metrics, waitingFor, missingReasons, overdueSteps, canChange, satisfied, violations } from '../domain/rules.js';
import { excelPosition, layoutFields } from '../domain/schema-ops.js';
import { canonical, dateKey, kindOf, numberValue, stepStatus, validValue } from '../domain/values.js';
import { pt, reload, run, state, status } from './context.js';
import { atField, button, field, h, pill, select, table } from './dom.js';
import { delegationPanel, returnPanel } from './view-delegate.js';
import { deletePanel, trashPanel } from './view-trash.js';
import { editExplanations } from './view-template.js';
import { defaultColumns, tableColumns } from '../domain/entry.js';
import { blockers, stepState } from '../domain/graph.js';
import { cardList } from './view-cards.js';
import { bulkPanel, entered, gridBehaviour, gridCell, makeEditor } from './view-grid.js';
import { matchesAll, opsFor, OP_LABELS, shownValue, sortRows, type FilterOp, type RowFilter } from '../domain/filter.js';
import { flowDiagram, flowStrip } from './view-flow.js';
import { fieldTip, tip, tipped } from './help.js';
import { isSimple } from './simple.js';

let selected = 0;
let query = '';
let filter = '';
let lastProject = '';
const marked = new Set<number>();
/** Input groups the user has folded away; kept while the app runs, per project and group name. */
const folded = new Set<string>();
/** Conditions on field values; reset when another project is opened. */
let filters: RowFilter[] = [];
/** Sorted column ('' = original order) and direction; reset when another project is opened. */
let sortKey = '';
let sortDir: 1 | -1 = 1;
let optionsOpen = false;
/** 'form' shows one object as a form, 'table' lets you enter values in a table like in Excel. */
let mode: 'form' | 'table' | 'cards' = 'form';
let lastOrder: number[] | null = null;
/** Details of one object: 'groups' = the form in groups, 'list' = all fields in one list. Independent of the list view. */
let detailMode: 'groups' | 'list' = 'groups';
const detailKey = (uuid: string) => 'pt.detail.' + uuid;
function loadDetailMode(uuid: string, data: ProjectData): 'groups' | 'list' {
  try { const v = localStorage.getItem(detailKey(uuid)); if (v === 'groups' || v === 'list') return v; } catch { /* default */ }
  return data.entry?.detail ?? 'groups';
}
let columns = new Set<string>();
const columnsKey = (uuid: string) => 'pt.cols.' + uuid;
const modeKey = (uuid: string) => 'pt.mode.' + uuid;
/** The user's own choice, otherwise what the input layout of the project says. */
const narrow = () => window.matchMedia('(max-width: 760px)').matches;
function ownMode(uuid: string): 'form' | 'table' | 'cards' | null {
  try { const v = localStorage.getItem(modeKey(uuid)); if (v === 'form' || v === 'table' || v === 'cards') return v; } catch { /* none */ }
  return null;
}
/** The user's own choice, else cards on a narrow window (unless the layout forbids it), else the layout's default. */
function loadMode(uuid: string, data: ProjectData): 'form' | 'table' | 'cards' {
  return ownMode(uuid) ?? (narrow() && data.entry?.narrowCards !== false ? 'cards' : data.entry?.mode ?? 'form');
}
// Resizing the window may change the view, but never against the user's own choice.
window.matchMedia('(max-width: 760px)').addEventListener('change', () => { if (state.open && state.view === viewIndex('objects') && !ownMode(state.open.uuid)) void state.render(); });
function loadColumns(uuid: string, data: ProjectData, current: 'form' | 'table' | 'cards'): Set<string> {
  try { const v = JSON.parse(localStorage.getItem(columnsKey(uuid)) ?? 'null'); if (Array.isArray(v)) return new Set(v.filter((x) => typeof x === 'string')); } catch { /* default */ }
  return new Set(['id', 'name', 'progress', 'status', ...defaultColumns(data, current).map((c) => 'c' + c)]);
}
let observer: ResizeObserver | null = null;
/** How many rows of a long list are shown; grows in steps. */
let shown = 100;
const STEP = 100;
/** How many rows of the list are visible before it scrolls: any number from 1 to 100, 0 = fit the window. Remembered per computer. */
const rowsValid = (v: number) => Number.isInteger(v) && v >= 0 && v <= 100;
let listRows = (() => { try { const v = Number(localStorage.getItem('pt.listRows')); return rowsValid(v) ? v : 0; } catch { return 0; } })();

/** Opens the group of a field, scrolls to it and puts the focus there. */
function goToField(col: number) {
  const el = document.getElementById('field-' + col) ?? document.querySelector<HTMLElement>('section[aria-label="Objektdetails"] .cell[data-col="' + col + '"]');
  if (!el) return;
  const group = el.closest('details');
  if (group) group.open = true;
  el.scrollIntoView({ block: 'center' });
  el.focus();
}
const STATES = ['', 'Abgeschlossen', 'In Bearbeitung', 'Blockiert', 'Offen'];

export function dashboardView(root: HTMLElement) {
  const { data } = state.open!;
  const m = data.rows.map((r) => metrics(data, r));
  const values: [string, string | number][] = [['Objekte', m.length], ['Abgeschlossen', m.filter((x) => x.status === 'Abgeschlossen').length],
    ['Blockiert', m.filter((x) => x.status === 'Blockiert').length], ['Ø Pflichtfortschritt', (m.length ? Math.round(m.reduce((a, x) => a + x.progress, 0) / m.length) : 0) + ' %'],
    ['Regelverletzungen', data.rows.reduce((a, r) => a + violations(data, r).length, 0)], ['Überfällige Schritte', data.rows.reduce((a, r) => a + overdueSteps(data, r).length, 0)]];
  root.append(h('div', { className: 'grid' }, ...values.map(([label, v]) => h('div', { className: 'card kpi' }, label, h('strong', {}, v)))));
  const rows = data.steps.map((t) => {
    const done = data.rows.filter((r) => stepStatus(t, r[t.col]) === 'Erledigt').length;
    const blocked = data.rows.filter((r) => stepStatus(t, r[t.col]) !== 'Erledigt' && missingReasons(data, r, t).length).length;
    return [data.headers[t.col]!, done, data.rows.length - done, blocked];
  });
  root.append(h('section', {}, h('p', {}, 'Blockiert ', tip('blocked'), ' · Überfällig ', tip('overdue')), h('h2', {}, 'Je Prozessschritt'), table(['Schritt', 'Erledigt', 'Offen', 'Gesperrt'], rows, 'Prozessschritte')));
}

export function objectsView(root: HTMLElement) {
  const open = state.open!, { data } = open;
  if (lastProject !== open.uuid) { selected = 0; query = ''; filter = ''; filters = []; sortKey = ''; sortDir = 1; lastOrder = null; marked.clear(); shown = STEP; lastProject = open.uuid; }
  mode = loadMode(open.uuid, data);
  detailMode = loadDetailMode(open.uuid, data);
  columns = loadColumns(open.uuid, data, mode);
  const search = h('input', { type: 'search', id: 'search', value: query });
  const states = select(STATES.map((s) => [s, s || 'Alle Status']), filter);
  let fitList = () => {};
  let refocus = '';
  let pending: { row: string; col: string } | null = null;
  const bulk = h('div');
  const list = h('div'), delegation = h('div'), detail = h('section', { 'aria-label': 'Objektdetails' });
  const filterBox = h('div'), columnBox = h('div');

  // Which fields appear as columns: any field can be shown or hidden. At least the ID stays.
  const extra = data.headers.map((name, i) => ({ key: 'c' + i, name, i })).filter((c) => c.i !== data.id && c.i !== data.label);
  const builtin: [string, string][] = [['id', 'Objekt-ID'], ...(data.label === data.id ? [] : [['name', 'Name'] as [string, string]]), ['progress', 'Fortschritt'], ['status', 'Status']];
  const saveColumns = () => { try { localStorage.setItem(columnsKey(open.uuid), JSON.stringify([...columns])); } catch { /* not remembered */ } };
  const drawColumns = () => {
    const toggle = (key: string, on: boolean) => {
      if (on) columns.add(key); else columns.delete(key);
      if (![...columns].some((k) => k === 'id' || k === 'name' || k.startsWith('c'))) columns.add('id');
      saveColumns(); drawColumns(); draw();
    };
    const item = (key: string, name: string) => {
      const box = h('input', { type: 'checkbox', checked: columns.has(key), 'aria-label': 'Spalte ' + name + ' anzeigen', onchange: () => toggle(key, box.checked) });
      return h('span', { className: 'check colpick' }, box, ' ', h('span', { onclick: () => box.click() }, name));
    };
    columnBox.replaceChildren(h('h3', {}, 'Spalten der Liste ', tip('listcolumns')),
      h('div', { className: 'colgrid' }, ...builtin.map(([k, n]) => item(k, n)), ...extra.map((c) => item(c.key, c.name))),
      h('div', { className: 'toolbar' },
        button('Standardspalten', () => { try { localStorage.removeItem(columnsKey(open.uuid)); } catch { /* nothing saved */ } columns = loadColumns(open.uuid, data, mode); drawColumns(); draw(); }),
        button('Alle Spalten', () => { columns = new Set([...builtin.map(([k]) => k), ...extra.map((c) => c.key)]); saveColumns(); drawColumns(); draw(); })));
  };

  // Filters: conditions on any field; several conditions apply together.
  const drawFilters = () => {
    const fields = data.headers.map((name, i) => [i, name] as [number, string]);
    filterBox.replaceChildren(h('h3', {}, 'Filter ', tip('listfilter')),
      ...filters.map((f, n) => {
        const field_ = select(fields, f.col, { 'aria-label': `Filter ${n + 1}: Feld` });
        const op = select(opsFor(data, f.col).map((o) => [o, OP_LABELS[o]] as [string, string]), f.op, { 'aria-label': `Filter ${n + 1}: Bedingung` });
        const needsValue = f.op === 'contains' || f.op === 'equals';
        const value = h('input', { type: 'text', value: f.value, 'aria-label': `Filter ${n + 1}: Wert`, hidden: !needsValue,
          oninput: () => { f.value = value.value; shown = STEP; draw(); } });
        field_.onchange = () => { f.col = Number(field_.value); if (!opsFor(data, f.col).includes(f.op)) f.op = 'contains'; drawFilters(); shown = STEP; draw(); };
        op.onchange = () => { f.op = op.value as FilterOp; drawFilters(); shown = STEP; draw(); };
        return h('div', { className: 'toolbar' }, field_, op, value, button('Entfernen', () => { filters.splice(n, 1); drawFilters(); draw(); }, { 'aria-label': `Filter ${n + 1} entfernen` }));
      }),
      h('div', { className: 'toolbar' },
        button('+ Filter hinzufügen', () => { filters.push({ col: data.steps[0]?.col ?? 0, op: data.steps.length ? 'blocked' : 'contains', value: '' }); drawFilters(); draw(); }),
        button('Alle Filter entfernen', () => { filters = []; drawFilters(); draw(); }, { disabled: !filters.length })));
  };
  const options = h('details', { className: 'group', id: 'view-options', open: optionsOpen }, h('summary', {}, 'Filter und Spalten' + (filters.length ? ` (${filters.length} Filter aktiv)` : '')), filterBox, columnBox);
  options.ontoggle = () => { optionsOpen = options.open; };

  /** After a value was saved: draw again, in the same order and with the focus where the user is. */
  const afterSave = (row: number) => {
    const a = document.activeElement as HTMLElement | null;
    const inDetail = !!a?.closest('section[aria-label="Objektdetails"]');
    const where = a?.dataset?.['row'] ? { row: a.dataset['row']!, col: a.dataset['col']! } : null;
    pending = inDetail ? null : where;
    draw(true);
    if (row === selected || row === -1) drawDetail();
    if (inDetail && where) detail.querySelector<HTMLElement>(`.cell[data-row="${where.row}"][data-col="${where.col}"]`)?.focus();
  };
  /** The buttons that act on the ticked objects always say how many there are. */
  const selectionChanged = () => {
    for (const [id, label] of [['delegate', 'Ausgewählte delegieren'], ['bulk-open', 'Wert für Auswahl setzen'], ['delete-marked', 'Ausgewählte löschen']]) {
      const b = document.getElementById(id!) as HTMLButtonElement | null; // some are hidden in the simple view
      if (b) { b.disabled = !marked.size; b.textContent = label + ' (' + marked.size + ') …'; }
    }
    const count = document.getElementById('marked-count');
    if (count) count.textContent = marked.size ? ` · ${marked.size} ausgewählt` : '';
  };
  const askDelete = (rows: number[]) => deletePanel(delegation, rows.map((i) => data.rows[i]![data.id]!.trim()), () => { marked.clear(); selected = 0; });
  const draw = (keepOrder = false) => {
    query = search.value;
    filter = states.value;
    if (!query && !filter && !filters.length && data.rows.length <= STEP) shown = STEP;
    options.querySelector('summary')!.textContent = 'Filter und Spalten' + (filters.length ? ` (${filters.length} Filter aktiv)` : '');
    const base = data.rows.map((r, i) => ({ r, i, m: metrics(data, r) }))
      .filter(({ r, m }) => (!query || r.join(' ').toLowerCase().includes(query.toLowerCase())) && (!filter || m.status === filter) && matchesAll(data, r, filters));
    let rows = sortKey ? sortRows(data, base, sortKey, sortDir) : base;
    // While values are edited the rows stay where they are, even if they no longer match the filter or the sort.
    if (keepOrder && lastOrder) rows = lastOrder.filter((i) => data.rows[i]).map((i) => ({ r: data.rows[i]!, i, m: metrics(data, data.rows[i]!) }));
    else lastOrder = rows.map((x) => x.i);
    const editable = mode === 'table';
    const cards = mode === 'cards';
    const summary = listBox.querySelector('summary');
    if (summary) summary.textContent = `Objektliste (${rows.length} von ${data.rows.length}${filters.length ? ', gefiltert' : ''})`;
    const shownExtra = tableColumns(data).filter((c) => columns.has('c' + c)).map((c) => ({ key: 'c' + c, name: data.headers[c]!, i: c }));
    const showId = columns.has('id') || (!columns.has('name') && !shownExtra.length);
    const showName = columns.has('name') && data.label !== data.id;
    const cols: [string, string][] = [['', 'Wahl'], ...(showId ? [['id', 'Objekt-ID'] as [string, string]] : []), ...(showName ? [['name', 'Name'] as [string, string]] : []),
      ...shownExtra.map((c) => [c.key, c.name] as [string, string]), ...(columns.has('progress') ? [['progress', 'Fortschritt'] as [string, string]] : []), ...(columns.has('status') ? [['status', 'Status'] as [string, string]] : [])];
    // Clicking a header sorts ascending, then descending, then back to the original order.
    const sortButton = (key: string, name: string) => h('button', {
      type: 'button', className: 'sort', 'data-key': key, 'data-dir': sortKey === key ? (sortDir === 1 ? 'asc' : 'desc') : '',
      'aria-label': name + ', sortieren' + (sortKey === key ? (sortDir === 1 ? ', aufsteigend' : ', absteigend') : ''),
      onclick: () => {
        if (sortKey !== key) { sortKey = key; sortDir = 1; } else if (sortDir === 1) sortDir = -1; else sortKey = '';
        refocus = key;
        shown = STEP;
        draw();
      },
    }, name);
    const headers = cols.map(([key, name]) => (key ? sortButton(key, name) : name));
    list.replaceChildren(editable ? h('p', { className: 'muted' }, 'Tabelle: Zellen direkt bearbeiten. Eingabetaste = eine Zeile nach unten, Strg+D = von oben füllen, Esc = zurücknehmen, Excel-Zellen einfügen mit Strg+V. Die Farbe zeigt den Stand des Schritts.') : '', h('p', { role: 'status' }, `${rows.length} von ${data.rows.length} Objekten` + (filters.length ? ` (${filters.length} Filter aktiv)` : '') + (rows.length > shown ? ` (die ersten ${shown} angezeigt)` : ''), h('span', { id: 'marked-count' }, marked.size ? ` · ${marked.size} ausgewählt` : '')),
      h('div', { className: 'toolbar' },
        button('Alle angezeigten auswählen', () => { rows.forEach(({ i }) => marked.add(i)); draw(); }),
        button('Auswahl aufheben', () => { marked.clear(); draw(); }),
        button('Ausgewählte delegieren (' + marked.size + ') …', () => delegationPanel(delegation, [...marked].sort((a, b) => a - b)), { disabled: !marked.size, id: 'delegate' }),
        button('Delegation zurücklesen …', () => returnPanel(delegation)),
        isSimple() ? null : button('Wert für Auswahl setzen (' + marked.size + ') …', () => bulkPanel(bulk, [...marked].sort((a, b) => a - b), () => afterSave(-1)), { disabled: !marked.size, id: 'bulk-open' }),
        tip('delegate'),
        button('Neue Objekte erfassen lassen …', () => delegationPanel(delegation, [])),
        button('Ausgewählte löschen (' + marked.size + ') …', () => askDelete([...marked].sort((a, b) => a - b)), { disabled: !marked.size, id: 'delete-marked' }),
        button('Alle Objekte löschen …', () => askDelete(data.rows.map((_, i) => i)), { disabled: !data.rows.length }),
        button('Papierkorb …', () => trashPanel(delegation)),
        cards ? field('Sortieren nach', select([['', 'Reihenfolge im Projekt'], ['id', 'Objekt-ID'], ['progress', 'Fortschritt'], ['status', 'Status'], ...data.headers.map((n, c) => ['c' + c, n] as [string, string]).filter(([, n]) => n !== data.headers[data.id])], sortKey, {
          onchange: (e: Event) => { sortKey = (e.target as HTMLSelectElement).value; shown = STEP; draw(); },
        })) : null,
        cards ? button(sortDir === 1 ? 'Aufsteigend' : 'Absteigend', () => { sortDir = sortDir === 1 ? -1 : 1; draw(); }, { 'aria-label': 'Sortierrichtung: ' + (sortDir === 1 ? 'aufsteigend' : 'absteigend') }) : null,
        cards ? null : tipped('Sichtbare Zeilen', h('input', {
          type: 'number', min: '1', max: '100', step: '1', placeholder: 'auto', value: listRows ? String(listRows) : '', id: 'list-rows',
          // Applied while typing: the list changes at once, a wrong value is ignored.
          oninput: (e: Event) => {
            const text = (e.target as HTMLInputElement).value.trim(), v = text === '' ? 0 : Number(text);
            if (!rowsValid(v)) return;
            listRows = v;
            try { localStorage.setItem('pt.listRows', String(listRows)); } catch { /* not remembered */ }
            fitList();
          },
        }), 'listrows')),
      cards ? cardList({
        open, rows: rows.slice(0, shown), marked, selected,
        mark: (row, on) => { if (on) marked.add(row); else marked.delete(row); selectionChanged(); },
        openObject: (row, col) => { selected = row; draw(true); drawDetail(); if (col !== undefined) goToField(col); else detail.scrollIntoView({ block: 'start' }); },
        saved: (row) => afterSave(row),
      }) : table(headers, rows.slice(0, shown).map(({ r, i, m }) => {
        const pick = (text: string) => button(text, () => { selected = i; draw(); drawDetail(); }, { 'aria-pressed': String(i === selected) });
        // The first visible text column is the button that opens the object.
        const first = showId ? 'id' : showName ? 'name' : shownExtra[0]?.key;
        const cell = (key: string, text: string) => {
          if (key === first && (!editable || key === 'id')) return pick(text || '–');
          if (editable && key !== 'id') return gridCell(open, i, key === 'name' ? data.label : Number(key.slice(1)), () => afterSave(i));
          return h('span', { title: text }, text);
        };
        return [
          h('input', { type: 'checkbox', checked: marked.has(i), 'aria-label': (r[data.id] ?? '') + ' zum Delegieren auswählen', onchange: (e: Event) => {
            if ((e.target as HTMLInputElement).checked) marked.add(i); else marked.delete(i);
            selectionChanged();
          } }),
          ...(showId ? [cell('id', r[data.id]!)] : []),
          ...(showName ? [cell('name', r[data.label] ?? '')] : []),
          ...shownExtra.map((c) => cell(c.key, shownValue(data, r, c.i))),
          ...(columns.has('progress') ? [m.progress + ' %'] : []),
          ...(columns.has('status') ? [pill(m.status)] : []),
        ];
      }), 'Objektliste'),
      rows.length > shown ? h('div', { className: 'toolbar' },
        button('Weitere ' + Math.min(STEP, rows.length - shown) + ' anzeigen', () => { shown += STEP; draw(); }),
        button('Alle ' + rows.length + ' anzeigen', () => { shown = rows.length; draw(); })) : '');
    list.querySelectorAll('thead th').forEach((th, n) => { if (cols[n]?.[0] && cols[n]![0] === sortKey) th.setAttribute('aria-sort', sortDir === 1 ? 'ascending' : 'descending'); });
    if (refocus) { list.querySelector<HTMLElement>(`button.sort[data-key="${refocus}"]`)?.focus(); refocus = ''; }
    const scroller = list.querySelector<HTMLElement>('.scroll');
    scroller?.classList.add('objects');
    scroller?.classList.toggle('grid', editable);
    if (scroller && editable) gridBehaviour(scroller, open, () => afterSave(-1));
    if (pending) { list.querySelector<HTMLElement>(`.cell[data-row="${pending.row}"][data-col="${pending.col}"]`)?.focus(); pending = null; }
    const fit = () => {
      if (!scroller) return;
      fitList = fit;
      // Visible rows: header plus N rows; a small screen shows few, a large one many.
      const head = scroller.querySelector('thead')?.getBoundingClientRect().height ?? 0, first = scroller.querySelector('tbody tr')?.getBoundingClientRect().height ?? 0;
      scroller.style.maxHeight = listRows && first ? Math.ceil(head + listRows * first + 2) + 'px' : '';
      // Keep the chosen object in view inside the list.
      const current = scroller.querySelector<HTMLElement>('[aria-pressed="true"]')?.closest('tr');
      if (current) {
        const top = current.offsetTop - head, bottom = current.offsetTop + current.offsetHeight;
        if (top < scroller.scrollTop) scroller.scrollTop = top; else if (bottom > scroller.scrollTop + scroller.clientHeight) scroller.scrollTop = bottom - scroller.clientHeight;
      }
    };
    // The first drawing happens before the view is in the window, where nothing can be measured.
    const settle = () => {
      fit();
      // Row size changes with font size, zoom or fonts loading: adjust again by itself.
      observer?.disconnect();
      observer = new ResizeObserver(() => fit());
      const row = scroller?.querySelector('tbody tr'), head = scroller?.querySelector('thead');
      if (row) observer.observe(row);
      if (head) observer.observe(head);
    };
    if (scroller?.isConnected) settle(); else requestAnimationFrame(settle);
  };
  const setDetail = (next: 'groups' | 'list') => {
    detailMode = next;
    try { localStorage.setItem(detailKey(open.uuid), next); } catch { /* not remembered */ }
    drawDetail();
  };
  /** Previous or next object in the order of the list (search, filter and sorting apply), without leaving the details. */
  const step = (by: -1 | 1) => {
    const order = lastOrder ?? [], at = order.indexOf(selected);
    const next = order[at < 0 ? 0 : at + by];
    if (next === undefined) return;
    selected = next;
    shown = Math.max(shown, order.indexOf(next) + 1);
    draw(true);
    drawDetail();
    const same = document.getElementById(by < 0 ? 'object-prev' : 'object-next') as HTMLButtonElement | null;
    (same?.disabled ? document.getElementById(by < 0 ? 'object-next' : 'object-prev') : same)?.focus();
    detail.scrollIntoView({ block: 'start' });
  };
  const drawDetail = () => {
    const r = data.rows[selected];
    if (!r) return detail.replaceChildren(h('p', {}, 'Objekt auswählen oder anlegen.'));
    const m = metrics(data, r);
    detail.replaceChildren(h('h2', {}, r[data.label] || r[data.id]!), h('p', {}, 'Objekt-ID: ' + r[data.id] + ' · ' + m.progress + ' % Pflichtfortschritt · ', pill(m.status)));
    const waits = m.status === 'Abgeschlossen' ? [] : waitingFor(data, r);
    if (waits.length) detail.append(h('p', {}, 'Wartet auf Vorgänger: ' + waits.map((id) => { const p = data.rows.find((x) => x[data.id]!.trim() === id); return id + (p && data.label !== data.id ? ' ' + p[data.label] : ''); }).join('; ')));
    const groups = new Map<string, HTMLElement>();
    const info = h('div', { className: 'stepinfo', 'aria-live': 'polite' });
    const showStep = (col: number) => {
      const name = data.headers[col]!, st = stepState(data, r, col), step = data.steps.find((t) => t.col === col)!, why = blockers(data, r, col);
      const text = { done: 'erledigt', active: 'in Arbeit', blocked: 'gesperrt', open: 'offen' }[st];
      const select_ = document.getElementById('field-' + col) as HTMLSelectElement | null;
      const startable = kindOf(step) === 'status' && st !== 'done' && st !== 'active' && !!select_
        && [...select_.options].some((o) => o.value === 'In Bearbeitung' && !o.disabled);
      info.replaceChildren(h('h3', {}, name + ' – ' + text),
        st === 'done' ? h('p', {}, 'Dieser Schritt ist erledigt.')
          : why.deps.length || why.gates.length ? h('div', {}, h('p', {}, 'Das fehlt noch, bevor dieser Schritt beginnen kann:'), h('ul', { className: 'plain' },
            ...why.deps.map((d) => h('li', {}, data.headers[d] + ' muss zuerst erledigt sein (' + { done: 'erledigt', active: 'in Arbeit', blocked: 'gesperrt', open: 'offen' }[stepState(data, r, d)] + ') ',
              button('Gehe zu ' + data.headers[d], () => { showStep(d); goToField(d); }))),
            ...why.gates.map((g) => h('li', {}, g.text + ' ', button('Gehe zu ' + data.headers[g.source], () => { showStep(g.source); goToField(g.source); })))))
            : h('p', {}, 'Es fehlt nichts: Sie können diesen Schritt jetzt bearbeiten.'),
        h('div', { className: 'toolbar' }, button('Zum Feld springen', () => goToField(col)),
          startable ? button('Beginnen (auf In Bearbeitung setzen)', () => { select_!.value = 'In Bearbeitung'; select_!.dispatchEvent(new Event('change')); }, { className: 'primary' }) : null));
      info.querySelector('h3')?.setAttribute('tabindex', '-1');
    };
    const flowBox = h('details', { className: 'group', open: !folded.has(open.uuid + '/#flow') }, h('summary', {}, 'Prozessverlauf dieses Objekts (Abhängigkeiten)'), flowDiagram(data, r, showStep), info);
    flowBox.ontoggle = () => { if (flowBox.open) folded.delete(open.uuid + '/#flow'); else folded.add(open.uuid + '/#flow'); };
    // The process stays in view while the fields are scrolled; folded, a strip of all steps remains.
    const strip = flowStrip(data, r, (col) => goToField(col));
    detail.append(h('div', { className: 'detailbar toolbar', role: 'group', 'aria-label': 'Ansicht der Details' }, h('strong', {}, 'Details'),
      button('Vorheriges Objekt', () => step(-1), { id: 'object-prev', disabled: (lastOrder?.indexOf(selected) ?? -1) <= 0 }),
      button('Nächstes Objekt', () => step(1), { id: 'object-next', disabled: !lastOrder?.length || lastOrder.indexOf(selected) === lastOrder.length - 1 }),
      h('span', { className: 'muted' }, lastOrder?.includes(selected) ? `${lastOrder.indexOf(selected) + 1} von ${lastOrder.length}` : ''),
      button('Gruppen', () => setDetail('groups'), { 'aria-pressed': String(detailMode === 'groups') }),
      button('Feldliste', () => setDetail('list'), { 'aria-pressed': String(detailMode === 'list') }),
      button('Objekt löschen …', () => { askDelete([selected]); delegation.scrollIntoView({ block: 'start' }); })), h('div', { className: 'flowpin' }, flowBox, strip));
    if (detailMode === 'list') {
      // One list of all fields: edit like in the table, the state of each step beside it.
      const rows = layoutFields(data).map((item) => {
        const col = item.col, step = data.steps.find((t) => t.col === col), why = step ? missingReasons(data, r, step) : [];
        return [item.group || 'Weitere Felder', h('span', {}, data.headers[col]!, ' ', fieldTip(data, col)), gridCell(open, selected, col, () => afterSave(selected)),
          step ? pill(stepStatus(step, r[col])) : '', why.join(' · ')];
      });
      const fields = table(['Gruppe', 'Feld', 'Wert', 'Stand', 'Voraussetzung'], rows, 'Felder des Objekts');
      fields.classList.add('grid', 'fieldlist');
      gridBehaviour(fields, open, () => afterSave(selected));
      detail.append(fields);
      return;
    }
    const fold = (open_: boolean) => detail.querySelectorAll<HTMLDetailsElement>('details.group').forEach((d) => (d.open = open_));
    detail.append(h('div', { className: 'toolbar' }, button('Alle Gruppen einklappen', () => fold(false)), button('Alle Gruppen ausklappen', () => fold(true))));
    for (const item of layoutFields(data)) {
      const group = item.group || 'Weitere Felder';
      if (!groups.has(group)) {
        const grid = h('div', { className: 'two' });
        groups.set(group, grid);
        const key = open.uuid + '/' + group;
        const box = h('details', { className: 'group', open: !folded.has(key) }, h('summary', {}, group), grid);
        box.ontoggle = () => { if (box.open) folded.delete(key); else folded.add(key); };
        detail.append(box);
      }
      const col = item.col, step = data.steps.find((t) => t.col === col), kind = step ? kindOf(step) : 'text', value = r[col]!;
      const input = makeEditor(data, r, col, true);
      const id = 'field-' + col, errorId = id + '-error';
      const error = h('div', { id: errorId, className: 'error', role: 'alert' });
      input.id = id;
      input.disabled = col === data.id;
      input.setAttribute('aria-describedby', errorId);
      input.onchange = async () => {
        const next = step ? canonical(kind, entered(input)) : entered(input);
        status('Speichern …');
        try {
          const result = await pt['setValue']!(open.uuid, selected, col, next);
          open.revision = result.revision;
          r[col] = next;
          // V2: the service may normalize the value and recompute formula fields.
          if (result.row) result.row.forEach((v: string, i: number) => { r[i] = v; });
          status('✓ Gespeichert (Revision ' + result.revision + ')');
          draw();
          drawDetail();
          document.getElementById(id)?.focus();
        } catch (e) {
          error.textContent = (e as Error).message;
          input.setAttribute('aria-invalid', 'true');
          input.value = makeEditor(data, r, col, true).value;
          status('⚠ Nicht gespeichert');
        }
      };
      const notes: (Node | null)[] = [];
      if (step) {
        const missing = missingReasons(data, r, step);
        notes.push(h('div', {}, pill(stepStatus(step, value)), ' ', h('span', { className: 'muted' }, step.required ? 'Pflichtfeld' : 'Optional')));
        if (missing.length) notes.push(h('div', { className: 'muted' }, 'Voraussetzung: ' + missing.join(' · '), ' ', tip('blocked')));
        const label = (col: number) => data.headers[col] + ' (' + { done: 'erledigt', active: 'in Arbeit', blocked: 'gesperrt', open: 'offen' }[stepState(data, r, col)] + ')';
        const next = data.steps.filter((o) => o.deps.includes(col)).map((o) => data.headers[o.col]!);
        if (step.deps.length) notes.push(h('div', { className: 'muted dep' }, 'Braucht: ' + step.deps.map(label).join(' · ')));
        if (next.length) notes.push(h('div', { className: 'muted dep' }, 'Danach: ' + next.join(' · ')));
        if (kind !== 'status' && value && !validValue(kind, value)) notes.push(h('div', { className: 'error' }, 'Importierter Wert: ' + value + ' – bitte korrigieren.'));
      }
      groups.get(group)!.append(h('div', { className: item.width === 'wide' ? 'wide' : '' },
        h('div', { className: 'labelled' }, h('label', { className: 'field', htmlFor: id }, data.headers[col]!), fieldTip(data, col)), input, error, ...notes.filter(Boolean) as Node[],
        h('small', { className: 'muted' }, 'Excel ' + excelPosition(data, col))));
      input.style.width = '100%';
    }
  };
  search.oninput = states.onchange = () => { shown = STEP; draw(); };
  // Enter opens the first hit: type an object ID, press Enter.
  search.onkeydown = (e) => {
    if (e.key !== 'Enter') return;
    const first = data.rows.findIndex((r) => r.join(' ').toLowerCase().includes(search.value.toLowerCase()));
    if (first >= 0) { selected = first; draw(); drawDetail(); document.getElementById('field-' + data.id)?.scrollIntoView({ block: 'nearest' }); }
  };
  const autoId = !!data.defs?.fields.find((f) => f.col === data.id)?.counter;
  const newId = h('input', { type: 'text', ...(autoId ? { placeholder: 'leer lassen: nächste Nummer' } : {}) }), newLabel = h('input', { type: 'text' });
  const add = async () => {
    if (await atField(newId, async () => {
      await pt['addObject']!(open.uuid, open.revision, newId.value, newLabel.value);
      selected = data.rows.length;
      query = filter = '';
      await reload();
    })) status('✓ Objekt angelegt');
  };
  // The list folds like the input groups; the choice is remembered per project while the app runs.
  const listBox = h('details', { className: 'group', id: 'list-box', open: !folded.has(open.uuid + '/#list') }, h('summary', {}, 'Objektliste'), list);
  listBox.ontoggle = () => { if (listBox.open) folded.delete(open.uuid + '/#list'); else folded.add(open.uuid + '/#list'); };
  const setMode = (next: 'form' | 'table' | 'cards') => {
    mode = next;
    try { localStorage.setItem(modeKey(open.uuid), next); } catch { /* not remembered */ }
    columns = loadColumns(open.uuid, data, mode);
    modeBar.querySelectorAll<HTMLElement>('button[data-mode]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset['mode'] === mode)));
    drawColumns();
    draw();
  };
  const modeBar = h('div', { className: 'toolbar', role: 'group', 'aria-label': 'Ansicht der Objekte' }, h('strong', {}, 'Ansicht'),
    button('Formular', () => setMode('form'), { 'aria-pressed': String(mode === 'form'), 'data-mode': 'form' }),
    button('Tabelle', () => setMode('table'), { 'aria-pressed': String(mode === 'table'), 'data-mode': 'table' }),
    button('Karten', () => setMode('cards'), { 'aria-pressed': String(mode === 'cards'), 'data-mode': 'cards' }), tip('gridmode'));
  root.append(h('section', {}, h('div', { className: 'toolbar' }, field('Objekt suchen', search), field('Statusfilter', states),
    tipped('Neue Objekt-ID', newId, 'objectid'), tipped('Anzeigename', newLabel, 'label'), button('+ Objekt', add))),
    data.help?.intro ? h('details', {}, h('summary', {}, 'Über dieses Projekt'), h('p', { className: 'pre' }, data.help.intro)) : '',
    isSimple() ? '' : h('div', { className: 'toolbar' }, button('Hilfetexte zu den Feldern bearbeiten …', editExplanations), tip('projecthelp')), modeBar, options, delegation, bulk, listBox, detail);
  drawFilters();
  drawColumns();
  draw();
  drawDetail();
}
