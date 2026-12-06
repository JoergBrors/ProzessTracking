import { KINDS, OPS, type Gate, type Kind, type Op, type Step } from '../domain/model.js';
import { excelPosition, layoutFields } from '../domain/schema-ops.js';
import { validate } from '../domain/validate.js';
import { kindOf } from '../domain/values.js';
import { pt, reload, run, state, status } from './context.js';
import { atField, button, field, h, select, table } from './dom.js';
import { fieldGuide } from '../domain/guide.js';
import { tip, tipped } from './help.js';
import { dependencyTable, flowDiagram } from './view-flow.js';
import { KIND_LABELS, OP_LABELS } from './labels.js';

export function templateView(root: HTMLElement) {
  const open = state.open!, { data } = open;
  root.append(h('section', { id: 'dependencies' }, h('h2', {}, 'Abhängigkeiten im Überblick ', tip('deps')),
    h('p', { className: 'muted' }, 'Von links nach rechts: Was zuerst erledigt sein muss, steht links. Ändern können Sie die Abhängigkeiten unten bei jedem Schritt unter „Vorgänger“.'),
    flowDiagram(data), h('details', {}, h('summary', {}, 'Als Tabelle'), dependencyTable(data))));
  explanations(root);
  const columns = (exclude = -1): [number, string][] => data.headers.flatMap((n, i) => (i === exclude ? [] : [[i, n] as [number, string]]));

  const names = data.headers.map((n, i) => h('input', { type: 'text', value: n, 'aria-label': 'Fachlicher Name für ' + n + ' (Excel ' + excelPosition(data, i) + ')' }));
  const newColumn = h('input', { type: 'text' }), newRole = select([['data', 'Stammdatum'], ['step', 'Prozessschritt']], 'data');
  root.append(h('section', {}, h('h2', {}, 'Feldnamen und Spalten'),
    h('div', { className: 'grid' }, ...names.map((input, i) => field('Excel ' + excelPosition(data, i), input))),
    h('p', { className: 'muted' }, 'Excel-Spaltenposition ', tip('position')),
    h('div', { className: 'toolbar' },
      button('Namen speichern', async () => {
        // Point at the first empty or duplicate name.
        const seen = new Set<string>();
        const bad = names.find((n) => { const key = n.value.trim().toLocaleLowerCase('de-DE'); const wrong = !key || seen.has(key); seen.add(key); return wrong; });
        names.forEach((n) => n.removeAttribute('aria-invalid'));
        if (await atField(bad ?? names[0]!, async () => { await pt['renameFields']!(open.uuid, open.revision, names.map((n) => n.value)); await reload(); })) status('✓ Feldnamen gespeichert');
      }),
      field('Neue Spalte', newColumn), field('Funktion', newRole),
      button('+ Spalte', async () => {
        if (await atField(newColumn, async () => { await pt['addColumn']!(open.uuid, open.revision, newColumn.value, newRole.value); await reload(); })) status('✓ Spalte ergänzt');
      }))));

  const readers: (() => Step)[] = [];
  const cards = data.steps.map((t) => {
    const title = data.headers[t.col]!;
    const required = h('input', { type: 'checkbox', checked: t.required });
    const kind = select(KINDS.map((k) => [k, KIND_LABELS[k]]), kindOf(t));
    const deps = data.steps.filter((x) => x.col !== t.col).map((x) => ({ col: x.col, box: h('input', { type: 'checkbox', checked: t.deps.includes(x.col) }) }));
    const gates = h('div');
    const gateReaders = new Set<() => Gate>();
    const addGate = (g: Partial<Gate> = {}) => {
      const source = select(columns(t.col), g.source ?? columns(t.col)[0]?.[0]);
      const op = select(OPS.map((o) => [o, OP_LABELS[o]]), g.op ?? 'filled');
      const expected = h('input', { type: 'text', value: g.expected ?? '' });
      const compare = select(columns(), g.compare ?? t.col);
      const when = select([['', 'Immer'], ...columns()], g.whenDate ?? '');
      const days = h('input', { type: 'number', min: '0', max: '3650', value: String(g.days ?? 2) });
      const read = (): Gate => ({ source: Number(source.value), op: op.value as Op, expected: expected.value, compare: Number(compare.value),
        whenDate: when.value === '' ? null : Number(when.value), days: days.value.trim() === '' ? null : Number(days.value) });
      gateReaders.add(read);
      const row = h('div', { className: 'card' }, h('div', { className: 'grid' }, field('Voraussetzung aus Feld', source), field('Prüfung', op), field('Vergleichswert', expected),
        tipped('Vergleichsdatum', compare, 'compare'), tipped('Nur wenn Datum nahe ist', when, 'deadline'), field('Kalendertage vorher', days)),
        button('Regel entfernen', () => { gateReaders.delete(read); row.remove(); }));
      gates.append(row);
    };
    (t.gates ?? []).forEach(addGate);
    readers.push(() => ({ col: t.col, kind: kind.value as Kind, required: required.checked, deps: deps.filter((d) => d.box.checked).map((d) => d.col), gates: [...gateReaders].map((r) => r()) }));
    return h('fieldset', {}, h('legend', {}, title), h('div', { className: 'toolbar' }, field('Eingabetyp', kind), h('label', { className: 'check' }, required, 'Pflicht für Abschluss')),
      h('details', {}, h('summary', {}, `Vorgänger (${t.deps.length})`), ...deps.map((d) => h('div', {}, h('label', { className: 'check' }, d.box, data.headers[d.col]!)))),
      h('details', {}, h('summary', {}, `Wert- und Fristregeln (${t.gates?.length ?? 0})`), gates, button('+ Voraussetzung', () => addGate())));
  });
  const save = () => run(async () => {
    const steps = readers.map((r) => r());
    // Validate each rule card on its own first so the message appears at the step concerned.
    document.querySelectorAll('.step-error').forEach((n) => n.remove());
    for (const [i, step] of steps.entries()) {
      try {
        validate({ ...data, steps: data.steps.map((t) => (t.col === step.col ? step : { ...t, deps: [], gates: [] })) });
      } catch (e) {
        cards[i]!.prepend(h('div', { className: 'error step-error', role: 'alert' }, (e as Error).message));
        cards[i]!.scrollIntoView();
      }
    }
    let result = await pt['saveRules']!(open.uuid, open.revision, steps, false);
    if (!result.saved) {
      const warning = (result.conflicts ? result.conflicts + ' Regelverletzungen in vorhandenen Daten. ' : '') + (result.cycle ? 'Fristregeln können sich gegenseitig sperren. ' : '');
      if (!confirm(warning + 'Regeln trotzdem übernehmen?')) return;
      result = await pt['saveRules']!(open.uuid, open.revision, steps, true);
    }
    await reload();
  }, '✓ Regeln gespeichert');
  root.append(h('section', {}, h('h2', {}, 'Prozessschritte und Regeln'),
    h('p', { className: 'terms' }, 'Begriffe: ', ...([['Datentyp', 'kind'], ['Pflichtschritt', 'required'], ['Vorgänger', 'deps'], ['Wertregel', 'gate'], ['Terminregel', 'deadline']] as const)
      .map(([label, key]) => h('span', {}, label, ' ', tip(key)))), ...cards, button('Regeln speichern', save, { className: 'primary' })));
}

