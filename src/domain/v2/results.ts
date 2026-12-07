// Calculated results as tables of the master workbook. Output only: the import ignores them and calculates again from the input sheets.
import type { ProjectData } from '../model.js';
import { todayKey } from '../values.js';
import { capacityOf, type Period } from './capacity.js';
import { overview } from './delegations.js';
import { flowOf } from './flow.js';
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
};

const n = (v: number | null) => (v === null ? '' : String(v));

export function resultSheets(data: ProjectData, today = todayKey()): Record<string, string[][]> {
  const out: Record<string, string[][]> = {};
  const put = (name: string, rows: string[][]) => { if (rows.length) out[name] = [RESULT_SHEETS[name]!, ...rows]; };
  put('Ergebnis Termine', (forecastOf(data)?.rows ?? []).map((r) => [r.id, r.state, r.originalStart, r.originalEnd, r.baselineStart, r.baselineEnd, r.planStart, r.planEnd, r.actualStart, r.actualEnd, r.start, r.end, String(r.variance), String(r.float), String(r.freeFloat), r.notes.join(' ')]));
  put('Ergebnis Meilensteine', milestonesOf(data).map((r) => [r.milestone.id, r.milestone.name, r.state, r.milestone.due, r.forecast, n(r.variance), r.missing.join('; ')]));
  if (data.rel?.mgmt?.assignments?.length) {
    put('Ergebnis Kapazität', (['Tag', 'Woche', 'Monat'] as Period[]).flatMap((p) => capacityOf(data, p).rows.map((r) => [p, r.resource, r.period, String(r.demand), String(r.capacity), r.over ? 'ja' : 'nein', String(r.overDays)])));
  }
  if (data.rel?.mgmt?.budget?.length || data.rel?.mgmt?.assignments?.length) put('Ergebnis Kosten', costsOf(data).map((c) => [c.scope, ...[c.planned, c.baseline, c.actual, c.committed, c.remaining, c.staffPlan, c.staffActual, c.expected, c.variance].map(String)]));
  const col = data.rel?.agile?.board?.statusCol, log = data.rel?.statusLog;
  if (col !== undefined && log?.length) {
    const events = log.filter((e) => e.col === col).map((e) => ({ ...e, field: data.headers[col]! }));
    const until = events.reduce((m, e) => (e.at > m ? e.at : m), '');
    put('Ergebnis Durchfluss', (flowOf(data, events, until)?.rows ?? []).map((r) => [r.object, r.first, r.started, r.finished, n(r.leadDays), n(r.cycleDays), String(r.blockedDays), String(r.reopened)]));
  }
  put('Ergebnis Delegationen', overview(data, today).map((r) => [r.id, r.recipient, r.due, r.status, r.overdue ? 'ja' : 'nein', String(r.total), String(r.returned), String(r.complete), String(r.returns.length),
    String(r.returns.reduce((sum, z) => sum + z.lines.filter((l) => l.result !== 'übernommen').length, 0))]));
  return out;
}

const NUMBER = /Stunden|Satz|Plan$|^Ist$|Baseline$|Obligo|Rest|Budget|Sachkosten|Personal|Gesamtkosten|Abweichung|[Pp]uffer|Tage$|^Tage|Kapazität|^Objekte$|Zurückgemeldet|Fachlich|Rückgaben|Werte$|Wieder|Restdauer/;
const DATE = /Start$|Ende$|Datum|Fällig|^Frist$|^Von$|^Bis$|^Prognose$|Zieltermin|^Ist-Start$|^Ist-Ende$|^Baseline$/;
const TYPED_SHEETS = ['Ressourcen', 'Zuordnung', 'Budget', 'Abwesenheiten', 'Baselines', 'Sprint-Kapazität', 'Terminverfolgung', 'Projekt-Meilensteine'];

/** Native cell types of the planning, resource, budget and result sheets (by header text); other cells stay text. */
export function columnTypes(sheet: string, header: string[]): ('s' | 'n' | 'date')[] | undefined {
  if (!sheet.startsWith(RESULT_PREFIX) && !TYPED_SHEETS.includes(sheet)) return undefined;
  const money = sheet === 'Budget' || sheet === 'Ergebnis Kosten';
  return header.map((h) => (/ID$|Name|Ressource$|Ebene|Hinweis|Status|Grund|Art|Kriterien|Objekt|Themenbl|Prozess|Verlauf|Bestätigt|Verantwort|Zeitraum$/.test(h) && !/^Objekte$/.test(h) ? 's'
    : money && h === 'Baseline' ? 'n' : DATE.test(h) ? 'date' : NUMBER.test(h) ? 'n' : 's'));
}
