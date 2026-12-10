// Sections of phases L–O: Gantt/baseline (Termine), points/burndown (Agil), teams/profiles (Delegationen), the view "Ressourcen".
import { sprintsOf, velocity } from '../domain/v2/agile.js';
import { planOf } from '../domain/v2/planning.js';
import { capacityOf, type Period } from '../domain/v2/capacity.js';
import { budgetOf, burndown, compareBaseline, COST_KINDS, costsOf, isEmptyManagement, loads, pointsOf, riskMatrix, type Absence, type Assignment, type BudgetLine, type Management, type Resource } from '../domain/v2/management.js';
import { emptyRelations, type Relations } from '../domain/v2/relations.js';
import { riskLevel } from '../domain/v2/reporting.js';
import { pt, reload, run, state } from './context.js';
import { button, field, h, select, table } from './dom.js';
import { tip } from './help.js';

const NONE = '';
const de = (iso: string) => (iso ? iso.split('-').reverse().join('.') : '');
const money = (n: number) => n.toLocaleString('de-DE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const SVG = 'http://www.w3.org/2000/svg';
function svg(tag: string, attrs: Record<string, string | number>, ...kids: (Node | string)[]): SVGElement {
  const n = document.createElementNS(SVG, tag);
  for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, String(v));
  n.append(...kids);
  return n as SVGElement;
}

/** Saves a change of the management data together with the other relations. */
export async function saveMgmt(patch: Partial<Management>, keepView = false) {
  const open = state.open!;
  const rel: Relations = structuredClone(open.data.rel ?? emptyRelations());
  const mgmt: Management = { ...(rel.mgmt ?? {}), ...patch };
  for (const k of Object.keys(mgmt) as (keyof Management)[]) { const v = mgmt[k]; if (Array.isArray(v) ? !v.length : v === undefined) delete mgmt[k]; }
  if (isEmptyManagement(mgmt)) delete rel.mgmt; else rel.mgmt = mgmt;
  const empty = !rel.blocks.length && !rel.links.length && !rel.plan && !rel.agile && !rel.audiences && !rel.risks && !rel.mgmt && !rel.tracking;
  const saved = await pt['setRelations']!(open.uuid, open.revision, empty ? null : rel);
  // keepView: an open form stays as it is; only the stored state it holds is brought up to date
  if (!keepView) return reload();
  open.revision = saved.revision;
  if (empty) delete open.data.rel; else open.data.rel = rel;
}

export interface Col<T> { key: keyof T & string; label: string; type: 'text' | 'number' | 'select'; options?: [string, string][] }
/** An editable table of rows; `read()` returns the current rows. Rows get a new id from `blank`. */
export function listEditor<T extends object>(title: string, items: T[], cols: Col<T>[], blank: () => T, onSave: (rows: T[]) => Promise<unknown>, extra?: HTMLElement[]) {
  const rows: T[] = structuredClone(items);
  const body = h('div');
  const draw = () => body.replaceChildren(rows.length ? table(cols.map((c) => c.label), rows.map((r, i) => [
    ...cols.map((c) => {
      const label = `${title}: ${c.label} ${i + 1}`;
      if (c.type === 'select') return select(c.options ?? [], (r as any)[c.key], { 'aria-label': label, onchange: (e: Event) => { (r as any)[c.key] = (e.target as HTMLSelectElement).value; } });
      return h('input', { type: c.type === 'number' ? 'number' : 'text', min: c.type === 'number' ? '0' : undefined, step: c.type === 'number' ? 'any' : undefined, value: String((r as any)[c.key] ?? ''), maxLength: 200, 'aria-label': label,
        onchange: (e: Event) => { const v = (e.target as HTMLInputElement).value; (r as any)[c.key] = c.type === 'number' ? Number(v.replace(',', '.')) : v; } });
    }),
    button('Entfernen', () => { rows.splice(i, 1); draw(); }, { 'aria-label': `${title} ${i + 1} entfernen` })]), title + ', Tabelle') : h('p', { className: 'muted' }, 'Noch keine Einträge.'));
  draw();
  return h('section', { 'aria-label': title }, h('h3', {}, title), body, h('div', { className: 'toolbar' },
    button('+ Hinzufügen', () => { rows.push(blank()); draw(); }, { 'aria-label': title + ' hinzufügen' }),
    button('Speichern', () => run(() => onSave(rows), '✓ ' + title + ' gespeichert'), { className: 'primary', 'aria-label': title + ' speichern' }), ...(extra ?? [])));
}
export const nextId = (prefix: string, ids: string[]) => { let n = 1; while (ids.includes(prefix + n)) n++; return prefix + n; };

