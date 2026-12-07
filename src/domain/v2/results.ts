// Calculated results as tables of the master workbook. Output only: the import ignores them and calculates again from the input sheets.
import type { ProjectData } from '../model.js';
import { todayKey } from '../values.js';
import { capacityOf, type Period } from './capacity.js';
import { overview } from './delegations.js';
import { burnOf } from './agile.js';
import { asOf, flowEvents, flowOf, type FlowEvent } from './flow.js';
import { costsOf } from './management.js';
import { forecastOf, milestonesOf } from './tracking.js';

export const RESULT_PREFIX = 'Ergebnis ';
export const RESULT_SHEETS: Record<string, string[]> = {
  'Ergebnis Termine': ['Objekt-ID', 'Stand', 'Ursprung Start', 'Ursprung Ende', 'Baseline Start', 'Baseline Ende', 'Plan Start', 'Plan Ende', 'Ist Start', 'Ist Ende', 'Prognose Start', 'Prognose Ende', 'Abweichung AT', 'Gesamtpuffer', 'Freier Puffer', 'Hinweis'],
  'Ergebnis Meilensteine': ['Meilenstein-ID', 'Name', 'Status', 'Fällig', 'Prognose', 'Abweichung Tage', 'Offene Kriterien'],
  'Ergebnis Kapazität': ['Zeitraumart', 'Ressource', 'Zeitraum', 'Bedarf Stunden', 'Kapazität Stunden', 'Überlast', 'Überlastete Tage'],
  'Ergebnis Kosten': ['Ebene', 'Planbudget', 'Baseline', 'Sachkosten Ist', 'Obligo', 'Restkosten', 'Personal Plan', 'Personal Ist', 'Erwartete Gesamtkosten', 'Abweichung'],
  'Ergebnis Durchfluss': ['Objekt-ID', 'Erster Wechsel', 'Begonnen', 'Fertig', 'Durchlauf Tage', 'Bearbeitung Tage', 'Blockiert Tage', 'Wieder geöffnet'],
  'Ergebnis Delegationen': ['Delegations-ID', 'Empfänger', 'Frist', 'Status', 'Überfällig', 'Objekte', 'Zurückgemeldet', 'Fachlich fertig', 'Rückgaben', 'Nicht übernommene Werte'],
  'Ergebnis Sprintverlauf': ['Sprint', 'Tag', 'Umfang', 'Fertig', 'Offen', 'Unbekannt'],
  'Ergebnis Info': ['Angabe', 'Wert'],
  'Ergebnis Warnungen': ['Bereich', 'Meldung'],
};

const n = (v: number | null) => (v === null ? '' : String(v));

export function resultSheets(data: ProjectData, context: { today?: string; history?: FlowEvent[]; revision?: number } = {}): Record<string, string[][]> {
  const today = context.today ?? todayKey();
  const out: Record<string, string[][]> = {};
  const put = (name: string, rows: string[][]) => { if (rows.length) out[name] = [RESULT_SHEETS[name]!, ...rows]; };
  const warnings: string[][] = [];
  const warn = (area: string, messages: string[]) => { for (const m of messages) warnings.push([area, m]); };
  const forecast = forecastOf(data);
  if (forecast) {
    warn('Termine', forecast.problems);
    if (!forecast.rows.length) warn('Termine', ['Es konnte keine Prognose berechnet werden.']);
    for (const r of forecast.rows) warn('Termine', r.notes.map((m) => `${r.id}: ${m}`));
  } else if (data.rel?.mgmt?.assignments?.length || data.rel?.tracking) warn('Termine', ['Ohne Terminplanung (Kalender) werden weder Prognose noch Auslastung berechnet.']);
  put('Ergebnis Termine', (forecastOf(data)?.rows ?? []).map((r) => [r.id, r.state, r.originalStart, r.originalEnd, r.baselineStart, r.baselineEnd, r.planStart, r.planEnd, r.actualStart, r.actualEnd, r.start, r.end, String(r.variance), String(r.float), String(r.freeFloat), r.notes.join(' ')]));
  put('Ergebnis Meilensteine', milestonesOf(data).map((r) => [r.milestone.id, r.milestone.name, r.state, r.milestone.due, r.forecast, n(r.variance), r.missing.join('; ')]));
  if (data.rel?.mgmt?.assignments?.length) {
    warn('Kapazität', capacityOf(data, 'Tag').problems);
    put('Ergebnis Kapazität', (['Tag', 'Woche', 'Monat'] as Period[]).flatMap((p) => capacityOf(data, p).rows.map((r) => [p, r.resource, r.period, String(r.demand), String(r.capacity), r.over ? 'ja' : 'nein', String(r.overDays)])));
  }
  if (data.rel?.mgmt?.budget?.length || data.rel?.mgmt?.assignments?.length) put('Ergebnis Kosten', costsOf(data).map((c) => [c.scope, ...[c.planned, c.baseline, c.actual, c.committed, c.remaining, c.staffPlan, c.staffActual, c.expected, c.variance].map(String)]));
  const flow = flowOf(data, flowEvents(data, context.history ?? []), asOf(today));
  if (flow) {
    warn('Durchfluss', [...flow.gaps, ...(flow.truncated ? ['Die Änderungshistorie ist an ihrer Grenze; ältere Wechsel fehlen.'] : [])]);
    put('Ergebnis Durchfluss', flow.rows.map((r) => [r.object, r.first, r.started, r.finished, n(r.leadDays), n(r.cycleDays), String(r.blockedDays), String(r.reopened)]));
  }
  const events = flowEvents(data, context.history ?? []);
  put('Ergebnis Sprintverlauf', (data.rel?.agile?.sprints ?? []).flatMap((s) => burnOf(data, events, s.id, today).map((d) => [s.id, d.date, String(d.scope), String(d.done), String(d.open), String(d.unknown)])));
  for (const d of overview(data, today)) {
    const last = d.returns.at(-1)?.lines.filter((l) => l.result !== 'übernommen') ?? [];
    if (d.status !== 'Abgeschlossen' && d.status !== 'Widerrufen') warn('Delegation', last.map((l) => `${d.recipient || d.id}: ${l.object} ${l.field} nicht übernommen (${l.reason})`));
  }
  put('Ergebnis Delegationen', overview(data, today).map((r) => [r.id, r.recipient, r.due, r.status, r.overdue ? 'ja' : 'nein', String(r.total), String(r.returned), String(r.complete), String(r.returns.length),
    String(r.returns.reduce((sum, z) => sum + z.lines.filter((l) => l.result !== 'übernommen').length, 0))]));
  put('Ergebnis Warnungen', warnings);
  if (Object.keys(out).length) put('Ergebnis Info', [['Berechnet für Stichtag', today], ['Projektrevision', String(context.revision ?? '')], ['Art', 'Momentaufnahme beim Export; keine Excel-Formeln']]);
  return out;
}

