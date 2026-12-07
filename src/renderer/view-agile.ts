// "Agil": Kanban board with WIP limits, Scrum sprints and the backlog of the open project (V2).
import { LANE_KINDS } from '../domain/v2/relations.js';
import { asOf, flowEvents, flowOf, type FlowEvent } from '../domain/v2/flow.js';
import { backlogOf, boardOf, burnOf, sprintsOf, velocity } from '../domain/v2/agile.js';
import { AGILE_LIMITS, emptyAgile, emptyRelations, type Agile, type Relations } from '../domain/v2/relations.js';
import { pt, reload, run, state } from './context.js';
import { button, field, h, select, table } from './dom.js';
import { tip } from './help.js';
import { agileExtras } from './view-mgmt.js';

const NONE = '';
const de = (iso: string) => iso.split('-').reverse().join('.');
const addDays = (iso: string, n: number) => new Date(Date.parse(iso + 'T00:00:00Z') + n * 86400000).toISOString().slice(0, 10);

export function agileView(root: HTMLElement) {
  const open = state.open!, { data } = open;
  const agile: Agile = structuredClone(data.rel?.agile ?? emptyAgile());
  const today = new Date().toISOString().slice(0, 10);
  const labelOf = new Map(data.rows.map((r) => [r[data.id]!.trim(), r[data.label]?.trim() ?? '']));
  const objects = [...labelOf.keys()];

  root.append(h('p', { className: 'muted' }, 'Kanban: Karten wandern durch die Werte einer Statusspalte, ein WIP-Limit begrenzt die Arbeit je Spalte. Scrum: Objekte werden Sprints zugeordnet, der Rest bildet den Backlog. ', tip('agile')));

  // ---- the board as saved
  const flowHost = h('div');
  const board = boardOf(data);
  const lane = (name: string, ids: string[], wip: number | undefined, over: boolean, canMove: boolean) => h('section', { className: 'card', 'aria-label': 'Spalte ' + name },
    h('h3', {}, name, h('span', { className: over ? 'pill bad' : 'pill' }, wip === undefined ? String(ids.length) : `${ids.length} von ${wip}`)),
    ...(over ? [h('p', { className: 'muted' }, 'WIP-Limit überschritten.')] : []),
    ...ids.map((id) => h('div', { className: 'toolbar' }, h('span', {}, id + (labelOf.get(id) && labelOf.get(id) !== id ? ' ' + labelOf.get(id) : '')),
      ...(canMove ? [select([[NONE, 'Verschieben nach …'], ...board!.lanes.filter((l) => l.name !== name).map((l): [string, string] => [l.name, l.name])], NONE, {
        'aria-label': `Karte ${id} verschieben nach`,
        onchange: (e: Event) => { const to = (e.target as HTMLSelectElement).value; if (to) void run(async () => { await pt['moveCard']!(open.uuid, id, to); await reload(); }, '✓ Karte verschoben'); } })] : []))));
  root.append(h('section', { id: 'kanban' }, h('h2', {}, 'Kanban-Board'),
    board ? h('div', { className: 'grid' }, ...board.lanes.map((l) => lane(l.name, l.ids, l.wip, l.over, true)), ...(board.other.length ? [lane('Ohne Spalte', board.other, undefined, false, true)] : []))
      : h('p', { className: 'muted' }, 'Noch kein Board. Wählen Sie unten eine Statusspalte und legen Sie Spalten an.')), flowHost);
  if (board) void run(async () => {
    const events = flowEvents(data, (await pt['history']!(open.uuid)) as FlowEvent[]);
    for (const s of data.rel!.agile!.sprints) {
      const days = burnOf(data, events, s.id, today);
      if (days.length) document.getElementById('sprints')?.append(table(['Tag', 'Umfang', 'Fertig (Burnup)', 'Offen (Burndown)', 'Unbekannt'], days.map((d) => [de(d.date), String(d.scope), String(d.done), String(d.open), String(d.unknown)]), `Verlauf Sprint ${s.id}`));
    }
    const f = flowOf(data, events, asOf(today));
    if (!f) return;
    const day = (s: string) => (s ? s.slice(0, 10).split('-').reverse().join('.') : '–'), n = (v: number | null) => (v === null ? '–' : String(v));
    flowHost.replaceChildren(h('section', { id: 'flow', 'aria-label': 'Durchfluss' }, h('h2', {}, 'Durchfluss'),
      h('p', { className: 'muted' }, `Nur aus aufgezeichneten Statuswechseln. Durchlaufzeit (ab erstem Wechsel) im Mittel: ${n(f.averageLead)} Tage, Bearbeitungszeit: ${n(f.averageCycle)} Tage. Durchsatz je Woche: ${f.throughput.map(([w, c]) => `${w}: ${c}`).join(', ') || '–'}.`
        + (f.truncated ? ' Die Historie ist an ihrer Grenze; ältere Wechsel fehlen.' : '') + (f.gaps.length ? ` Lücken: ${f.gaps.slice(0, 5).join(' ')}` : '') + ` Stichtag: ${today.split('-').reverse().join('.')}.`),
      ...(f.rows.length ? [table(['Objekt', 'Erster Wechsel', 'Begonnen', 'Fertig', 'Durchlauf (Tage)', 'Bearbeitung (Tage)', 'Blockiert (Tage)', 'Wieder geöffnet', 'Alter offen (Tage)'],
        f.rows.slice(0, 500).map((r) => [r.object, day(r.first), day(r.started), day(r.finished), n(r.leadDays), n(r.cycleDays), String(r.blockedDays), String(r.reopened), n(r.ageDays)]), 'Durchfluss je Objekt')] : [h('p', { className: 'muted' }, 'Noch keine Statuswechsel aufgezeichnet.')])));
  });

  // ---- board setup
  const statusCol = select([[NONE, '– kein Board –'], ...data.headers.map((n, i): [string, string] => [String(i), n])], agile.board ? String(agile.board.statusCol) : NONE, { 'aria-label': 'Statusspalte des Boards' });
  const colBox = h('div');
  const drawCols = () => {
    colBox.replaceChildren(...(agile.board?.columns ?? []).map((c, i) => h('div', { className: 'toolbar' },
      field('Spalte', h('input', { type: 'text', value: c.name, maxLength: 60, 'aria-label': 'Name der Spalte ' + (i + 1), onchange: (e: Event) => { c.name = (e.target as HTMLInputElement).value.trim(); } })),
      field('WIP-Limit (leer = keins)', h('input', { type: 'number', min: '1', max: String(AGILE_LIMITS.wip), value: c.wip === undefined ? '' : String(c.wip), 'aria-label': 'WIP-Limit der Spalte ' + (i + 1),
        onchange: (e: Event) => { const v = (e.target as HTMLInputElement).value; if (v) c.wip = Number(v); else delete c.wip; } })),
      field('Art der Spalte', select([['', '– Vorgabe –'], ...LANE_KINDS.map((k): [string, string] => [k, k])], c.kind ?? '', { 'aria-label': 'Art der Spalte ' + (i + 1), onchange: (e: Event) => { const v = (e.target as HTMLSelectElement).value; if (v) c.kind = v as 'aktiv'; else delete c.kind; } })),
      h('label', { className: 'check' }, h('input', { type: 'checkbox', checked: !!c.done, 'aria-label': 'Spalte ' + (i + 1) + ' gilt als fertig', onchange: (e: Event) => { if ((e.target as HTMLInputElement).checked) c.done = true; else delete c.done; } }), 'gilt als fertig'),
      button('Spalte entfernen', () => { agile.board!.columns.splice(i, 1); drawCols(); }, { 'aria-label': 'Spalte entfernen ' + (i + 1) }))));
  };
  statusCol.onchange = () => {
    if (statusCol.value === NONE) { delete agile.board; } else {
      const col = Number(statusCol.value);
      if (!agile.board) {
        // suggest the distinct values of that column as columns
        const values = [...new Set(data.rows.map((r) => (r[col] ?? '').trim()).filter(Boolean))].slice(0, AGILE_LIMITS.columns);
        agile.board = { statusCol: col, columns: (values.length ? values : ['Offen', 'In Arbeit', 'Fertig']).map((name) => ({ name })) };
      } else agile.board.statusCol = col;
    }
    drawCols();
  };
  root.append(h('section', {}, h('h2', {}, 'Board einrichten'), field('Statusspalte', statusCol), colBox,
    button('+ Spalte', () => { if (!agile.board) throw Error('Zuerst eine Statusspalte wählen.'); agile.board.columns.push({ name: 'Neue Spalte ' + (agile.board.columns.length + 1) }); drawCols(); })));
  drawCols();

  // ---- sprints
  const sprintBox = h('div'), assignBox = h('div');
  const drawSprints = () => {
    sprintBox.replaceChildren(...agile.sprints.map((s, i) => h('div', { className: 'toolbar' }, h('strong', {}, s.id),
      field('Ziel', h('input', { type: 'text', value: s.goal, maxLength: AGILE_LIMITS.text, 'aria-label': 'Ziel von Sprint ' + s.id, onchange: (e: Event) => { s.goal = (e.target as HTMLInputElement).value; } })),
      field('Start', h('input', { type: 'date', value: s.start, 'aria-label': 'Start von Sprint ' + s.id, onchange: (e: Event) => { s.start = (e.target as HTMLInputElement).value; } })),
      field('Ende', h('input', { type: 'date', value: s.end, 'aria-label': 'Ende von Sprint ' + s.id, onchange: (e: Event) => { s.end = (e.target as HTMLInputElement).value; } })),
      button('Sprint entfernen', () => { agile.sprints.splice(i, 1); for (const o of Object.keys(agile.sprintOf)) if (agile.sprintOf[o] === s.id) delete agile.sprintOf[o]; drawSprints(); drawAssign(); }, { 'aria-label': 'Sprint entfernen ' + s.id }))));
  };
  const drawAssign = () => {
    assignBox.replaceChildren(table(['Objekt', 'Sprint'], objects.map((o) => [o + (labelOf.get(o) && labelOf.get(o) !== o ? ' ' + labelOf.get(o) : ''),
      select([[NONE, '– Backlog –'], ...agile.sprints.map((s): [string, string] => [s.id, s.id + (s.goal ? ': ' + s.goal : '')])], agile.sprintOf[o] ?? NONE,
        { 'aria-label': 'Sprint für ' + o, onchange: (e: Event) => { const v = (e.target as HTMLSelectElement).value; if (v) agile.sprintOf[o] = v; else delete agile.sprintOf[o]; } })]), 'Zuordnung zu Sprints'));
  };
  const stats = sprintsOf(data, today), v = velocity(stats);
  root.append(h('section', { id: 'sprints' }, h('h2', {}, 'Sprints'), sprintBox,
    button('+ Sprint', () => {
      if (agile.sprints.length >= AGILE_LIMITS.sprints) throw Error('Zu viele Sprints.');
      const last = [...agile.sprints].sort((a, b) => a.end.localeCompare(b.end)).pop();
      const start = last ? addDays(last.end, 1) : today;
      let n = agile.sprints.length; let id: string; do id = 'S' + ++n; while (agile.sprints.some((s) => s.id === id));
      agile.sprints.push({ id, goal: '', start, end: addDays(start, 13) });
      drawSprints(); drawAssign();
    }),
    stats.length ? table(['Sprint', 'Zeitraum', 'Stand', 'Objekte', 'Fertig', 'Offen', 'Fortschritt'], stats.map((s) => [s.id + (s.goal ? ': ' + s.goal : ''), `${de(s.start)} – ${de(s.end)}`, s.state, String(s.total), String(s.done), String(s.open), s.percent + ' %']), 'Sprint-Übersicht') : h('p', { className: 'muted' }, 'Noch keine Sprints gespeichert.'),
    h('p', { role: 'status' }, `Backlog: ${backlogOf(data).length} Objekt(e) ohne Sprint.` + (v === null ? '' : ` Durchschnittlich ${String(v).replace('.', ',')} fertige Objekte je beendetem Sprint.`) + (board ? '' : ' „Fertig“ ist erst nach einem Board mit einer Fertig-Spalte bekannt.'))));
  root.append(h('section', {}, h('h2', {}, 'Zuordnung der Objekte zu Sprints'), assignBox));
  drawSprints(); drawAssign();

  root.append(h('div', { className: 'toolbar' },
    button('Agil-Einstellungen speichern', () => run(async () => {
      const rel: Relations = { ...(structuredClone(data.rel) ?? emptyRelations()), agile };
      await pt['setRelations']!(open.uuid, open.revision, rel);
      await reload();
    }, '✓ Agil-Einstellungen gespeichert'), { className: 'primary' }),
    button('Agil-Einstellungen entfernen', () => run(async () => {
      if (!data.rel?.agile) return;
      if (!confirm('Board, Sprints und Zuordnung entfernen? Die Werte der Objekte bleiben erhalten.')) return;
      const rel: Relations = structuredClone(data.rel);
      delete rel.agile;
      await pt['setRelations']!(open.uuid, open.revision, rel.blocks.length || rel.links.length || rel.plan || rel.agile || rel.audiences || rel.risks || rel.mgmt ? rel : null);
      await reload();
    }, '✓ Agil-Einstellungen entfernt'))));
  agileExtras(root);
}