// ---------------------------------------------------------------- Phase M: Gantt, Netzplan, Baseline
export function ganttSection(root: HTMLElement) {
  const open = state.open!, { data } = open;
  const plan = planOf(data);
  if (!plan || !plan.rows.length) return;
  const rows = [...plan.rows].sort((a, b) => a.startIndex - b.startIndex || a.id.localeCompare(b.id));
  const shown = rows.slice(0, 120);
  const t0 = Date.parse(rows.reduce((m, r) => (r.start < m ? r.start : m), rows[0]!.start) + 'T00:00:00Z');
  const t1 = Date.parse(rows.reduce((m, r) => (r.end > m ? r.end : m), rows[0]!.end) + 'T00:00:00Z');
  const span = Math.max(1, Math.round((t1 - t0) / 86400000) + 1), W = 720, L = 150, RH = 22, scale = (W - L - 10) / span;
  const day = (iso: string) => Math.round((Date.parse(iso + 'T00:00:00Z') - t0) / 86400000);
  const chart = svg('svg', { role: 'img', viewBox: `0 0 ${W} ${shown.length * RH + 30}`, width: '100%', 'aria-label': `Gantt-Diagramm mit ${shown.length} Objekten, Projektende ${de(plan.projectEnd)}. Dieselben Werte stehen in der Tabelle darunter.` },
    svg('text', { x: L, y: 12, 'font-size': 11, fill: 'currentColor' }, de(rows[0]!.start === rows.reduce((m, r) => (r.start < m ? r.start : m), rows[0]!.start) ? rows[0]!.start : '')),
    ...shown.flatMap((r, i) => [
      svg('text', { x: 4, y: 30 + i * RH + 12, 'font-size': 11, fill: 'currentColor' }, r.id),
      svg('rect', { x: L + day(r.start) * scale, y: 22 + i * RH, width: Math.max(3, (day(r.end) - day(r.start) + 1) * scale), height: RH - 8, rx: 3, fill: r.critical ? '#b00020' : '#1a5fb4', stroke: 'currentColor', 'stroke-width': 0.5 }),
    ]));
  root.append(h('section', { id: 'gantt', 'aria-label': 'Gantt-Diagramm' }, h('h2', {}, 'Gantt-Diagramm'),
    h('p', { className: 'muted' }, 'Rot: kritischer Pfad. ' + (rows.length > shown.length ? `Gezeigt werden die ersten ${shown.length} von ${rows.length} Objekten; die Tabelle „Berechneter Terminplan“ enthält alle. ` : ''), tip('gantt')), chart));

  // network: predecessor and successor of every object (text alternative to a diagram), longest chain first
  const links = data.rel?.links ?? [];
  const pre = new Map<string, string[]>(), suc = new Map<string, string[]>();
  for (const l of links) { (suc.get(l.from) ?? suc.set(l.from, []).get(l.from)!).push(l.to); (pre.get(l.to) ?? pre.set(l.to, []).get(l.to)!).push(l.from); }
  root.append(h('section', { id: 'network', 'aria-label': 'Netzplan' }, h('h2', {}, 'Netzplan'),
    h('p', { className: 'muted' }, 'Jeder Knoten mit Vorgängern, Nachfolgern, frühestem Start/Ende und Puffer. Kritische Knoten sind markiert.'),
    table(['Objekt', 'Vorgänger', 'Nachfolger', 'Start', 'Ende', 'Puffer', 'Kritisch'], rows.slice(0, 300).map((r) => [r.id, (pre.get(r.id) ?? []).join(', ') || '–', (suc.get(r.id) ?? []).join(', ') || '–', de(r.start), de(r.end), String(r.float), r.critical ? 'ja' : 'nein']), 'Netzplan, Tabelle')));

  // baselines
  const baselines = data.rel?.mgmt?.baselines ?? [];
  const pick = select([[NONE, '– Baseline wählen –'], ...baselines.map((b): [string, string] => [b.id, `${b.name} (${b.at.slice(0, 10)})`])], NONE, { 'aria-label': 'Baseline zum Vergleich' });
  const name = h('input', { type: 'text', maxLength: 80, placeholder: 'z. B. Start' });
  const result = h('div');
  pick.onchange = () => {
    const b = baselines.find((x) => x.id === pick.value);
    if (!b) { result.replaceChildren(); return; }
    const diff = compareBaseline(b, plan.rows.map((r) => ({ id: r.id, start: r.start, end: r.end })));
    const late = diff.filter((d) => d.shiftDays > 0).length;
    result.replaceChildren(h('p', { role: 'status' }, `${diff.length} Objekte verglichen, ${late} enden später als geplant, Projektende jetzt ${de(plan.projectEnd)}.`),
      table(['Objekt', 'Baseline Start', 'Baseline Ende', 'Jetzt Start', 'Jetzt Ende', 'Verschiebung des Endes (Tage)'], diff.slice(0, 300).map((d) => [d.object, de(d.baseStart), de(d.baseEnd), de(d.start), de(d.end), (d.shiftDays > 0 ? '+' : '') + d.shiftDays]), 'Vergleich mit der Baseline'));
  };
  root.append(h('section', { id: 'baselines', 'aria-label': 'Baseline' }, h('h2', {}, 'Baseline'),
    h('p', { className: 'muted' }, 'Eine Baseline hält die berechneten Termine fest, damit spätere Verschiebungen sichtbar werden. ', tip('baseline')),
    h('div', { className: 'toolbar' }, field('Name der neuen Baseline', name), button('Aktuelle Termine als Baseline speichern', () => run(async () => {
      if (!name.value.trim()) throw Error('Bitte einen Namen für die Baseline eingeben.');
      const used = baselines.map((b) => b.id);
      const dates = Object.fromEntries(plan.rows.map((r) => [r.id, [r.start, r.end] as [string, string]]));
      await saveMgmt({ baselines: [...baselines, { id: nextId('BL', used), name: name.value.trim(), at: new Date().toISOString(), dates }] });
    }, '✓ Baseline gespeichert'))),
    field('Vergleichen mit', pick), result,
    ...(baselines.length ? [button('Alle Baselines löschen', () => run(async () => { if (!confirm('Alle Baselines löschen?')) return; await saveMgmt({ baselines: [] }); }, '✓ Baselines gelöscht'))] : [])));
}

