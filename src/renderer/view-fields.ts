// "Felddefinitionen": types, lists, patterns, number ranges and formulas of the open project (V2).
import { convertValues } from '../domain/v2/kinds.js';
import { FIELD_TYPES } from '../domain/v2/contract.js';
import { evalFormula } from '../domain/v2/formula.js';
import { definitionImpact, renameEntries, emptyDefinitions, exprFromNames, MASTER_DATA_KINDS, exprToNames, type CounterDef, type Definitions, type FieldDef, type RegexDef } from '../domain/v2/definitions.js';
import { newCounter } from '../domain/v2/numbering.js';
import type { ListEntry } from '../domain/v2/lists.js';
import { pt, reload, run, state, status } from './context.js';
import { button, field, h, select } from './dom.js';
import { tip } from './help.js';

const NONE = '';
const uid = (prefix: string) => prefix + '-' + Math.random().toString(36).slice(2, 8);
const AUTO = 'Auto-ID', FORMULA = 'Formel';
const LIST_TYPES = ['Einzelauswahl', 'Mehrfachauswahl', 'Status', 'Referenz'];

export function fieldsView(root: HTMLElement) {
  const open = state.open!, { data } = open;
  const defs: Definitions = structuredClone(data.defs ?? emptyDefinitions());
  const headers = data.headers;

  root.append(h('p', { className: 'muted' }, 'Hier legen Sie fest, was in einem Feld stehen darf: Typ, Auswahlliste, Muster, Nummernkreis oder Formel. Felder ohne Eintrag verhalten sich wie bisher. ', tip('fielddefs')));

  const fieldBox = h('div');
  root.append(h('section', { id: 'field-definitions' }, h('h2', {}, 'Felder'), fieldBox));

  // ---- lists
  const listBox = h('div');
  const drawLists = () => {
    listBox.replaceChildren(...defs.lists.map((l, li) => {
      const rows = defs.entries.filter((e) => e.list === l.id);
      const others = defs.entries.filter((e) => e.list !== l.id).map((e): [string, string] => [e.id, `${defs.lists.find((x) => x.id === e.list)?.name}: ${e.display}`]);
      return h('fieldset', {}, h('legend', {}, 'Liste: ' + l.name),
        h('div', { className: 'toolbar' },
          field('Art der Stammdaten', select([[NONE, '– eigene Liste –'], ...MASTER_DATA_KINDS.map((k): [string, string] => [k, k])], l.kind ?? NONE, { 'aria-label': 'Art der Stammdaten von ' + l.name, onchange: (e: Event) => { const v = (e.target as HTMLSelectElement).value; if (v) l.kind = v; else delete l.kind; } })),
          field('Name der Liste', h('input', { type: 'text', value: l.name, 'aria-label': 'Name der Liste ' + l.name, onchange: (e: Event) => { l.name = (e.target as HTMLInputElement).value; } })),
          button('Liste entfernen', () => { defs.lists.splice(li, 1); defs.entries = defs.entries.filter((e) => e.list !== l.id); defs.fields.forEach((f) => { if (f.list === l.id) delete f.list; }); drawLists(); drawFields(); })),
        ...rows.map((e) => h('div', { className: 'toolbar' },
          h('input', { type: 'text', value: e.display, 'aria-label': 'Eintrag in ' + l.name, onchange: (ev: Event) => { e.display = (ev.target as HTMLInputElement).value; } }),
          field('Obergruppe', select([[NONE, '– keine –'], ...others], e.parent ?? NONE, { 'aria-label': 'Obergruppe von ' + e.display, onchange: (ev: Event) => { const v = (ev.target as HTMLSelectElement).value; if (v) e.parent = v; else delete e.parent; } })),
          h('label', { className: 'check' }, h('input', { type: 'checkbox', checked: e.active, onchange: (ev: Event) => { e.active = (ev.target as HTMLInputElement).checked; } }), 'aktiv'),
          button('Eintrag entfernen', () => { defs.entries = defs.entries.filter((x) => x !== e); drawLists(); }, { 'aria-label': 'Eintrag entfernen: ' + e.display }))),
        button('+ Eintrag', () => { defs.entries.push({ id: uid('E'), list: l.id, display: 'Neuer Eintrag ' + (rows.length + 1), active: true } as ListEntry); drawLists(); }));
    }));
  };
  root.append(h('section', {}, h('h2', {}, 'Auswahllisten und Stammdaten ', tip('masterdata')), listBox, button('+ Liste', () => { defs.lists.push({ id: uid('L'), name: 'Neue Liste ' + (defs.lists.length + 1) }); drawLists(); drawFields(); })));

  // ---- patterns
  const regexBox = h('div');
  const drawRegex = () => {
    regexBox.replaceChildren(...defs.regexes.map((r, i) => h('div', { className: 'toolbar' },
      field('Muster', h('input', { type: 'text', value: r.pattern, 'aria-label': 'Muster ' + (i + 1), onchange: (e: Event) => { r.pattern = (e.target as HTMLInputElement).value; } })),
      field('Meldung bei Fehler', h('input', { type: 'text', value: r.error, 'aria-label': 'Fehlermeldung zu Muster ' + (i + 1), onchange: (e: Event) => { r.error = (e.target as HTMLInputElement).value; } })),
      button('Muster entfernen', () => { defs.regexes.splice(i, 1); defs.fields.forEach((f) => { if (f.regex === r.id) delete f.regex; }); drawRegex(); drawFields(); }, { 'aria-label': 'Muster entfernen ' + (i + 1) }))));
  };
  root.append(h('section', {}, h('h2', {}, 'Muster für Eingaben'),
    h('p', { className: 'muted' }, 'Ein Muster ist ein regulärer Ausdruck, zum Beispiel ^AP-[0-9]{4}$. Zu komplexe Muster werden abgelehnt.'), regexBox,
    button('+ Muster', () => { defs.regexes.push({ id: uid('RX'), pattern: '^.+$', error: 'Ungültiger Wert' } as RegexDef); drawRegex(); drawFields(); })));

  // ---- number ranges
  const counterBox = h('div');
  const drawCounters = () => {
    counterBox.replaceChildren(...defs.counters.map((c, i) => h('fieldset', {}, h('legend', {}, 'Nummernkreis: ' + c.name),
      h('div', { className: 'toolbar' },
        field('Name', h('input', { type: 'text', value: c.name, 'aria-label': 'Name des Nummernkreises ' + (i + 1), onchange: (e: Event) => { c.name = (e.target as HTMLInputElement).value; } })),
        field('Schema', h('input', { type: 'text', value: c.schema, 'aria-label': 'Schema des Nummernkreises ' + (i + 1), onchange: (e: Event) => { c.schema = (e.target as HTMLInputElement).value; } })),
        field('Start', h('input', { type: 'number', min: '0', value: String(c.start), 'aria-label': 'Start des Nummernkreises ' + (i + 1), onchange: (e: Event) => { c.start = Number((e.target as HTMLInputElement).value); } })),
        field('Schritt', h('input', { type: 'number', min: '1', value: String(c.step), 'aria-label': 'Schritt des Nummernkreises ' + (i + 1), onchange: (e: Event) => { c.step = Number((e.target as HTMLInputElement).value); } })),
        field('Neu beginnen', select([['Nie', 'Nie'], ['Jährlich', 'Jedes Jahr']], c.reset, { 'aria-label': 'Neu beginnen bei Nummernkreis ' + (i + 1), onchange: (e: Event) => { c.reset = (e.target as HTMLSelectElement).value as CounterDef['reset']; } })),
        h('span', { className: 'muted' }, 'Zuletzt vergeben: ' + (c.last < c.start ? 'noch nichts' : c.last)),
        button('Nummernkreis entfernen', () => { defs.counters.splice(i, 1); defs.fields.forEach((f) => { if (f.counter === c.id) delete f.counter; }); drawCounters(); drawFields(); }, { 'aria-label': 'Nummernkreis entfernen ' + (i + 1) })))));
  };
  root.append(h('section', {}, h('h2', {}, 'Nummernkreise'),
    h('p', { className: 'muted' }, 'Schema zum Beispiel AP-{YYYY}-{SEQ:4}: Jahr und eine vierstellige laufende Nummer. Vergebene Nummern werden nie wieder verwendet. ', tip('counters')), counterBox,
    button('+ Nummernkreis', () => { defs.counters.push({ id: uid('NK'), name: 'Neuer Nummernkreis ' + (defs.counters.length + 1), ...newCounter('NR-{SEQ:4}') }); drawCounters(); drawFields(); })));

  // ---- field table
  const defOf = (col: number): FieldDef | undefined => defs.fields.find((f) => f.col === col);
  const drawFields = () => {
    const rows = headers.map((name, col) => {
      const d = defOf(col);
      const set = (change: (f: FieldDef) => void, redraw = false) => {
        let f = defOf(col);
        if (!f) { f = { col, type: 'Text' }; defs.fields.push(f); }
        change(f);
        if (redraw) drawFields();
      };
      const type = select([[NONE, '– wie bisher –'], ...FIELD_TYPES.map((t): [string, string] => [t, t])], d?.type ?? NONE, { 'aria-label': 'Typ für ' + name,
        onchange: (e: Event) => { const v = (e.target as HTMLSelectElement).value; if (!v) defs.fields = defs.fields.filter((f) => f.col !== col); else set((f) => { f.type = v; }, true); } });
      const cells: (Node | string)[] = [name, type];
      if (!d) return h('div', { className: 'card' }, h('div', { className: 'grid' }, h('strong', {}, name), field('Typ', type)));
      const parts: HTMLElement[] = [h('strong', {}, name), field('Typ', type),
        h('label', { className: 'check' }, h('input', { type: 'checkbox', checked: !!d.mandatory, 'aria-label': 'Pflichtfeld: ' + name, onchange: (e: Event) => set((f) => { if ((e.target as HTMLInputElement).checked) f.mandatory = true; else delete f.mandatory; }) }), 'Pflichtfeld'),
        field('Standardwert', h('input', { type: 'text', value: d.default ?? '', 'aria-label': 'Standardwert für ' + name, onchange: (e: Event) => set((f) => { const v = (e.target as HTMLInputElement).value; if (v) f.default = v; else delete f.default; }) }))];
      if (LIST_TYPES.includes(d.type)) {
        parts.push(field('Liste', select([[NONE, '– wählen –'], ...defs.lists.map((l): [string, string] => [l.id, l.name])], d.list ?? NONE, { 'aria-label': 'Liste für ' + name, onchange: (e: Event) => set((f) => { const v = (e.target as HTMLSelectElement).value; if (v) f.list = v; else delete f.list; }) })));
        parts.push(field('Hängt ab von Feld', select([[NONE, '– keinem –'], ...headers.flatMap((n, i): [string, string][] => (i === col ? [] : [[String(i), n]]))], d.parent ?? NONE, { 'aria-label': 'Abhängig von Feld für ' + name, onchange: (e: Event) => set((f) => { const v = (e.target as HTMLSelectElement).value; if (v) f.parent = Number(v); else delete f.parent; }) })));
      }
      parts.push(field('Muster', select([[NONE, '– keines –'], ...defs.regexes.map((r, i): [string, string] => [r.id, `${i + 1}: ${r.pattern}`])], d.regex ?? NONE, { 'aria-label': 'Muster für ' + name, onchange: (e: Event) => set((f) => { const v = (e.target as HTMLSelectElement).value; if (v) f.regex = v; else delete f.regex; }) })));
      if (d.type === AUTO) parts.push(field('Nummernkreis', select([[NONE, '– keiner –'], ...defs.counters.map((c): [string, string] => [c.id, c.name])], d.counter ?? NONE, { 'aria-label': 'Nummernkreis für ' + name, onchange: (e: Event) => set((f) => { const v = (e.target as HTMLSelectElement).value; if (v) f.counter = v; else delete f.counter; }) })));
      if (d.type === FORMULA) {
        const current = defs.formulas.find((x) => x.col === col);
        parts.push(field('Formel, z. B. [Budget] - [Ist]', h('input', { type: 'text', value: current ? exprToNames(current.expr, headers) : '', 'aria-label': 'Formel für ' + name,
          onchange: (e: Event) => {
            const text = (e.target as HTMLInputElement).value.trim();
            const others = defs.formulas.filter((x) => x.col !== col);
            if (!text) defs.formulas = others;
            // the former formula stays until the new one is readable
            else { try { const expr = exprFromNames(text, headers); const problem = evalFormula(expr, () => 1); if (typeof problem === 'string' && problem !== 'Division durch null') throw Error(problem); defs.formulas = [...others, { id: 'FX-' + col, col, expr }]; (e.target as HTMLElement).removeAttribute('aria-invalid'); } catch (err) { (e.target as HTMLElement).setAttribute('aria-invalid', 'true'); status('⚠ ' + (err as Error).message); } }
          } })));
      }
      void cells;
      return h('div', { className: 'card' }, h('div', { className: 'grid' }, ...parts));
    });
    fieldBox.replaceChildren(...rows);
  };
  drawLists(); drawRegex(); drawCounters(); drawFields();

  root.append(h('div', { className: 'toolbar' },
    button('Felddefinitionen speichern', () => run(async () => {
      const moved = renameEntries(data.defs, defs, data.rows);
      const typed = convertValues(data.defs, moved.defs, moved.rows, data.id);
      const hit = definitionImpact(moved.defs, headers, typed.rows, data.id, data.defs);
      const changed = new Set(headers.filter((_, c) => JSON.stringify(data.defs?.fields.find((f) => f.col === c)) !== JSON.stringify(defs.fields.find((f) => f.col === c))));
      const pending = (data.issued ?? []).filter((i) => i.status !== 'revoked' && (i.status as string) !== 'closed' && i.columns.some((n) => changed.has(n))).length;
      if ((hit.length || pending) && !confirm([hit.length ? `${hit.length} vorhandene Werte passen nicht zu den neuen Felddefinitionen, zum Beispiel:\n${hit.slice(0, 5).map((x) => x.object + ' – ' + x.error).join('\n')}` : '', pending ? `${pending} offene Delegation(en) enthalten geänderte Felder; ihre Rückgaben werden nach den neuen Regeln geprüft.` : '', typed.converted ? `${typed.converted} eindeutig lesbare Werte werden in die neue Schreibweise umgewandelt, alle anderen bleiben unverändert. Trotzdem speichern?` : 'Die Werte bleiben unverändert. Trotzdem speichern?'].filter(Boolean).join('\n\n'))) return;
      await pt['setDefinitions']!(open.uuid, open.revision, defs.fields.length || defs.lists.length || defs.regexes.length || defs.counters.length || defs.formulas.length ? defs : null);
      await reload();
    }, '✓ Felddefinitionen gespeichert'), { className: 'primary' }),
    button('Alle Felddefinitionen entfernen', () => run(async () => {
      if (!confirm('Alle Felddefinitionen dieses Projekts entfernen? Die Werte bleiben erhalten.')) return;
      await pt['setDefinitions']!(open.uuid, open.revision, null);
      await reload();
    }, '✓ Felddefinitionen entfernt'))));
}
