// Card view: one card per object with the next step and large buttons. Made for small screens and touch.
import { cardFields } from '../domain/entry.js';
import { nextStep } from '../domain/graph.js';
import { canChange } from '../domain/rules.js';
import { dateKey, kindOf, todayKey } from '../domain/values.js';
import { showError, status, type Open } from './context.js';
import { button, h, pill } from './dom.js';
import { shownValue } from '../domain/filter.js';
import { saveCell } from './view-grid.js';

export interface CardContext {
  open: Open;
  rows: { r: string[]; i: number; m: { progress: number; status: string } }[];
  marked: Set<number>;
  selected: number;
  mark: (row: number, on: boolean) => void;
  /** Open the form for this object, optionally at one field. */
  openObject: (row: number, col?: number) => void;
  saved: (row: number) => void;
}

export function cardList(c: CardContext): HTMLElement {
  const { data } = c.open;
  const facts = cardFields(data);
  const today = todayKey();
  const cards = c.rows.map(({ r, i, m }) => {
    const id = r[data.id]!, name = data.label === data.id ? '' : r[data.label] ?? '';
    const next = nextStep(data, r, today);
    const set = (col: number, value: string) => async () => {
      status('Speichern …');
      showError(null);
      const result = await saveCell(c.open, i, col, value);
      if (result.ok) { status('✓ Gespeichert (Revision ' + c.open.revision + ')'); c.saved(i); }
      else { showError(Error(`${data.headers[col]} bei ${id}: ${result.message}`)); status('⚠ Nicht gespeichert'); }
    };
    // The quick action for the next step, if the rules allow it right now.
    let action: HTMLElement | null = null;
    if (next && next.state !== 'blocked') {
      const step = data.steps.find((t) => t.col === next.col)!, kind = kindOf(step), name_ = next.name;
      if (kind === 'status') {
        if (next.state === 'open' && canChange(data, r, next.col, 'In Bearbeitung')) action = button(name_ + ' beginnen', set(next.col, 'In Bearbeitung'), { className: 'primary' });
        else if (canChange(data, r, next.col, 'Erledigt')) action = button(name_ + ' erledigt setzen', set(next.col, 'Erledigt'), { className: 'primary' });
      } else if (kind === 'date' && canChange(data, r, next.col, today)) action = button(name_ + ': heute eintragen', set(next.col, today), { className: 'primary' });
      else if ((kind === 'yesno' || kind === 'approval') && canChange(data, r, next.col, 'Ja')) action = button(name_ + ': Ja', set(next.col, 'Ja'), { className: 'primary' });
      else action = button(name_ + ' eintragen …', () => c.openObject(i, next.col), { className: 'primary' });
    }
    const why = next?.state === 'blocked'
      ? [...next.blockers.deps.map((d) => data.headers[d] + ' muss zuerst erledigt sein'), ...next.blockers.gates.map((g) => g.text)] : [];
    const box = h('input', { type: 'checkbox', checked: c.marked.has(i), 'aria-label': id + ' zum Delegieren auswählen', onchange: () => c.mark(i, box.checked) });
    return h('li', {}, h('article', { className: 'card objcard' + (i === c.selected ? ' current' : ''), 'aria-label': 'Objekt ' + id },
      h('header', {}, box, h('strong', { className: 'cardid' }, id), name ? h('span', { className: 'muted' }, name) : null, pill(m.status)),
      h('div', { className: 'bar', role: 'img', 'aria-label': m.progress + ' Prozent Fortschritt' }, h('span', { style: `width:${m.progress}%` })),
      h('p', { className: 'muted barlabel' }, m.progress + ' % Pflichtfortschritt'),
      facts.length ? h('dl', { className: 'facts' }, ...facts.flatMap((col) => [h('dt', {}, data.headers[col]!), h('dd', {}, shownValue(data, r, col) || '–')])) : null,
      next
        ? h('div', { className: 'next' }, h('p', {}, h('span', { className: 'muted' }, 'Nächster Schritt: '), h('strong', {}, next.name), ' – ',
          { done: 'erledigt', active: 'in Arbeit', blocked: 'gesperrt', open: 'offen' }[next.state]),
          why.length ? h('ul', { className: 'plain' }, ...why.map((w) => h('li', {}, w))) : null)
        : h('p', { className: 'next' }, 'Alle Pflichtschritte sind erledigt.'),
      h('div', { className: 'toolbar actions' }, action, button('Details öffnen', () => c.openObject(i), { 'aria-label': 'Details zu ' + id + ' öffnen' }))));
  });
  return h('div', { role: 'region', 'aria-label': 'Objektliste', className: 'cardlist' }, cards.length ? h('ul', { className: 'cards' }, ...cards) : h('p', {}, 'Keine Objekte gefunden.'));
}

export { dateKey };