/** Excel format contract: the numeric (n) and date (d) columns of each typed sheet, by header. Everything else is text. */
const FORMATS: Record<string, { n?: string[]; d?: string[] }> = {
  'Ressourcen': { n: ['Kapazität (Stunden)', 'Satz je Stunde', 'Stunden je Arbeitstag'] },
  'Zuordnung': { n: ['Stunden', 'Ist-Stunden', 'Reststunden'] },
  'Budget': { n: ['Plan', 'Ist', 'Baseline', 'Obligo', 'Erwarteter Rest'] },
  'Abwesenheiten': { d: ['Von', 'Bis'] },
  'Baselines': { d: ['Start', 'Ende'] },
  'Sprint-Kapazität': { n: ['Kapazität (Punkte)'] },
  'Terminverfolgung': { n: ['Restdauer'], d: ['Ist-Start', 'Ist-Ende', 'Zieltermin', 'Ursprung Start', 'Ursprung Ende'] },
  'Projekt-Meilensteine': { d: ['Fällig', 'Baseline', 'Ist', 'Prognose (berechnet)'] },
  'Ergebnis Termine': { n: ['Abweichung AT', 'Gesamtpuffer', 'Freier Puffer'], d: ['Ursprung Start', 'Ursprung Ende', 'Baseline Start', 'Baseline Ende', 'Plan Start', 'Plan Ende', 'Ist Start', 'Ist Ende', 'Prognose Start', 'Prognose Ende'] },
  'Ergebnis Meilensteine': { n: ['Abweichung Tage'], d: ['Fällig', 'Prognose'] },
  'Ergebnis Kapazität': { n: ['Bedarf Stunden', 'Kapazität Stunden', 'Überlastete Tage'] },
  'Ergebnis Kosten': { n: ['Planbudget', 'Baseline', 'Sachkosten Ist', 'Obligo', 'Restkosten', 'Personal Plan', 'Personal Ist', 'Erwartete Gesamtkosten', 'Abweichung'] },
  'Ergebnis Durchfluss': { n: ['Durchlauf Tage', 'Bearbeitung Tage', 'Blockiert Tage', 'Wieder geöffnet'] },
  'Ergebnis Sprintverlauf': { n: ['Umfang', 'Fertig', 'Offen', 'Unbekannt'], d: ['Tag'] },
  'Ergebnis Delegationen': { n: ['Objekte', 'Zurückgemeldet', 'Fachlich fertig', 'Rückgaben', 'Nicht übernommene Werte'], d: ['Frist'] },
};
export function columnTypes(sheet: string, header: string[]): ('s' | 'n' | 'date')[] | undefined {
  const f = FORMATS[sheet];
  return f && header.map((h) => (f.n?.includes(h) ? 'n' : f.d?.includes(h) ? 'date' : 's'));
}
