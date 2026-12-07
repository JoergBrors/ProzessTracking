// "Termine": actual dates, forecast table and project milestones. Only the existing table and form components.
import { emptyRelations, type Relations } from '../domain/v2/relations.js';
import { captureOriginal, emptyTracking, forecastOf, milestonesOf, type Actual, type Milestone, type Tracking } from '../domain/v2/tracking.js';
import { pt, reload, run, state } from './context.js';
import { button, field, h, table } from './dom.js';
import { tip } from './help.js';
import { listEditor, nextId } from './view-mgmt.js';

const de = (iso: string) => (iso ? iso.split('-').reverse().join('.') : '');
const split = (s: string) => s.split(/[;,]/).map((x) => x.trim()).filter(Boolean);

async function save(change: (t: Tracking) => Tracking) {
  const open = state.open!;
  const rel: Relations = structuredClone(open.data.rel ?? emptyRelations());
  const next = change(rel.tracking ?? emptyTracking(new Date().toISOString().slice(0, 10)));
  rel.tracking = captureOriginal(open.data, next);
  await pt['setRelations']!(open.uuid, open.revision, rel);
  await reload();
}

interface EntryRow { object: string; start: string; end: string; remaining: string; target: string }
interface StoneRow { id: string; name: string; owner: string; due: string; baseline: string; actual: string; objects: string; blocks: string; steps: string; criteria: string; approved: string }

