import { STATUS } from '../domain/model.js';
import { metrics, missingReasons, overdueSteps, canChange, satisfied, violations } from '../domain/rules.js';
import { excelPosition, layoutFields } from '../domain/schema-ops.js';
import { canonical, dateKey, kindOf, numberValue, stepStatus, validValue } from '../domain/values.js';
import { pt, reload, run, state, status } from './context.js';
import { atField, button, field, h, pill, select, table } from './dom.js';
import { delegationPanel, returnPanel } from './view-delegate.js';
import { editExplanations } from './view-template.js';
import { flowDiagram, stepState } from './view-flow.js';
import { fieldTip, tip, tipped } from './help.js';

let selected = 0;
let query = '';
let filter = '';
let lastProject = '';
const marked = new Set<number>();
/** Input groups the user has folded away; kept while the app runs, per project and group name. */
const folded = new Set<string>();
/** How many rows of a long list are shown; grows in steps. */
let shown = 100;
const STEP = 100;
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
  if (lastProject !== open.uuid) { selected = 0; query = ''; filter = ''; marked.clear(); shown = STEP; lastProject = open.uuid; }
  const search = h('input', { type: 'search', id: 'search', value: query });
  const states = select(STATES.map((s) => [s, s || 'Alle Status']), filter);
  const list = h('div'), delegation = h('div'), detail = h('section', { 'aria-label': 'Objektdetails' });
  const draw = () => {
    query = search.value;
    filter = states.value;
    if (!query && !filter && data.rows.length <= STEP) shown = STEP;
    const rows = data.rows.map((r, i) => ({ r, i, m: metrics(data, r) }))
      .filter(({ r, m }) => (!query || r.join(' ').toLowerCase().includes(query.toLowerCase())) && (!filter || m.status === filter));
    list.replaceChildren(h('p', { role: 'status' }, `${rows.length} von ${data.rows.length} Objekten` + (rows.length > shown ? ` (die ersten ${shown} angezeigt)` : '')),
      h('div', { className: 'toolbar' },
        button('Alle angezeigten auswählen', () => { rows.forEach(({ i }) => marked.add(i)); draw(); }),
        button('Auswahl aufheben', () => { marked.clear(); draw(); }),
        button('Ausgewählte delegieren (' + marked.size + ') …', () => delegationPanel(delegation, [...marked].sort((a, b) => a - b)), { disabled: !marked.size, id: 'delegate' }),
        button('Delegation zurücklesen …', () => returnPanel(delegation)),
        tip('delegate')),
      table(['Wahl', 'Objekt-ID', 'Name', 'Fortschritt', 'Status'], rows.slice(0, shown).map(({ r, i, m }) => [
        h('input', { type: 'checkbox', checked: marked.has(i), 'aria-label': (r[data.id] ?? '') + ' zum Delegieren auswählen', onchange: (e: Event) => {
          if ((e.target as HTMLInputElement).checked) marked.add(i); else marked.delete(i);
          const go = document.getElementById('delegate') as HTMLButtonElement;
          go.disabled = !marked.size;
          go.textContent = 'Ausgewählte delegieren (' + marked.size + ') …';
        } }),
        button(r[data.id]!, () => { selected = i; draw(); drawDetail(); }, { 'aria-pressed': String(i === selected) }),
        data.label === data.id ? '' : r[data.label] ?? '', m.progress + ' %', pill(m.status)]), 'Objektliste'),
      rows.length > shown ? h('div', { className: 'toolbar' },
        button('Weitere ' + Math.min(STEP, rows.length - shown) + ' anzeigen', () => { shown += STEP; draw(); }),
        button('Alle ' + rows.length + ' anzeigen', () => { shown = rows.length; draw(); })) : '');
    list.querySelector('.scroll')?.classList.add('objects');
  };
  const drawDetail = () => {
    const r = data.rows[selected];
    if (!r) return detail.replaceChildren(h('p', {}, 'Objekt auswählen oder anlegen.'));
    const m = metrics(data, r);
    detail.replaceChildren(h('h2', {}, r[data.label] || r[data.id]!), h('p', {}, 'Objekt-ID: ' + r[data.id] + ' · ' + m.progress + ' % Pflichtfortschritt · ', pill(m.status)));
    const groups = new Map<string, HTMLElement>();
    const flowBox = h('details', { className: 'group', open: !folded.has(open.uuid + '/#flow') }, h('summary', {}, 'Prozessverlauf dieses Objekts (Abhängigkeiten)'), flowDiagram(data, r));
    flowBox.ontoggle = () => { if (flowBox.open) folded.delete(open.uuid + '/#flow'); else folded.add(open.uuid + '/#flow'); };
    detail.append(flowBox);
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
      let input: HTMLInputElement | HTMLSelectElement;
      if (step && kind === 'status') {
        input = select([...new Set([...STATUS, value])].map((v) => [v, v]), value);
        for (const o of (input as HTMLSelectElement).options) o.disabled = o.value !== value && !canChange(data, r, col, o.value);
      } else if (kind === 'yesno' || kind === 'approval') input = select([...new Set(['', 'Ja', 'Nein', value])].map((v) => [v, v || '– auswählen –']), value);
      else {
        input = h('input', { type: step && (kind === 'date' || kind === 'number') ? kind : 'text' });
        if (kind === 'number') { (input as HTMLInputElement).step = 'any'; input.value = Number.isFinite(numberValue(value)) ? String(numberValue(value)) : ''; }
        else input.value = step && kind === 'date' ? dateKey(value) || '' : value;
      }
      const id = 'field-' + col, errorId = id + '-error';
      const error = h('div', { id: errorId, className: 'error', role: 'alert' });
      input.id = id;
      input.disabled = col === data.id;
      input.setAttribute('aria-describedby', errorId);
      input.onchange = async () => {
        const next = step ? canonical(kind, input.value) : input.value;
        status('Speichern …');
        try {
          const result = await pt['setValue']!(open.uuid, selected, col, next);
          open.revision = result.revision;
          r[col] = next;
          status('✓ Gespeichert (Revision ' + result.revision + ')');
          draw();
          drawDetail();
          document.getElementById(id)?.focus();
        } catch (e) {
          error.textContent = (e as Error).message;
          input.setAttribute('aria-invalid', 'true');
          input.value = kind === 'date' ? dateKey(value) || '' : value;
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
  const newId = h('input', { type: 'text' }), newLabel = h('input', { type: 'text' });
  const add = async () => {
    if (await atField(newId, async () => {
      await pt['addObject']!(open.uuid, open.revision, newId.value, newLabel.value);
      selected = data.rows.length;
      query = filter = '';
      await reload();
    })) status('✓ Objekt angelegt');
  };
  root.append(h('section', {}, h('div', { className: 'toolbar' }, field('Objekt suchen', search), field('Statusfilter', states),
    tipped('Neue Objekt-ID', newId, 'objectid'), tipped('Anzeigename', newLabel, 'label'), button('+ Objekt', add))),
    data.help?.intro ? h('details', {}, h('summary', {}, 'Über dieses Projekt'), h('p', { className: 'pre' }, data.help.intro)) : '',
    h('div', { className: 'toolbar' }, button('Hilfetexte zu den Feldern bearbeiten …', editExplanations), tip('projecthelp')), delegation, list, detail);
  draw();
  drawDetail();
}
