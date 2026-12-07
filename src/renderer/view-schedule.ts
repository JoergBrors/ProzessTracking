// "Termine": working calendar, duration and date columns, and the calculated schedule with float and critical path (V2).
import { planOf } from '../domain/v2/planning.js';
import { defaultPlan, emptyRelations, type PlanConfig, type Relations } from '../domain/v2/relations.js';
import { pt, reload, run, state } from './context.js';
import { button, field, h, select, table } from './dom.js';
import { tip } from './help.js';
import { trackingSection } from './view-tracking.js';
import { ganttSection } from './view-mgmt.js';

const DAYS = ['Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag', 'Sonntag'];
const NONE = '';
const de = (iso: string) => (iso ? iso.split('-').reverse().join('.') : '');

export function scheduleView(root: HTMLElement) {
  const open = state.open!, { data } = open;
  const today = new Date().toISOString().slice(0, 10);
  const plan: PlanConfig = structuredClone(data.rel?.plan ?? defaultPlan(today));
  const columns = data.headers.map((name, i): [string, string] => [String(i), name]);

  root.append(h('p', { className: 'muted' }, 'Aus Dauer, Abhängigkeiten (Ansicht „Struktur“) und Kalender berechnet die App Start, Ende, Puffer und den kritischen Pfad. Die Zellen werden dabei nicht verändert. ', tip('schedule')));

  const start = h('input', { type: 'date', value: plan.start });
  const duration = select([[NONE, '– Standarddauer für alle –'], ...columns], plan.durationCol === null ? NONE : String(plan.durationCol));
  const dateCol = select([[NONE, '– keine –'], ...columns], plan.dateCol === null ? NONE : String(plan.dateCol));
  const defaultDays = h('input', { type: 'number', min: '0', max: '3650', step: '1', value: String(plan.defaultDays) });
  const days = DAYS.map((name, i) => h('input', { type: 'checkbox', checked: plan.workdays.includes(i + 1), 'aria-label': 'Arbeitstag ' + name }));
  const holidays = h('textarea', { rows: 4, 'aria-label': 'Feiertage', value: plan.holidays.join('\n') });
  holidays.value = plan.holidays.join('\n');
  const deadlines = h('input', { type: 'checkbox', checked: !!plan.deadlineWorkdays });
  const read = (): PlanConfig => ({
    ...(deadlines.checked ? { deadlineWorkdays: true } : {}),
    start: start.value, durationCol: duration.value === NONE ? null : Number(duration.value), dateCol: dateCol.value === NONE ? null : Number(dateCol.value),
    defaultDays: Number(defaultDays.value), workdays: days.flatMap((d, i) => (d.checked ? [i + 1] : [])),
    holidays: holidays.value.split(/[\s,;]+/).map((s) => s.trim()).filter(Boolean),
  });

  root.append(h('section', { id: 'plan-config' }, h('h2', {}, 'Planung festlegen'),
    h('div', { className: 'grid' }, field('Projektstart', start), field('Spalte mit der Dauer (Arbeitstage, 0 = Meilenstein)', duration),
      field('Spalte mit einem Termin (frühester Start, bei Meilensteinen fester Termin)', dateCol), field('Standarddauer (Arbeitstage)', defaultDays)),
    h('fieldset', {}, h('legend', {}, 'Arbeitstage'), ...days.map((d, i) => h('label', { className: 'check' }, d, DAYS[i]!))),
    field('Feiertage (ein Datum je Zeile, JJJJ-MM-TT)', holidays),
    h('label', { className: 'check' }, deadlines, 'Terminregeln zählen Arbeitstage statt Kalendertage')));

  root.append(h('div', { className: 'toolbar' },
    button('Terminplan speichern', () => run(async () => {
      const rel: Relations = { ...(structuredClone(data.rel) ?? emptyRelations()), plan: read() };
      await pt['setRelations']!(open.uuid, open.revision, rel);
      await reload();
    }, '✓ Terminplan gespeichert'), { className: 'primary' }),
    button('Terminplanung entfernen', () => run(async () => {
      if (!data.rel?.plan) return;
      if (!confirm('Die Planung (Kalender und Spalten) entfernen? Struktur und Werte bleiben erhalten.')) return;
      const rel: Relations = structuredClone(data.rel);
      delete rel.plan;
      await pt['setRelations']!(open.uuid, open.revision, rel.blocks.length || rel.links.length || rel.plan || rel.agile || rel.audiences || rel.risks || rel.mgmt || rel.tracking ? rel : null);
      await reload();
    }, '✓ Terminplanung entfernt'))));

  const result = planOf(data);
  if (!result) { root.append(h('p', { className: 'muted' }, 'Noch keine Planung gespeichert.')); return; }
  const rows = [...result.rows].sort((a, b) => a.startIndex - b.startIndex || a.id.localeCompare(b.id));
  root.append(h('section', { id: 'plan-result', 'aria-label': 'Berechneter Terminplan' }, h('h2', {}, 'Berechneter Terminplan'),
    h('p', { role: 'status' }, result.rows.length ? `Projektende: ${de(result.projectEnd)}. Kritischer Pfad: ${result.critical.length} Objekt(e).` : 'Kein Terminplan berechnet.'),
    ...(result.problems.length ? [h('ul', { className: 'errors' }, ...result.problems.slice(0, 20).map((p) => h('li', {}, p)))] : []),
    result.rows.length ? table(['Objekt', 'Name', 'Start', 'Ende', 'Puffer (Arbeitstage)', 'Kritisch', 'Hinweis'], rows.map((r) => [r.id, result.labels[r.id] ?? '', de(r.start), de(r.end), String(r.float),
      r.critical ? 'ja' : 'nein', r.notes.join(' ')]), 'Terminplan der Objekte') : h('p', {})));
  trackingSection(root);
  ganttSection(root);
}