// ---------------------------------------------------------------- Phase N: points, capacity, burndown
export function agileExtras(root: HTMLElement) {
  const open = state.open!, { data } = open;
  const cfg = structuredClone(data.rel?.mgmt?.agile ?? { capacity: {} });
  const sprints = data.rel?.agile?.sprints ?? [];
  const col = select([[NONE, '– keine Story Points –'], ...data.headers.map((n, i): [string, string] => [String(i), n])], cfg.pointsCol === undefined ? NONE : String(cfg.pointsCol), { 'aria-label': 'Feld mit den Story Points' });
  const owner = h('input', { type: 'text', maxLength: 200, value: cfg.owner ?? '', 'aria-label': 'Product Owner' }), master = h('input', { type: 'text', maxLength: 200, value: cfg.master ?? '', 'aria-label': 'Scrum Master' });
  const caps = sprints.map((s) => h('input', { type: 'number', min: '0', step: 'any', value: cfg.capacity[s.id] === undefined ? '' : String(cfg.capacity[s.id]), 'aria-label': 'Kapazität (Punkte) von ' + s.id }));
  root.append(h('section', { id: 'agile-metrics', 'aria-label': 'Story Points und Kapazität' }, h('h2', {}, 'Story Points und Kapazität'),
    h('p', { className: 'muted' }, 'Wählen Sie das Feld, in dem die Punkte stehen. Daraus berechnet die App Burndown und Velocity. ', tip('burndown')),
    h('div', { className: 'grid' }, field('Feld mit den Story Points', col), field('Product Owner', owner), field('Scrum Master', master),
      ...sprints.map((s, i) => field('Kapazität (Punkte) von ' + s.id, caps[i]!))),
    button('Punkte-Einstellungen speichern', () => run(async () => {
      const capacity: Record<string, number> = {};
      sprints.forEach((s, i) => { if (caps[i]!.value !== '') capacity[s.id] = Number(caps[i]!.value.replace(',', '.')); });
      await saveMgmt({ agile: { capacity, ...(col.value !== NONE ? { pointsCol: Number(col.value) } : {}), ...(owner.value.trim() ? { owner: owner.value.trim() } : {}), ...(master.value.trim() ? { master: master.value.trim() } : {}) } });
    }, '✓ Punkte-Einstellungen gespeichert'), { className: 'primary' })));

  const points = pointsOf(data);
  if (data.rel?.mgmt?.agile?.pointsCol === undefined || !sprints.length) return;
  const today = new Date().toISOString().slice(0, 10);
  const info = sprintsOf(data, today);
  const doneIds = (id: string) => new Set(Object.entries(data.rel?.agile?.sprintOf ?? {}).filter(([, s]) => s === id).map(([o]) => o));
  const status = data.rel?.agile?.board ? data.rel.agile.board.statusCol : -1;
  const doneNames = new Set((data.rel?.agile?.board?.columns ?? []).filter((c) => c.done).map((c) => c.name));
  const valueOf = (id: string, c: number) => data.rows.find((r) => r[data.id]!.trim() === id)?.[c] ?? '';
  const sections = info.map((s) => {
    const ids = doneIds(s.id);
    let total = 0, done = 0;
    for (const id of ids) { const p = points.get(id) ?? 0; total += p; if (status >= 0 && doneNames.has(valueOf(id, status))) done += p; }
    const series = burndown(total, done, s.start, s.end, today);
    const W = 480, H = 140, max = Math.max(1, total), x = (i: number) => 30 + (i * (W - 40)) / Math.max(1, series.length - 1), y = (v: number) => 10 + (H - 30) * (1 - v / max);
    const ideal = series.map((p, i) => `${x(i)},${y(p.ideal)}`).join(' '), real = series.filter((p) => !Number.isNaN(p.remaining)).map((p) => `${x(series.indexOf(p))},${y(p.remaining)}`).join(' ');
    const chart = svg('svg', { role: 'img', viewBox: `0 0 ${W} ${H}`, width: '100%', 'aria-label': `Burndown von ${s.id}: ${total} Punkte geplant, ${done} erledigt, ${total - done} offen.` },
      svg('polyline', { points: ideal, fill: 'none', stroke: 'currentColor', 'stroke-dasharray': '4 3', 'stroke-width': 1 }),
      ...(real ? [svg('polyline', { points: real, fill: 'none', stroke: '#1a5fb4', 'stroke-width': 2 })] : []));
    return { s, total, done, chart };
  });
  const v = velocity(info);
  root.append(h('section', { id: 'burndown', 'aria-label': 'Burndown und Velocity' }, h('h2', {}, 'Burndown und Velocity'),
    h('p', { role: 'status' }, v === null ? 'Velocity: noch kein beendeter Sprint.' : `Velocity (Objekte je beendetem Sprint, Ø): ${v}.`),
    ...sections.map(({ s, total, done, chart }) => h('div', {}, h('h3', {}, 'Sprint ' + s.id), chart,
      h('p', {}, `${total} Punkte geplant, ${done} erledigt, ${total - done} offen` + (cfg.capacity[s.id] !== undefined ? `; Kapazität ${cfg.capacity[s.id]}` + (total > cfg.capacity[s.id]! ? ' – überplant.' : '.') : '.'))))));
}

