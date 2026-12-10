// The change history: paged, filtered, with the full values; for the open project and, read-only, for a stored version.
import { pt, run, state } from './context.js';
import { button, field, h, select, table } from './dom.js';

const date = (iso: string) => new Date(iso).toLocaleString('de-DE');

/** Long values are folded; the stored text is complete (entries of earlier versions may end in „…“). */
function longValue(v: string): string | HTMLElement {
  return v.length > 120 ? h('details', {}, h('summary', {}, v.slice(0, 80) + '…'), h('div', {}, v)) : v || '–';
}

function dialog(label: string, ...content: (HTMLElement | string)[]) {
  const box: HTMLDialogElement = h('dialog', { className: 'privacy version-data', 'aria-label': label }, h('h2', {}, label), ...content);
  box.addEventListener('close', () => box.remove());
  document.body.append(box);
  box.showModal();
  return box;
}
const full = (title: string, value: string) => h('div', {}, h('h3', {}, title), h('p', { className: 'full-value' }, value || '(leer)'));

/** Preview and confirmation of taking one value back. */
function rollbackDialog(uuid: string, preview: any) {
  const box = dialog('Wert zurücksetzen',
    h('p', {}, `${preview.project} · Objekt ${preview.object} · Feld ${preview.field} · Änderung aus Revision ${preview.revision} vom ${date(preview.at)}`),
    full('Aktueller Wert', preview.current), full('Wiederherzustellender Wert', preview.target),
    preview.computed.length ? h('p', {}, 'Neu berechnet werden: ' + preview.computed.join(', ')) : '',
    ...preview.warnings.map((w: string) => h('p', { className: 'error' }, w)),
    h('p', { className: 'muted' }, 'Geprüft gegen die heutigen Regeln. Vorher entsteht eine geschützte Sicherung; das Zurücksetzen ist eine neue Änderung, der alte Eintrag bleibt.'));
  box.append(h('div', { className: 'toolbar' },
    button('Zurücksetzen', () => run(async () => {
      await pt['rollbackValue']!(uuid, preview.id, preview.projectRevision);
      box.close();
      await state.render();
    }, '✓ Wert zurückgesetzt'), { className: 'primary' }),
    button('Abbrechen', () => box.close())));
}

/** `load` returns one page; `uuid` is set only for the live project, a stored version offers no action. */
export function historyPanel(load: (filter: any) => Promise<any>, uuid: string | null, source: string): HTMLElement {
  const filter: any = { page: 1, size: 50 };
  const input = (key: string, type: string, label: string) => field(label, h('input', { type, value: '', onchange: (e: Event) => { filter[key] = (e.target as HTMLInputElement).value; filter.page = 1; void draw(); } }));
  const events = select([['', 'Alle Ereignisse']], '', { 'aria-label': 'Ereignis', onchange: (e: Event) => { filter.event = (e.target as HTMLSelectElement).value; filter.page = 1; void draw(); } });
  const size = select([[25, '25'], [50, '50'], [100, '100']], 50, { 'aria-label': 'Einträge je Seite', onchange: (e: Event) => { filter.size = Number((e.target as HTMLSelectElement).value); filter.page = 1; void draw(); } });
  const body = h('div', { 'aria-live': 'polite' });
  const detail = (e: any) => {
    const box = dialog('Änderung ansehen',
      h('p', {}, `${source} · Revision ${e.revision} · ${date(e.at)} · ${e.event} · ${e.object}${e.field ? ' · ' + e.field : ''}`),
      full('Vorher', e.before), full('Nachher', e.after),
      e.current === null ? '' : full('Aktueller Wert', e.current),
      h('p', {}, 'Status: ' + e.status), e.reason ? h('p', { className: 'muted' }, 'Kein Zurücksetzen: ' + e.reason) : '');
    box.append(button('Schließen', () => box.close()));
  };
  async function draw() {
    await run(async () => {
      const r = await load(filter);
      filter.page = r.page;
      if (events.options.length === 1) for (const name of r.events) events.append(h('option', { value: name }, name));
      body.replaceChildren(
        h('p', { className: 'muted' }, `${r.found} von ${r.total} Einträgen` + (r.oldest ? ` · vorhanden ab ${date(r.oldest)}` : '') + (r.removed ? ` · ${r.removed} ältere Einträge wurden wegen der Grenze entfernt` : '')),
        r.entries.length ? table(['Revision', 'Zeitpunkt', 'Objekt', 'Feld', 'Ereignis', 'Vorher', 'Nachher', 'Wiederherstellbarkeit', 'Aktion'], r.entries.map((e: any) => [
          String(e.revision), date(e.at), e.object, e.field, e.event, longValue(e.before), longValue(e.after), e.status,
          h('div', { className: 'toolbar' },
            button('Details', () => detail(e), { 'aria-label': `Details zu Revision ${e.revision}, ${e.object}` }),
            uuid && e.rollback ? button('Zurücksetzen …', () => run(async () => rollbackDialog(uuid, await pt['previewRollback']!(uuid, e.id))), { 'aria-label': `Revision ${e.revision}, ${e.object} zurücksetzen` }) : ''),
        ]), 'Änderungshistorie') : h('p', { className: 'muted' }, r.total ? 'Kein Eintrag passt zum Filter.' : 'Noch keine Änderungen aufgezeichnet.'),
        h('div', { className: 'toolbar' },
          button('Zurück', () => { filter.page--; return draw(); }, { disabled: r.page <= 1 }), h('span', {}, `Seite ${r.page} von ${r.pages}`),
          button('Weiter', () => { filter.page++; return draw(); }, { disabled: r.page >= r.pages })));
    });
  }
  void draw();
  return h('div', {}, h('div', { className: 'toolbar' }, input('from', 'date', 'Von'), input('to', 'date', 'Bis'), input('object', 'text', 'Objekt'), input('field', 'text', 'Feld'), events, input('revision', 'number', 'Revision'), input('query', 'search', 'Suchbegriff'), size), body);
}