/** Opens the template view with the help texts unfolded. */
export async function editExplanations() {
  state.view = 3;
  await state.render();
  const details = document.querySelector<HTMLDetailsElement>('#explanations details')!;
  details.open = true;
  details.scrollIntoView();
  details.querySelector('textarea')!.focus();
}

/** The project's own explanations: shown beside the fields and printed on the cover sheet of delegations. */
function explanations(root: HTMLElement) {
  const open = state.open!, { data } = open;
  const intro = h('textarea', { rows: 4, maxLength: 8000, value: data.help?.intro ?? '' });
  const fields = data.headers.map((name, col) => {
    const g = fieldGuide(data, col);
    const text = h('textarea', { rows: 2, maxLength: 4000, value: g.own });
    const values = h('textarea', { rows: 2, maxLength: 4000, value: g.meanings });
    const card = h('fieldset', {}, h('legend', {}, name),
      h('div', { className: 'two' }, field('Erklärung zu ' + name, text), field('Bedeutung der Werte von ' + name, values)),
      g.requirements.length ? h('p', { className: 'muted' }, 'Aus den Regeln: ' + g.requirements.join(' · ')) : null);
    return { card, read: () => ({ col, text: text.value, values: values.value }) };
  });
  root.append(h('section', { id: 'explanations' }, h('h2', {}, 'Erklärungen zum Projekt ', tip('projecthelp')),
    h('details', {}, h('summary', {}, 'Eigene Hilfetexte bearbeiten'),
      field('Über dieses Projekt: Ziel und Zusammenhänge', intro), ...fields.map((f) => f.card),
      button('Erklärungen speichern', () => run(async () => {
        await pt['setHelp']!(open.uuid, open.revision, { intro: intro.value, fields: fields.map((f) => f.read()) });
        await reload();
      }, '✓ Erklärungen gespeichert'), { className: 'primary' }))));
}

export function layoutView(root: HTMLElement) {
  const open = state.open!, { data } = open;
  const items = layoutFields(data);
  const save = (layout: unknown, focus?: string) => run(async () => {
    await pt['setLayout']!(open.uuid, open.revision, layout);
    await reload();
    if (focus) document.querySelector<HTMLElement>(`[aria-label="${CSS.escape(focus)}"]:not(:disabled)`)?.focus();
  }, '✓ Layout gespeichert');
  const rows = items.map((item, i) => {
    const name = data.headers[item.col]!;
    const group = h('input', { type: 'text', maxLength: 80, value: item.group, 'aria-label': 'Gruppe für ' + name });
    group.onchange = () => { item.group = group.value.trim() || 'Weitere Felder'; void save(items); };
    const width = select([['half', 'Halbe Breite'], ['wide', 'Ganze Breite']], item.width, { 'aria-label': 'Breite für ' + name });
    width.onchange = () => { item.width = width.value as 'half' | 'wide'; void save(items); };
    const move = (delta: number, label: string) => button(delta < 0 ? '↑' : '↓', () => {
      const next = items.slice();
      [next[i], next[i + delta]] = [next[i + delta]!, next[i]!];
      return save(next, name + ' ' + label);
    }, { 'aria-label': name + ' ' + label, disabled: i + delta < 0 || i + delta >= items.length });
    return [h('span', {}, name, h('br'), h('small', { className: 'muted' }, 'Excel ' + excelPosition(data, item.col))), group, width, h('span', {}, move(-1, 'nach oben'), ' ', move(1, 'nach unten'))];
  });
  root.append(h('section', {}, h('p', {}, 'Nur die Darstellung wird geändert. Excel-Spalten, Werte und Regeln bleiben unverändert. ', tip('layout')),
    table(['Feld', 'Gruppe', 'Breite', 'Reihenfolge'], rows, 'Eingabelayout'),
    button('Standardlayout wiederherstellen', () => { if (confirm('Individuelles Layout zurücksetzen?')) return save(null); })));
}