// ---------------------------------------------------------------- Phase L: teams and delegation profiles
export function delegationExtras(root: HTMLElement) {
  const m = state.open!.data.rel?.mgmt;
  root.append(
    listEditor('Teams', m?.teams ?? [], [{ key: 'name', label: 'Name', type: 'text' }, { key: 'members', label: 'Mitglieder', type: 'text' }],
      () => ({ id: nextId('T', (m?.teams ?? []).map((t) => t.id)), name: '', members: '' }), (rows) => {
        const used = new Set<string>(); const fixed = rows.map((r) => { let id = r.id; if (used.has(id)) { let n = 1; while (used.has('T' + n)) n++; id = 'T' + n; } used.add(id); return { ...r, id }; });
        return saveMgmt({ teams: fixed.filter((r) => r.name.trim()) });
      }),
    h('section', { 'aria-label': 'Gespeicherte Delegationsprofile' }, h('h3', {}, 'Delegationsprofile'),
      h('p', { className: 'muted' }, 'Ein Profil merkt sich je Feld „Ausfüllen“, „Nur lesen“ oder „Nicht mitgeben“. Sie legen es beim Delegieren an und wenden es dort wieder an. ', tip('profiles')),
      (m?.profiles ?? []).length ? table(['Profil', 'Felder', 'Aktion'], m!.profiles!.map((p) => [p.name, Object.entries(p.modes).map(([k, v]) => `${k}: ${v === 'write' ? 'ausfüllen' : v === 'read' ? 'lesen' : 'weglassen'}`).join('; '),
        button('Profil löschen', () => run(async () => { await saveMgmt({ profiles: m!.profiles!.filter((x) => x.id !== p.id) }); }, '✓ Profil gelöscht'), { 'aria-label': 'Profil löschen ' + p.name })]), 'Delegationsprofile')
        : h('p', { className: 'muted' }, 'Noch kein Profil gespeichert.')));
}

