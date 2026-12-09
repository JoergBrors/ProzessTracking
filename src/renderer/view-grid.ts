// Entering values in a table like in Excel, and setting one value for many objects.
import { parseClipboard } from '../domain/entry.js';
import { STATUS, type ProjectData } from '../domain/model.js';
import { canChange } from '../domain/rules.js';
import { stepState } from '../domain/graph.js';
import { canonical, dateKey, germanDate, kindOf, numberValue, typedDate } from '../domain/values.js';
import { pt, showError, state, status, type Open } from './context.js';
import { button, field, h, select } from './dom.js';
import { columnKind, fieldDef } from '../domain/v2/kinds.js';

/** V2: a list field is chosen from its active entries (restricted by the field it depends on); null for every other field. */
export function listEditor(data: ProjectData, row: string[], col: number): HTMLSelectElement | null {
  const defs = data.defs, def = defs?.fields.find((f) => f.col === col);
  if (!defs || !def?.list || def.type === 'Mehrfachauswahl') return null;
  const parent = def.parent === undefined ? undefined : defs.entries.find((e) => e.list === defs.fields.find((f) => f.col === def.parent)?.list && e.display === row[def.parent!]);
  const value = row[col] ?? '';
  const shown = defs.entries.filter((e) => e.list === def.list && e.active && (def.parent === undefined || !parent || e.parent === parent.id)).map((e) => e.display);
  return select([...new Set(['', ...shown, ...(value ? [value] : [])])].map((v) => [v, v || '– auswählen –']), value);
}

/** What was entered. A number box gives "1.234" for 1,234; a typed number field reads German notation, so hand over the comma. */
export const entered = (control: { value: string; dataset: DOMStringMap }) => (control.dataset['decimal'] ? control.value.replace('.', ',') : control.value);

export type Editor = HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;

/**
 * One calendar button for all date boxes: it appears at the focused date box and writes the chosen day back as text,
 * through the same change event as typing. The text box itself is not touched; F4 opens the calendar from the keyboard.
 */
let pickerReady = false;
function pickerSetup() {
  if (pickerReady) return;
  pickerReady = true;
  const native = h('input', { type: 'date', tabIndex: -1, 'aria-hidden': 'true' });
  native.style.cssText = 'position:fixed;opacity:0;pointer-events:none;width:1px;height:1px';
  const open = h('button', { type: 'button', className: 'date-picker', tabIndex: -1, title: 'Datum im Kalender wählen (F4)', 'aria-label': 'Kalender öffnen', hidden: true }, '📅');
  let target: HTMLInputElement | null = null;
  const show = () => {
    if (!target) return;
    const r = target.getBoundingClientRect();
    native.style.left = r.left + 'px'; native.style.top = r.bottom + 'px';
    native.value = typedDate(target.value) ?? '';
    try { native.showPicker(); } catch { /* no calendar available: typing still works */ }
  };
  native.addEventListener('change', () => {
    if (!target || !native.value) return;
    target.value = germanDate(native.value);
    target.dispatchEvent(new Event('change', { bubbles: true }));
    target.focus();
  });
  open.addEventListener('mousedown', (e) => e.preventDefault());
  open.addEventListener('click', show);
  const hide = () => { open.hidden = true; };
  document.body.append(native, open);
  document.addEventListener('focusin', (e) => {
    const el = e.target as HTMLElement;
    if (el === open) return;
    if (el instanceof HTMLInputElement && el.dataset['date'] && !el.readOnly && !el.disabled) {
      target = el;
      const r = el.getBoundingClientRect();
      open.style.cssText = `position:fixed;z-index:20;left:${Math.round(r.right - 28)}px;top:${Math.round(r.top + (r.height - 24) / 2)}px;width:24px;height:24px;padding:0;line-height:1`;
      open.hidden = false;
    } else hide();
  });
  document.addEventListener('keydown', (e) => { if (e.key === 'F4' && target && document.activeElement === target) { e.preventDefault(); show(); } });
  document.addEventListener('scroll', hide, true);
}

