// "Delegationen": cockpit of everything handed out (recipient, due date, progress, status) and selection by theme block or sprint (Phase L).
import type { DelegationRow, DerivedStatus } from '../domain/v2/delegations.js';
import { pt, reload, run, state } from './context.js';
import { button, field, h, pill, select, table } from './dom.js';
import { tip } from './help.js';
import { delegationPanel, returnPanel } from './view-delegate.js';
import { delegationExtras } from './view-mgmt.js';

const ALL = '';
const STATES: DerivedStatus[] = ['Offen', 'Teilweise zurück', 'Vollständig zurück', 'Abgeschlossen', 'Widerrufen', 'Vorbereitet', 'Fehlgeschlagen'];

const when = (iso: string) => new Date(iso).toLocaleString('de-DE', { dateStyle: 'short', timeStyle: 'short' });

function interimLog(r: DelegationRow) {
  const last = r.interims[r.interims.length - 1];
  if (!last) return '–';
  return h('details', {}, h('summary', {}, `${r.interims.length} eingelesen, zuletzt ${when(last.at)}`),
    ...[...r.interims].reverse().map((z) => h('div', {}, h('strong', {}, `${when(z.at)}: ${z.applied.length} übernommen, ${z.open.length} nicht übernommen`),
      h('ul', {}, ...z.applied.map((l) => h('li', {}, l)), ...z.open.map((l) => h('li', { className: 'muted' }, 'Nicht übernommen: ' + l))))));
}

export async function delegationsView(root: HTMLElement) {
  const open = state.open!, { data } = open;
  const rows: DelegationRow[] = await pt['delegations']!(open.uuid);
  const panel = h('div');
  const blocks = data.rel?.blocks ?? [], sprints = data.rel?.agile?.sprints ?? [];
  const block = select([[ALL, '– Themenblock –'], ...blocks.map((b): [string, string] => [b.id, b.name])], ALL, { 'aria-label': 'Themenblock wählen' });
  const sprint = select([[ALL, '– Sprint –'], ...sprints.map((s): [string, string] => [s.id, s.id + (s.goal ? ' – ' + s.goal : '')])], ALL, { 'aria-label': 'Sprint wählen' });
  const filter = select([[ALL, 'Alle'], ...STATES.map((s): [string, string] => [s, s])], ALL, { 'aria-label': 'Status filtern' });
  const list = h('div');
  const draw = () => {
    const shown = rows.filter((r) => !filter.value || r.status === filter.value);
    const overdue = rows.filter((r) => r.overdue).length;
    list.replaceChildren(
      h('p', { role: 'status' }, `${rows.length} Delegation(en), davon ${overdue} überfällig.`),
      shown.length ? table(['Datum', 'Empfänger', 'Auftrag', 'Frist', 'Fortschritt', 'Status', 'Zwischenstände', 'Aktionen'], shown.map((r) => [
        r.at.slice(0, 10), r.recipient || '–', r.description || '–', r.due ? r.due + (r.overdue ? ' (überfällig)' : '') : '–', `${r.returned} von ${r.total}`, pill(r.status), interimLog(r),
        h('span', { className: 'toolbar' },
          ...(r.status === 'Abgeschlossen' || r.status === 'Widerrufen'
            ? [button('Wieder öffnen', () => run(async () => { await pt['setDelegationStatus']!(open.uuid, r.id, 'open'); await reload(); }), { 'aria-label': 'Delegation wieder öffnen ' + (r.recipient || r.id) })]
            : [button('Abschließen', () => run(async () => { await pt['setDelegationStatus']!(open.uuid, r.id, 'closed'); await reload(); }), { 'aria-label': 'Delegation abschließen ' + (r.recipient || r.id) }),
              button('Widerrufen', () => run(async () => {
                if (!confirm('Die Delegation widerrufen? Rückgaben dazu werden danach nicht mehr übernommen. Reservierte Nummern bleiben verbraucht.')) return;
                await pt['setDelegationStatus']!(open.uuid, r.id, 'revoked'); await reload();
              }), { 'aria-label': 'Delegation widerrufen ' + (r.recipient || r.id) })]))]), 'Delegationen') : h('p', { className: 'muted' }, 'Keine Delegation in dieser Auswahl.'));
  };
  filter.onchange = draw;
  const pick = (sel: Record<string, string>) => run(async () => {
    const indices: number[] = await pt['selectForDelegation']!(open.uuid, sel);
    if (!indices.length) throw Error('Zu dieser Auswahl gehört kein Objekt.');
    delegationPanel(panel, indices);
  });
  root.append(
    h('p', { className: 'muted' }, 'Alles, was Sie ausgegeben haben, mit Empfänger, Frist und Fortschritt. Die Rückgabe wird immer gegen den ausgegebenen Stand geprüft. ', tip('delegations')),
    h('section', { 'aria-label': 'Neue Delegation' }, h('h2', {}, 'Neue Delegation'),
      h('div', { className: 'toolbar' },
        field('Themenblock', block), button('Themenblock delegieren …', () => { if (!block.value) throw Error('Bitte einen Themenblock wählen.'); return pick({ block: block.value }); }),
        field('Sprint', sprint), button('Sprint delegieren …', () => { if (!sprint.value) throw Error('Bitte einen Sprint wählen.'); return pick({ sprint: sprint.value }); }),
        button('Delegation zurücklesen …', () => returnPanel(panel))),
      h('p', { className: 'muted' }, 'Einzelne Objekte wählen Sie wie bisher unter „Objekte“.')),
    panel,
    h('section', { 'aria-label': 'Delegationscockpit' }, h('h2', {}, 'Delegationscockpit'), field('Status', filter), list));
  delegationExtras(root);
  draw();
}
