// Dependency diagram (SVG) and overview table. With a row, the nodes show that object's state.
import { dependencyRows, flow, stepState } from '../domain/graph.js';
import type { ProjectData } from '../domain/model.js';
import { missingReasons, satisfied } from '../domain/rules.js';
import { kindOf, stepStatus } from '../domain/values.js';
import { h, table } from './dom.js';
import { tip } from './help.js';

const NS = 'http://www.w3.org/2000/svg';
const W = 160, H = 46, GX = 44, GY = 16, PAD = 10;
let ids = 0;

const svg = (tag: string, attrs: Record<string, string | number> = {}, ...children: (Node | string)[]) => {
  const node = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, String(v));
  node.append(...children);
  return node;
};
/** Breaks a long step name into at most two lines. */
function lines(name: string): string[] {
  if (name.length <= 22) return [name];
  const cut = name.lastIndexOf(' ', 22);
  const first = name.slice(0, cut > 8 ? cut : 22), rest = name.slice(first.length).trim();
  return [first, rest.length > 23 ? rest.slice(0, 22) + '…' : rest];
}

const STATE_TEXT = { done: 'erledigt', active: 'in Arbeit', blocked: 'gesperrt', open: 'offen' };

/** `onSelect` makes the nodes buttons: click or Enter. */
export function flowDiagram(data: ProjectData, row?: string[], onSelect?: (col: number) => void): HTMLElement {
  const g = flow(data), id = 'arrow' + ++ids;
  const x = (n: { layer: number }) => PAD + n.layer * (W + GX), y = (n: { row: number }) => PAD + n.row * (H + GY);
  const at = new Map(g.nodes.map((n) => [n.col, n]));
  const width = PAD * 2 + g.layers * W + (g.layers - 1) * GX, height = PAD * 2 + g.rowsMax * H + (g.rowsMax - 1) * GY;
  // With clickable steps the diagram is a group: buttons must not sit inside an image.
  const picture = svg('svg', { viewBox: `0 0 ${width} ${height}`, role: onSelect ? 'group' : 'img', 'aria-labelledby': id + 't ' + id + 'd' },
    svg('title', { id: id + 't' }, row ? 'Prozessverlauf des Objekts ' + row[data.id] : 'Abhängigkeiten der Prozessschritte'),
    svg('desc', { id: id + 'd' }, 'Pfeile führen vom Vorgänger zum nachfolgenden Schritt. Gestrichelte Pfeile sind Wert- oder Fristregeln. Die Tabelle darunter enthält dieselben Angaben als Text.'),
    svg('defs', {}, svg('marker', { id, viewBox: '0 0 10 10', refX: 9, refY: 5, markerWidth: 7, markerHeight: 7, orient: 'auto-start-reverse' }, svg('path', { d: 'M0 0L10 5L0 10z', class: 'arrowhead' }))));
  for (const e of g.edges) {
    const a = at.get(e.from)!, b = at.get(e.to)!;
    const x1 = x(a) + W, y1 = y(a) + H / 2, x2 = x(b), y2 = y(b) + H / 2, mid = Math.max(24, Math.abs(x2 - x1) / 2);
    const forward = x2 > x1;
    const d = forward ? `M${x1} ${y1}C${x1 + mid} ${y1} ${x2 - mid} ${y2} ${x2} ${y2}`
      : `M${x(a)} ${y1}C${x(a) - 40} ${y1} ${x2 + W + 40} ${y2} ${x2 + W} ${y2}`;
    picture.append(svg('path', { d, class: 'edge ' + e.type, 'marker-end': `url(#${id})` }, svg('title', {}, `${a.name} → ${b.name}: ${e.label}`)));
  }
  for (const n of g.nodes) {
    const state = row ? stepState(data, row, n.col) : '';
    const node = svg('g', { class: `node ${n.required ? '' : 'optional'} ${state}`.trim(), transform: `translate(${x(n)} ${y(n)})` },
      svg('title', {}, n.name + (n.required ? '' : ' (optional)') + (state ? ': ' + STATE_TEXT[state] : '')), svg('rect', { width: W, height: H, rx: 8 }));
    if (onSelect) {
      node.setAttribute('tabindex', '0');
      node.setAttribute('role', 'button');
      node.setAttribute('aria-label', n.name + (state ? ', ' + STATE_TEXT[state] : '') + ': Details und Sprung zum Feld');
      node.classList.add('clickable');
      const choose = () => {
        picture.querySelectorAll('.node.selected').forEach((o) => o.classList.remove('selected'));
        node.classList.add('selected');
        onSelect(n.col);
      };
      node.addEventListener('click', choose);
      node.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); choose(); } });
    }
    lines(n.name).forEach((line, i, all) => node.append(svg('text', { x: 10, y: all.length === 1 ? H / 2 + 4 : 19 + i * 14 }, line)));
    if (state) node.append(svg('text', { x: W - 8, y: H - 6, class: 'state', 'text-anchor': 'end' }, STATE_TEXT[state]));
    picture.append(node);
  }
  // Fits the window; only very wide processes keep a minimum size and scroll inside the frame.
  picture.style.maxWidth = width + 'px';
  picture.style.minWidth = Math.round(width * 0.72) + 'px';
  const legend = h('p', { className: 'muted' }, row ? 'Farbe: erledigt, in Arbeit, gesperrt (rot), offen. ' : '',
    'Durchgezogener Pfeil: Vorgänger. Gestrichelt: Wert- oder Fristregel. Gestrichelter Rahmen: optional. ', onSelect ? 'Klicken Sie auf einen Schritt, um zu sehen, was fehlt. ' : '', tip('deps'));
  return h('div', {}, h('div', { className: 'flow', tabIndex: 0, role: 'region', 'aria-label': row ? 'Prozessverlauf als Diagramm' : 'Abhängigkeiten als Diagramm' }, picture), legend);
}

/** All steps of one object in process order as a row of small buttons. It stays visible when the diagram is folded. */
export function flowStrip(data: ProjectData, row: string[], onPick: (col: number) => void): HTMLElement {
  const nodes = [...flow(data).nodes].sort((a, b) => a.layer - b.layer || a.row - b.row);
  return h('ol', { className: 'flowstrip', 'aria-label': 'Prozessschritte dieses Objekts' }, ...nodes.map((n) => {
    const state = stepState(data, row, n.col);
    return h('li', {}, button_(n.name + ' (' + STATE_TEXT[state] + ')', n.name, state, () => onPick(n.col)));
  }));
}
function button_(label: string, name: string, state: string, onclick: () => void) {
  return h('button', { type: 'button', className: 'chip ' + state, 'aria-label': label + ': zum Feld springen', onclick }, name, h('small', {}, ' ' + STATE_TEXT[state as keyof typeof STATE_TEXT]));
}

/** The same dependencies as text, one row per step. */
export function dependencyTable(data: ProjectData): HTMLElement {
  const list = (items: string[], none: string) => (items.length ? h('ul', { className: 'plain' }, ...items.map((s) => h('li', {}, s))) : h('span', { className: 'muted' }, none));
  return table(['Schritt', 'Braucht zuerst', 'Danach folgt', 'Regeln'], dependencyRows(data).map((r) => [
    h('strong', {}, r.name), list(r.needs, 'nichts, Startschritt'), list(r.follows, 'letzter Schritt'), list(r.rules, 'keine')]), 'Abhängigkeiten als Tabelle');
}