// ---------------------------------------------------------------- Phase O: the view "Ressourcen"
/** Turns the text inputs of optional columns into numbers; empty optional values are left out. */
function optional<T extends object>(row: T, numbers: (keyof T)[], texts: (keyof T)[] = []): T {
  const out = { ...row } as Record<keyof T, unknown>;
  for (const k of [...numbers, ...texts]) if (out[k] === undefined || String(out[k]).trim() === '') delete out[k];
  for (const k of numbers) if (out[k] !== undefined) out[k] = Number(String(out[k]).replace(',', '.'));
  return out as T;
}
function capacitySection(root: HTMLElement) {
  const { data } = state.open!, body = h('div');
  const period = select(['Tag', 'Woche', 'Monat'].map((p): [string, string] => [p, p]), 'Woche', { 'aria-label': 'Zeitraum der Auslastung', onchange: () => draw() });
  const draw = () => {
    const c = capacityOf(data, period.value as Period);
    body.replaceChildren(...(c.problems.length ? [h('ul', { className: 'errors' }, ...c.problems.slice(0, 20).map((p) => h('li', {}, p)))] : []),
      c.rows.length ? table(['Ressource', 'Zeitraum', 'Bedarf (Std.)', 'Kapazität (Std.)', 'Überlast', 'Überlastete Tage'], c.rows.slice(0, 500).map((r) => [r.resource, r.period, String(r.demand), String(r.capacity), r.over ? 'ja' : 'nein', String(r.overDays)]), 'Auslastung über die Zeit, Tabelle') : h('p', { className: 'muted' }, 'Kein offener Bedarf berechnet.'));
  };
  draw();
  root.append(h('section', { id: 'capacity', 'aria-label': 'Auslastung über die Zeit' }, h('h3', {}, 'Auslastung über die Zeit'), field('Zeitraum', period), body));
}
export function resourcesView(root: HTMLElement) {
  const open = state.open!, { data } = open;
  const m = data.rel?.mgmt;
  const objects = data.rows.map((r): [string, string] => [r[data.id]!.trim(), r[data.id]!.trim() + (r[data.label] && data.label !== data.id ? ' ' + r[data.label] : '')]);
  root.append(h('p', { className: 'muted' }, 'Ressourcen, Zuordnung von Stunden zu Objekten, Budget und Risikomatrix. Die Auslastung ist die Summe der Stunden gegen die verfügbaren Stunden. ', tip('resources')));

  root.append(listEditor<Resource>('Ressourcen', m?.resources ?? [], [{ key: 'name', label: 'Name', type: 'text' }, { key: 'capacity', label: 'Verfügbar (Stunden)', type: 'number' }, { key: 'rate', label: 'Satz je Stunde', type: 'number' }, { key: 'perDay', label: 'Stunden je Arbeitstag', type: 'text' }, { key: 'days', label: 'Arbeitstage (z. B. 1;2;3)', type: 'text' }],
    () => ({ id: nextId('R', (m?.resources ?? []).map((r) => r.id)), name: '', capacity: 0, rate: 0 }), (rows) => {
      const keep = rows.filter((r) => r.name.trim()).map((r) => optional(r, ['perDay'], ['days']));
      const ids = new Set(keep.map((r) => r.id));
      return saveMgmt({ resources: keep, assignments: (m?.assignments ?? []).filter((a) => ids.has(a.resource)), absences: (m?.absences ?? []).filter((a) => ids.has(a.resource)) });
    }));
  const resources = (m?.resources ?? []).map((r): [string, string] => [r.id, r.name]);
  if (resources.length) {
    root.append(listEditor<Assignment>('Zuordnung', m?.assignments ?? [], [{ key: 'object', label: 'Objekt', type: 'select', options: objects.slice(0, 2000) }, { key: 'resource', label: 'Ressource', type: 'select', options: resources }, { key: 'hours', label: 'Stunden', type: 'number' }, { key: 'actual', label: 'Ist-Stunden', type: 'text' }, { key: 'remaining', label: 'Reststunden', type: 'text' }],
      () => ({ object: objects[0]?.[0] ?? '', resource: resources[0]![0], hours: 0 }), (rows) => saveMgmt({ assignments: rows.map((r) => optional(r, ['actual', 'remaining'])) })));
    root.append(listEditor<Absence>('Abwesenheiten', m?.absences ?? [], [{ key: 'resource', label: 'Ressource', type: 'select', options: resources }, { key: 'from', label: 'Von', type: 'text' }, { key: 'to', label: 'Bis', type: 'text' }, { key: 'reason', label: 'Grund', type: 'text' }],
      () => ({ resource: resources[0]![0], from: '', to: '' }), (rows) => saveMgmt({ absences: rows.map((r) => optional(r, [], ['reason'])) })));
    const l = loads(m);
    root.append(h('section', { id: 'load', 'aria-label': 'Auslastung' }, h('h3', {}, 'Auslastung'),
      h('p', { role: 'status' }, `${l.filter((x) => x.over).length} von ${l.length} Ressourcen überlastet.`),
      table(['Ressource', 'Zugeordnet (Std.)', 'Verfügbar (Std.)', 'Auslastung', 'Kosten'], l.map((x) => [x.resource.name, String(x.hours), String(x.capacity), x.capacity ? Math.round((x.hours / x.capacity) * 100) + ' %' + (x.over ? ' – überlastet' : '') : '–', money(x.cost)]), 'Auslastung der Ressourcen')));
  }

  if (resources.length) capacitySection(root);

  root.append(listEditor<BudgetLine>('Budget', m?.budget ?? [], [{ key: 'name', label: 'Position', type: 'text' }, { key: 'planned', label: 'Plan', type: 'number' }, { key: 'actual', label: 'Ist', type: 'number' },
    { key: 'baseline', label: 'Baseline', type: 'text' }, { key: 'committed', label: 'Obligo', type: 'text' }, { key: 'remaining', label: 'Erwarteter Rest', type: 'text' },
    { key: 'kind', label: 'Kostenart', type: 'select', options: [['', '–'], ...COST_KINDS.map((k): [string, string] => [k, k])] }, { key: 'object', label: 'Objekt', type: 'select', options: [['', '–'], ...objects.slice(0, 2000)] },
    { key: 'block', label: 'Themenblock', type: 'select', options: [['', '–'], ...(data.rel?.blocks ?? []).map((x): [string, string] => [x.id, x.name])] }],
    () => ({ id: nextId('B', (m?.budget ?? []).map((b) => b.id)), name: '', planned: 0, actual: 0 }), (rows) => saveMgmt({ budget: rows.filter((r) => r.name.trim()).map((r) => optional(r, ['baseline', 'committed', 'remaining'], ['kind', 'object', 'block'])) })));
  const b = budgetOf(data);
  root.append(h('section', { id: 'budget-sum', 'aria-label': 'Budgetübersicht' }, h('h3', {}, 'Budgetübersicht'),
    table(['Planbudget', 'Sachkosten Ist', 'Personalkosten Plan', 'Personalkosten Ist', 'Obligo', 'Restkosten', 'Erwartete Gesamtkosten', 'Abweichung (Plan − erwartet)'],
      [[...[b.planned, b.actual, b.staffPlan, b.staffActual, b.committed, b.remaining, b.expected].map(money), money(b.variance) + (b.variance < 0 ? ' – Überschreitung' : '')]], 'Budgetübersicht, Tabelle')));
  root.append(h('section', { id: 'costs', 'aria-label': 'Kosten je Ebene' }, h('h3', {}, 'Kosten je Ebene'),
    table(['Ebene', 'Planbudget', 'Baseline', 'Sachkosten Ist', 'Obligo', 'Restkosten', 'Personal Plan', 'Personal Ist', 'Material', 'Extern', 'Erwartete Gesamtkosten', 'Abweichung'],
      costsOf(data).slice(0, 500).map((c) => [c.scope, ...[c.planned, c.baseline, c.actual, c.committed, c.remaining, c.staffPlan, c.staffActual, c.material, c.external, c.expected, c.variance].map(money)]), 'Kosten je Ebene, Tabelle')));

  const risks = data.rel?.risks ?? [];
  const grid = riskMatrix(risks), labels = ['Hoch', 'Mittel', 'Niedrig'], cols = ['Niedrig', 'Mittel', 'Hoch'];
  root.append(h('section', { id: 'risk-matrix', 'aria-label': 'Risikomatrix' }, h('h3', {}, 'Risikomatrix'),
    risks.length ? table(['Auswirkung \\ Wahrscheinlichkeit', ...cols], grid.map((row, i) => [labels[i]!, ...row.map((ids, j) => (ids.length ? ids.map((id) => id + ' (' + riskLevel(risks.find((r) => r.id === id)!) + ')').join(', ') : '–'))]), 'Risikomatrix, Tabelle')
      : h('p', { className: 'muted' }, 'Noch keine Risiken. Erfassen Sie sie in der Ansicht „Berichte“.')));

  root.append(h('p', { className: 'muted' }, 'Eine Projektvorlage legen Sie unter „Beispiele & Vorlagen“ an.'));
}