export function trackingSection(root: HTMLElement) {
  const { data } = state.open!;
  const t = data.rel?.tracking;
  const ids = data.rows.map((r) => r[data.id]!.trim());
  const statusDate = h('input', { type: 'date', value: t?.statusDate ?? new Date().toISOString().slice(0, 10) });

  root.append(h('section', { id: 'tracking', 'aria-label': 'Ist-Stand erfassen' }, h('h2', {}, 'Ist-Stand erfassen'),
    h('p', { className: 'muted' }, 'Ist-Termine, Restdauer und feste Zieltermine je Objekt. Daten im Format JJJJ-MM-TT. ', tip('tracking')),
    field('Stichtag', statusDate),
    listEditor<EntryRow>('Ist-Termine', Object.entries(t?.entries ?? {}).map(([object, a]) => ({ object, start: a.start ?? '', end: a.end ?? '', remaining: a.remaining === undefined ? '' : String(a.remaining), target: a.target ?? '' })),
      [{ key: 'object', label: 'Objekt', type: 'select', options: ids.map((i) => [i, i]) }, { key: 'start', label: 'Ist-Start', type: 'text' }, { key: 'end', label: 'Ist-Ende', type: 'text' },
        { key: 'remaining', label: 'Restdauer (AT)', type: 'text' }, { key: 'target', label: 'Zieltermin', type: 'text' }],
      () => ({ object: ids[0] ?? '', start: '', end: '', remaining: '', target: '' }),
      (rows) => {
        if (new Set(rows.map((r) => r.object)).size !== rows.length) throw new Error('Jedes Objekt darf nur eine Zeile haben.');
        const entries = Object.fromEntries(rows.map((r): [string, Actual] => [r.object, { ...(r.start.trim() ? { start: r.start.trim() } : {}), ...(r.end.trim() ? { end: r.end.trim() } : {}),
          ...(r.remaining.trim() ? { remaining: Number(r.remaining) } : {}), ...(r.target.trim() ? { target: r.target.trim() } : {}) }]));
        return save((x) => ({ ...x, statusDate: statusDate.value, entries }));
      })));

  const plan = forecastOf(data);
  if (plan?.rows.length) {
    root.append(h('section', { id: 'forecast', 'aria-label': 'Prognose' }, h('h2', {}, 'Prognose'),
      h('p', {}, `Prognostiziertes Projektende: ${de(plan.projectEnd)}.` + (t ? ` Stichtag: ${de(t.statusDate)}.` : ' Noch kein Ist-Stand erfasst.')),
      table(['Objekt', 'Stand', 'Ursprung', 'Baseline', 'Plan', 'Ist', 'Prognose', 'Dauer Plan/Rest/Ist', 'Abweichung (AT)', 'Gesamtpuffer', 'Freier Puffer', 'Zieltermin', 'Hinweis'],
        plan.rows.map((r) => {
          const span = (a: string, b: string) => (a ? `${de(a)} – ${b ? de(b) : 'offen'}` : '–');
          return [r.id, r.state, span(r.originalStart, r.originalEnd), span(r.baselineStart, r.baselineEnd), span(r.planStart, r.planEnd), span(r.actualStart, r.actualEnd), span(r.start, r.end),
            `${r.plannedDays} / ${r.remainingDays} / ${r.actualDays ?? '–'}`, String(r.variance), String(r.float), String(r.freeFloat), de(r.target) || '–', r.notes.join(' ')];
        }), 'Prognose je Objekt')));
  }

  const results = milestonesOf(data);
  root.append(h('section', { id: 'milestones', 'aria-label': 'Projekt-Meilensteine' }, h('h2', {}, 'Projekt-Meilensteine'),
    h('p', { className: 'muted' }, 'Mehrere Objekte, Themenblöcke und Prozessschritte durch Semikolon trennen. „erreicht“ gilt nur mit Ist-Datum und erfüllten Kriterien. ', tip('milestones')),
    ...(results.length ? [table(['ID', 'Name', 'Status', 'Fällig', 'Prognose', 'Abweichung (Tage)', 'Offene Kriterien'], results.map((r) => [r.milestone.id, r.milestone.name, r.state, de(r.milestone.due),
      de(r.forecast) || '–', r.variance === null ? '–' : String(r.variance), r.missing.slice(0, 10).join('; ') || '–']), 'Meilensteinstatus')] : []),
    listEditor<StoneRow>('Meilensteine pflegen', (t?.milestones ?? []).map((m) => ({ id: m.id, name: m.name, owner: m.owner, due: m.due, baseline: m.baseline ?? '', actual: m.actual ?? '', objects: m.objects.join('; '), blocks: m.blocks.join('; '), steps: m.steps.join('; '), criteria: m.criteria ?? '', approved: m.approved ? 'ja' : 'nein' })),
      [{ key: 'name', label: 'Name', type: 'text' }, { key: 'owner', label: 'Verantwortlich', type: 'text' }, { key: 'due', label: 'Fällig', type: 'text' }, { key: 'baseline', label: 'Baseline', type: 'text' }, { key: 'actual', label: 'Ist', type: 'text' },
        { key: 'objects', label: 'Objekte', type: 'text' }, { key: 'blocks', label: 'Themenblöcke', type: 'text' }, { key: 'steps', label: 'Prozessschritte', type: 'text' }, { key: 'criteria', label: 'Abnahmekriterium', type: 'text' },
        { key: 'approved', label: 'Bestätigt', type: 'select', options: [['nein', 'nein'], ['ja', 'ja']] }],
      () => ({ id: '', name: '', owner: '', due: statusDate.value, baseline: '', actual: '', objects: '', blocks: '', steps: '', criteria: '', approved: 'nein' }),
      (rows) => {
        const used = rows.map((r) => r.id).filter(Boolean);
        const milestones = rows.map((r): Milestone => {
          const id = r.id || nextId('MS', used);
          if (!r.id) used.push(id);
          const unknown = split(r.steps).filter((s) => !data.headers.includes(s));
          if (unknown.length) throw new Error(`Meilenstein „${r.name}“: Feld ${unknown.join(', ')} gibt es nicht.`);
          return { id, name: r.name.trim(), owner: r.owner.trim(), due: r.due.trim(), ...(r.baseline.trim() ? { baseline: r.baseline.trim() } : r.due.trim() ? { baseline: r.due.trim() } : {}), ...(r.actual.trim() ? { actual: r.actual.trim() } : {}),
            objects: split(r.objects), blocks: split(r.blocks), steps: split(r.steps), ...(r.criteria.trim() ? { criteria: r.criteria.trim() } : {}), ...(r.approved === 'ja' ? { approved: true } : {}) };
        });
        return save((x) => ({ ...x, statusDate: statusDate.value, milestones }));
      }, [button('Stichtag speichern', () => run(() => save((x) => ({ ...x, statusDate: statusDate.value })), '✓ Stichtag gespeichert'))])));
}