/** The editor for one value, chosen by the kind of the column. A value that a date or number box cannot show stays visible as text. */
export function makeEditor(data: ProjectData, row: string[], col: number, multiline = false): Editor {
  const kind = columnKind(data, col), def = fieldDef(data, col), value = row[col] ?? '';
  if (kind === 'status') {
    const input = select([...new Set([...STATUS, value])].map((v) => [v, v]), value);
    for (const o of input.options) o.disabled = o.value !== value && !canChange(data, row, col, o.value);
    return input;
  }
  if (kind === 'yesno' || kind === 'approval') return select([...new Set(['', 'Ja', 'Nein', value])].map((v) => [v, v || '– auswählen –']), value);
  const listed = listEditor(data, row, col);
  if (listed) return listed;
  const computed = def?.type === 'Formel' || def?.type === 'Auto-ID';
  if (def?.type === 'Langtext' || value.includes('\n')) {
    // a single line box would drop the line breaks
    if (multiline) { const area = h('textarea', { rows: 4, readOnly: computed }); area.value = value; return area; }
    if (value.includes('\n')) { const shown = h('input', { type: 'text', readOnly: true, title: 'Mehrzeiliger Text: im Formular bearbeiten' }); shown.value = value.replace(/\n/g, ' ⏎ '); return shown; }
  }
  const shown = kind === 'date' ? dateKey(value) : kind === 'number' ? (Number.isFinite(numberValue(value)) ? String(numberValue(value)) : null) : value;
  if (kind === 'date' && !computed) {
    // A native date box swallows partial keyboard input; a text box with German notation does not.
    const date = h('input', { type: 'text', inputMode: 'numeric', placeholder: 'TT.MM.JJJJ', maxLength: 10, title: 'Datum als TT.MM.JJJJ eingeben, z. B. 11.10.2026 oder 111026' });
    date.dataset['date'] = '1';
    pickerSetup();
    date.value = germanDate(value);
    date.addEventListener('change', () => { const k = typedDate(date.value); if (k) date.value = germanDate(k); });
    return date;
  }
  const typed = kind === 'number' && (shown !== null || !value.trim());
  const input = h('input', { type: typed ? kind : 'text', readOnly: computed });
  if (typed && kind === 'number') { input.step = 'any'; if (def) input.dataset['decimal'] = '1'; }
  input.value = typed ? shown ?? '' : value;
  return input;
}

/** Saves one value through the same path as the form: the rules decide. */
export async function saveCell(open: Open, row: number, col: number, raw: string): Promise<{ ok: true } | { ok: false; message: string }> {
  const data = open.data, step = data.steps.find((t) => t.col === col);
  try {
    const next = step ? canonical(kindOf(step), raw) : raw;
    const result = await pt['setValue']!(open.uuid, row, col, next);
    open.revision = result.revision;
    data.rows[row]![col] = next;
    // V2: the service may normalize the value and recompute formula fields of the object.
    if (result.row) result.row.forEach((v: string, i: number) => { data.rows[row]![i] = v; });
    return { ok: true };
  } catch (e) {
    return { ok: false, message: (e as Error).message };
  }
}

const ORIGINAL = 'original';

/** One editable cell. The colour shows the state of the step, the value is always readable as text as well. */
export function gridCell(open: Open, row: number, col: number, saved: () => void): HTMLElement {
  const data = open.data, r = data.rows[row]!;
  const input = makeEditor(data, r, col);
  const step = data.steps.find((t) => t.col === col);
  input.className = 'cell' + (step ? ' st-' + stepState(data, r, col) : '');
  input.dataset['row'] = String(row);
  input.dataset['col'] = String(col);
  input.dataset[ORIGINAL] = input.value;
  input.setAttribute('aria-label', data.headers[col] + ' für ' + r[data.id]);
  input.disabled = col === data.id;
  input.onchange = async () => {
    status('Speichern …');
    showError(null);
    const result = await saveCell(open, row, col, entered(input));
    if (result.ok) {
      status('✓ Gespeichert (Revision ' + open.revision + ')');
      saved();
    } else {
      input.value = input.dataset[ORIGINAL]!;
      input.setAttribute('aria-invalid', 'true');
      showError(Error(data.headers[col] + ' bei ' + r[data.id] + ': ' + result.message));
      status('⚠ Nicht gespeichert');
    }
  };
  return input;
}

const cellOf = (td: Element | null | undefined) => td?.querySelector<HTMLElement>('.cell') ?? null;
const move = (from: HTMLElement, rows: number): HTMLElement | null => {
  const td = from.closest('td'), tr = td?.parentElement;
  if (!td || !tr) return null;
  const at = [...tr.children].indexOf(td);
  let next: Element | null = tr;
  for (let n = 0; n < Math.abs(rows) && next; n++) next = rows > 0 ? next.nextElementSibling : next.previousElementSibling;
  return cellOf(next?.children[at]);
};

/**
 * Keyboard and paste like a spreadsheet, for all cells of the table at once:
 * Enter moves down, Shift+Enter up, Ctrl+arrows jump (plain arrows too in text and number cells),
 * Ctrl+D fills down, Esc takes back an edit, and pasting a block of cells fills them one by one.
 */
