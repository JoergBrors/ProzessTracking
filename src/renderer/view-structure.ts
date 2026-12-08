// "Struktur": topic blocks (work breakdown structure) and dependencies between objects of the open project (V2).
import { LINK_TYPES } from '../domain/v2/contract.js';
import { depthOf, descendants, emptyRelations, outline, removeBlock, REL_LIMITS, wouldCycle, type Relations } from '../domain/v2/relations.js';
import { pt, reload, run, state } from './context.js';
import { button, field, h, select, table } from './dom.js';
import { tip } from './help.js';

const NONE = '';
const TYPE_LABEL: Record<string, string> = { EA: 'Ende → Anfang (EA)', AA: 'Anfang → Anfang (AA)', EE: 'Ende → Ende (EE)', AE: 'Anfang → Ende (AE)' };

export function structureView(root: HTMLElement) {
  const open = state.open!, { data } = open;
  const rel: Relations = structuredClone(data.rel ?? emptyRelations());
  const objects = data.rows.map((r) => r[data.id]!.trim());
  let counter = rel.blocks.length;
  const nextId = () => { let id: string; do id = 'B' + ++counter; while (rel.blocks.some((b) => b.id === id)); return id; };

  root.append(h('p', { className: 'muted' }, 'Gliedern Sie die Objekte in verschachtelte Themenblöcke und legen Sie fest, welches Objekt vor einem anderen fertig oder begonnen sein muss. Terminberechnung folgt später. ', tip('structure')));

  // requirements that led to this project, if the assistant created it
  const trace = h('div');
  root.append(trace);
  void pt['requirementMatrix']!(open.uuid).then((rows: string[][]) => {
    if (rows.length) trace.append(h('details', { className: 'card' }, h('summary', {}, `Anforderungen dieses Projekts (${rows.length})`), table(['ID', 'Frage', 'Antwort', 'Herkunft', 'Status', 'Umgesetzt durch'], rows, 'Anforderungen')));
  });

  // ---- blocks
  const blockBox = h('div');
  const labelOf = (numbers: Map<string, string>, id: string) => `${numbers.get(id)} ${rel.blocks.find((b) => b.id === id)?.name}`;
  const drawBlocks = () => {
    const numbers = outline(rel.blocks);
    const ordered = [...numbers.keys()].map((id) => rel.blocks.find((b) => b.id === id)!);
    blockBox.replaceChildren(...ordered.map((b) => {
      const below = new Set(descendants(rel.blocks, b.id));
      const parents = rel.blocks.filter((x) => x.id !== b.id && !below.has(x.id));
      const count = Object.values(rel.blockOf).filter((v) => v === b.id).length;
      return h('div', { className: 'toolbar', style: `margin-left:${(depthOf(rel.blocks, b.id) - 1) * 1.5}rem` },
        h('strong', {}, numbers.get(b.id)!),
        h('input', { type: 'text', value: b.name, maxLength: REL_LIMITS.name, 'aria-label': 'Name von Themenblock ' + numbers.get(b.id), onchange: (e: Event) => { b.name = (e.target as HTMLInputElement).value; drawBlocks(); drawAssign(); } }),
        field('Obergruppe', select([[NONE, '– oberste Ebene –'], ...parents.map((p): [string, string] => [p.id, labelOf(numbers, p.id)])], b.parent ?? NONE, {
          'aria-label': 'Obergruppe von Themenblock ' + numbers.get(b.id),
          onchange: (e: Event) => { const v = (e.target as HTMLSelectElement).value; if (v) b.parent = v; else delete b.parent; drawBlocks(); drawAssign(); } })),
        h('span', { className: 'muted' }, count + ' Objekt(e)'),
        button('Themenblock entfernen', () => { Object.assign(rel, removeBlock(rel, b.id)); drawBlocks(); drawAssign(); }, { 'aria-label': 'Themenblock entfernen ' + numbers.get(b.id) }));
    }));
  };
  const newName = h('input', { type: 'text', maxLength: REL_LIMITS.name, value: '' });
  root.append(h('section', { id: 'blocks' }, h('h2', {}, 'Themenblöcke'), blockBox,
    h('div', { className: 'toolbar' }, field('Name des neuen Themenblocks', newName),
      button('+ Themenblock', () => run(async () => {
        if (!newName.value.trim()) throw Error('Bitte einen Namen für den Themenblock eingeben.');
        if (rel.blocks.length >= REL_LIMITS.blocks) throw Error('Zu viele Themenblöcke.');
        rel.blocks.push({ id: nextId(), name: newName.value.trim() });
        newName.value = '';
        drawBlocks(); drawAssign();
      })))));

  // ---- assignment of objects to blocks
  const assignBox = h('div');
  const drawAssign = () => {
    const numbers = outline(rel.blocks);
    const options: [string, string][] = [[NONE, '– keinem –'], ...[...numbers.keys()].map((id): [string, string] => [id, labelOf(numbers, id)])];
    assignBox.replaceChildren(table(['Objekt', 'Themenblock'], objects.map((o) => [o,
      select(options, rel.blockOf[o] ?? NONE, { 'aria-label': 'Themenblock für ' + o, onchange: (e: Event) => { const v = (e.target as HTMLSelectElement).value; if (v) rel.blockOf[o] = v; else delete rel.blockOf[o]; drawBlocks(); } })]), 'Zuordnung der Objekte'));
  };
  root.append(h('section', {}, h('h2', {}, 'Zuordnung der Objekte'), assignBox));

  // ---- dependencies
  const linkBox = h('div');
  const drawLinks = () => {
    linkBox.replaceChildren(rel.links.length
      ? table(['Vorgänger', 'Art', 'Nachfolger', 'Versatz (Arbeitstage)', ''], rel.links.map((l, i) => [l.from, TYPE_LABEL[l.type] ?? l.type, l.to, String(l.lag),
        button('Entfernen', () => { rel.links.splice(i, 1); drawLinks(); }, { 'aria-label': `Abhängigkeit entfernen ${l.from} nach ${l.to}` })]), 'Abhängigkeiten')
      : h('p', { className: 'muted' }, 'Noch keine Abhängigkeiten.'));
  };
  const objectOptions = objects.map((o): [string, string] => [o, o]);
  const from = select(objectOptions, objects[0] ?? '', { 'aria-label': 'Vorgänger-Objekt' });
  const to = select(objectOptions, objects[1] ?? objects[0] ?? '', { 'aria-label': 'Nachfolger-Objekt' });
  const type = select(LINK_TYPES.map((t): [string, string] => [t, TYPE_LABEL[t] ?? t]), 'EA', { 'aria-label': 'Art der Abhängigkeit' });
  const lag = h('input', { type: 'number', min: String(-REL_LIMITS.lag), max: String(REL_LIMITS.lag), step: '1', value: '0' });
  root.append(h('section', { id: 'links' }, h('h2', {}, 'Abhängigkeiten zwischen Objekten'), linkBox,
    h('div', { className: 'toolbar' }, field('Vorgänger', from), field('Art', type), field('Nachfolger', to), field('Versatz in Arbeitstagen', lag),
      button('+ Abhängigkeit', () => run(async () => {
        const days = Number(lag.value);
        if (!Number.isInteger(days) || Math.abs(days) > REL_LIMITS.lag) throw Error('Der Versatz muss eine ganze Zahl sein.');
        if (from.value === to.value) throw Error('Ein Objekt kann nicht von sich selbst abhängen.');
        if (rel.links.some((l) => l.from === from.value && l.to === to.value)) throw Error('Diese Abhängigkeit gibt es schon.');
        if (wouldCycle(rel.links, from.value, to.value)) throw Error(`${from.value} → ${to.value} würde einen Zyklus bilden.`);
        rel.links.push({ from: from.value, to: to.value, type: type.value, lag: days });
        drawLinks();
      })))));

  drawBlocks(); drawAssign(); drawLinks();

  root.append(h('div', { className: 'toolbar' },
    button('Struktur speichern', () => run(async () => {
      await pt['setRelations']!(open.uuid, open.revision, rel.blocks.length || rel.links.length || rel.plan || rel.agile || rel.audiences || rel.risks || rel.mgmt ? rel : null);
      await reload();
    }, '✓ Struktur gespeichert'), { className: 'primary' }),
    button('Struktur entfernen', () => run(async () => {
      if (!confirm('Alle Themenblöcke und Abhängigkeiten dieses Projekts entfernen? Die Werte bleiben erhalten.')) return;
      await pt['setRelations']!(open.uuid, open.revision, null);
      await reload();
    }, '✓ Struktur entfernt'))));
}
