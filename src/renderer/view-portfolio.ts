// "Portfolio": one line per active project (V2). Derived from the stored data; nothing is stored.
import { PORTFOLIO_HEAD, portfolioCells } from '../domain/v2/reporting.js';
import { pt, run } from './context.js';
import { button, h, table } from './dom.js';
import { tip } from './help.js';

const PRIVACY = 'Die Datei enthält Kennzahlen aller aktiven Projekte unverschlüsselt. Speichern?';

export async function portfolioView(root: HTMLElement) {
  const rows: any[] = await pt['portfolio']!();
  root.append(h('p', { className: 'muted' }, 'Kennzahlen aller aktiven Projekte (archivierte fehlen). Fortschritt, Projektende und Risiken stammen aus den Ansichten „Dashboard“, „Termine“ und „Berichte“ des jeweiligen Projekts. ', tip('portfolio')));
  root.append(h('section', { id: 'portfolio' }, h('h2', {}, 'Portfolio'),
    rows.length ? table(PORTFOLIO_HEAD, rows.map((r) => portfolioCells(r)), 'Portfolio der Projekte') : h('p', { className: 'muted' }, 'Es gibt noch kein aktives Projekt.'),
    h('div', { className: 'toolbar' }, button('Portfolio als Excel speichern …', () => run(async () => {
      if (!confirm(PRIVACY)) return;
      if (!(await pt['exportPortfolio']!())) throw Error('Export abgebrochen.');
    }, '✓ Portfolio gespeichert')))));
}