export function gridBehaviour(scroller: HTMLElement, open: Open, saved: () => void) {
  scroller.addEventListener('keydown', (e) => {
    const cell = (e.target as HTMLElement).closest<HTMLElement>('.cell');
    if (!cell) return;
    const typing = cell instanceof HTMLInputElement && (cell.type === 'text' || cell.type === 'number');
    const go = (rows: number) => { const to = move(cell, rows); if (to) { e.preventDefault(); to.focus(); (to as HTMLInputElement).select?.(); } };
    if (e.key === 'Enter') go(e.shiftKey ? -1 : 1);
    else if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && (e.ctrlKey || typing)) go(e.key === 'ArrowDown' ? 1 : -1);
    else if (e.key === 'Escape') { (cell as HTMLInputElement).value = cell.dataset[ORIGINAL]!; }
    else if (e.ctrlKey && e.key.toLowerCase() === 'd') {
      const above = move(cell, -1) as HTMLInputElement | null;
      if (above) { e.preventDefault(); (cell as HTMLInputElement).value = above.value; cell.dispatchEvent(new Event('change')); }
    }
  });
  scroller.addEventListener('paste', async (e) => {
    const cell = (e.target as HTMLElement).closest<HTMLElement>('.cell');
    const text = e.clipboardData?.getData('text') ?? '';
    if (!cell || !/[\t\n]/.test(text.replace(/\n$/, ''))) return; // a single value pastes as usual
    e.preventDefault();
    const block = parseClipboard(text), td = cell.closest('td')!, at = [...td.parentElement!.children].indexOf(td);
    const targets: { row: number; col: number; value: string; where: string }[] = [];
    let outside = 0, tr: Element | null = td.parentElement;
    for (const line of block) {
      if (!tr) { outside++; continue; }
      line.forEach((value, k) => {
        const target = cellOf(tr!.children[at + k]);
        if (target && !(target as HTMLInputElement).disabled) targets.push({ row: Number(target.dataset['row']), col: Number(target.dataset['col']), value, where: open.data.rows[Number(target.dataset['row'])]![open.data.id]! });
      });
      tr = tr.nextElementSibling;
    }
    status('Einfügen …');
    let done = 0;
    const rejected: string[] = [];
    for (const t of targets) {
      const before = open.data.rows[t.row]![t.col];
      const result = await saveCell(open, t.row, t.col, t.value);
      if (result.ok) { if (open.data.rows[t.row]![t.col] !== before) done++; } else rejected.push(`${t.where} ${open.data.headers[t.col]}: ${result.message}`);
    }
    saved();
    status(`✓ ${done} Werte eingefügt` + (rejected.length ? `, ${rejected.length} abgewiesen` : ''));
    const notes = [...rejected.slice(0, 5), rejected.length > 5 ? `… und ${rejected.length - 5} weitere` : '', outside ? `${outside} Zeilen lagen unterhalb der Tabelle und wurden ignoriert.` : ''].filter(Boolean);
    if (notes.length) showError(Error('Nicht eingefügt:\n' + notes.join('\n')));
  });
}

/** One value for all selected objects. Every object is checked against the rules on its own. */
export function bulkPanel(root: HTMLElement, rows: number[], saved: () => void) {
  const open = state.open!, data = open.data;
  const fields = data.headers.map((name, col) => [col, name] as [number, string]).filter(([col]) => col !== data.id);
  const which = select(fields, data.steps[0]?.col ?? fields[0]![0], { 'aria-label': 'Feld für alle ausgewählten Objekte' });
  const editorBox = h('span');
  const editor = (): Editor => {
    const col = Number(which.value), blank = data.rows[0]!.map(() => '');
    // Status choices are not limited by one object's rules here: each object is checked when it is set.
    const control = makeEditor({ ...data, steps: data.steps.map((t) => ({ ...t, deps: [], gates: [] })) }, blank, col);
    for (const o of (control as HTMLSelectElement).options ?? []) o.disabled = false;
    control.setAttribute('aria-label', 'Neuer Wert');
    return control;
  };
  let control = editor();
  editorBox.append(control);
  which.onchange = () => { control = editor(); editorBox.replaceChildren(control); };
  root.replaceChildren(h('section', { 'aria-label': 'Mehrfach setzen' },
    h('h2', { id: 'bulk-title', tabIndex: -1 }, 'Wert für ' + rows.length + ' Objekt(e) setzen'),
    h('p', { className: 'muted' }, 'Jedes Objekt wird einzeln gegen die Regeln geprüft. Was nicht zulässig ist, bleibt unverändert und wird genannt.'),
    h('div', { className: 'toolbar' }, field('Feld', which), field('Neuer Wert', editorBox),
      button('Für alle setzen', async () => {
        const col = Number(which.value), value = entered(control);
        if (!confirm(`„${data.headers[col]}“ bei ${rows.length} Objekt(en) auf „${value || 'leer'}“ setzen?`)) return;
        status('Setzen …');
        showError(null);
        let done = 0;
        const rejected: string[] = [];
        for (const row of rows) {
          const result = await saveCell(open, row, col, value);
          if (result.ok) done++; else rejected.push(`${data.rows[row]![data.id]}: ${result.message}`);
        }
        saved();
        status(`✓ ${done} von ${rows.length} gesetzt`);
        if (rejected.length) showError(Error(`${rejected.length} nicht gesetzt:\n` + rejected.slice(0, 6).join('\n') + (rejected.length > 6 ? `\n… und ${rejected.length - 6} weitere` : '')));
        root.replaceChildren();
      }, { className: 'primary' }),
      button('Abbrechen', () => root.replaceChildren()))));
  document.getElementById('bulk-title')!.focus();
}
