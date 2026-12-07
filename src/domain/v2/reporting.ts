// V2 phase H: reports per audience and the risk list. Pure domain code: input is a project, output is a list of sheets.
import type { ProjectData } from '../model.js';
import { metrics } from '../rules.js';
import { boardOf, sprintsOf } from './agile.js';
import { planOf } from './planning.js';
import { LEVELS, objectsIn, type Audience, type Risk } from './relations.js';

export interface Sheet { name: string; rows: string[][] }
const rank = (level: string) => LEVELS.indexOf(level as typeof LEVELS[number]) + 1;
/** 1 (low/low) to 9 (high/high). */
export const riskScore = (r: Risk) => rank(r.probability) * rank(r.impact);
export const riskLevel = (r: Risk) => (riskScore(r) >= 6 ? 'hoch' : riskScore(r) >= 3 ? 'mittel' : 'niedrig');

export interface PortfolioRow {
  project: string; method: string; objects: number; progress: number; blocked: number; projectEnd: string; critical: number; highRisks: number; sprintsRunning: number; planProblems: number;
}
/** One line of the portfolio overview. Everything is derived from the project; nothing is stored. */
export function portfolioRow(data: ProjectData, name: string, today: string): PortfolioRow {
  const m = data.rows.map((r) => metrics(data, r, today)), plan = planOf(data), rel = data.rel;
  return {
    project: name, method: rel?.agile && (rel.plan || rel.links.length) ? 'Hybrid' : rel?.agile ? 'Agil' : 'Klassisch', objects: data.rows.length,
    progress: m.length ? Math.round(m.reduce((n, x) => n + x.progress, 0) / m.length) : 0, blocked: m.filter((x) => x.status === 'Blockiert').length,
    projectEnd: plan?.rows.length ? plan.projectEnd : '', critical: plan?.critical.length ?? 0, highRisks: (rel?.risks ?? []).filter((k) => riskLevel(k) === 'hoch').length,
    sprintsRunning: sprintsOf(data, today).filter((s) => s.state === 'läuft').length, planProblems: plan?.problems.length ?? 0,
  };
}

export const PORTFOLIO_HEAD = ['Projekt', 'Methode', 'Objekte', 'Fortschritt Ø (%)', 'Blockiert', 'Projektende (berechnet)', 'Kritische Objekte', 'Hohe Risiken', 'Laufende Sprints', 'Hinweise zur Planung'];
export const portfolioCells = (r: PortfolioRow): string[] => [r.project, r.method, String(r.objects), String(r.progress), String(r.blocked), r.projectEnd ? r.projectEnd.split('-').reverse().join('.') : '', String(r.critical), String(r.highRisks), String(r.sprintsRunning), String(r.planProblems)];

const de = (iso: string) => (iso ? iso.split('-').reverse().join('.') : '');

/** Objects an audience may receive: its topic block including sub-blocks, or all. */
export function scopeOf(data: ProjectData, audience: Audience): Set<string> {
  const all = data.rows.map((r) => r[data.id]!.trim());
  if (!audience.block || !data.rel) return new Set(all);
  return new Set(objectsIn(data.rel, audience.block));
}

/** The sheets of an Excel report. Only the chosen sections, fields and objects are included. */
export function reportOf(data: ProjectData, audience: Audience, project: string, today: string): Sheet[] {
  const scope = scopeOf(data, audience), want = new Set(audience.sections);
  const rows = data.rows.filter((r) => scope.has(r[data.id]!.trim()));
  const m = rows.map((r) => ({ id: r[data.id]!.trim(), ...metrics(data, r, today) }));
  const plan = planOf(data), board = boardOf(data), a = data.rel?.agile;
  const out: Sheet[] = [];

  const kpi: string[][] = [['Kennzahl', 'Wert'], ['Projekt', project], ['Bericht für', audience.name], ['Stand', de(today)],
    ['Umfang', audience.block ? 'Themenblock ' + (data.rel?.blocks.find((b) => b.id === audience.block)?.name ?? audience.block) : 'ganzes Projekt'], ['Objekte im Umfang', String(rows.length)]];
  if (want.has('Kennzahlen')) {
    kpi.push(['Fortschritt Ø (%)', String(m.length ? Math.round(m.reduce((n, x) => n + x.progress, 0) / m.length) : 0)]);
    for (const s of ['Abgeschlossen', 'In Bearbeitung', 'Offen', 'Blockiert']) kpi.push(['Objekte ' + s.toLowerCase(), String(m.filter((x) => x.status === s).length)]);
    if (plan?.rows.length) { kpi.push(['Projektende (berechnet)', de(plan.projectEnd)]); kpi.push(['Kritische Objekte im Umfang', String(plan.rows.filter((r) => r.critical && scope.has(r.id)).length)]); }
    if (want.has('Risiken') && data.rel?.risks) kpi.push(['Risiken hoch', String(data.rel.risks.filter((k) => riskLevel(k) === 'hoch').length)]);
  }
  kpi.push(['Hinweis', 'Dieser Bericht enthält nur die für das Profil gewählten Daten. Er ist keine Zugriffsbeschränkung: wer die Datei hat, sieht alles darin.']);
  out.push({ name: 'Übersicht', rows: kpi });

  if (want.has('Objekte')) {
    const cols = audience.fields.filter((c) => c !== data.id && c !== data.label);
    const head = ['Objekt-ID', ...(data.label !== data.id ? [data.headers[data.label]!] : []), 'Fortschritt (%)', 'Status', ...cols.map((c) => data.headers[c]!)];
    out.push({ name: 'Objekte', rows: [head, ...rows.map((r, i) => [r[data.id]!.trim(), ...(data.label !== data.id ? [r[data.label] ?? ''] : []), String(m[i]!.progress), m[i]!.status, ...cols.map((c) => r[c] ?? '')])] });
  }
  if (want.has('Termine') && plan?.rows.length) {
    out.push({ name: 'Termine', rows: [['Objekt-ID', 'Name', 'Start', 'Ende', 'Puffer (Arbeitstage)', 'Kritisch', 'Hinweis'],
      ...plan.rows.filter((r) => scope.has(r.id)).sort((x, y) => x.startIndex - y.startIndex).map((r) => [r.id, plan.labels[r.id] ?? '', de(r.start), de(r.end), String(r.float), r.critical ? 'ja' : 'nein', r.notes.join(' ')])] });
  }
  if (want.has('Meilensteine') && plan?.rows.length) {
    out.push({ name: 'Meilensteine', rows: [['Objekt-ID', 'Name', 'Prognose', 'Puffer (Arbeitstage)', 'Hinweis'],
      ...plan.rows.filter((r) => r.endIndex === r.startIndex && scope.has(r.id)).map((r) => [r.id, plan.labels[r.id] ?? '', de(r.start), String(r.float), r.notes.join(' ')])] });
  }
  if (want.has('Sprints') && a?.sprints.length) {
    const doneNames = new Set((a.board?.columns ?? []).filter((c) => c.done).map((c) => c.name));
    out.push({ name: 'Sprints', rows: [['Sprint', 'Ziel', 'Zeitraum', 'Stand', 'Objekte', 'Fertig'],
      ...sprintsOf(data, today).map((s) => {
        const members = Object.entries(a.sprintOf).filter(([o, sid]) => sid === s.id && scope.has(o)).map(([o]) => o);
        const done = members.filter((o) => doneNames.has((data.rows.find((r) => r[data.id]!.trim() === o)?.[a.board?.statusCol ?? -1] ?? '').trim())).length;
        return [s.id, s.goal, `${de(s.start)} – ${de(s.end)}`, s.state, String(members.length), String(done)];
      })] });
  }
  if (want.has('Board') && board) {
    out.push({ name: 'Board', rows: [['Spalte', 'WIP-Limit', 'Karten', 'Fertig-Spalte'],
      ...board.lanes.map((l) => [l.name, l.wip === undefined ? '' : String(l.wip), String(l.ids.filter((id) => scope.has(id)).length), l.done ? 'ja' : 'nein']),
      ...(board.other.length ? [['Ohne Spalte', '', String(board.other.filter((id) => scope.has(id)).length), '']] : [])] });
  }
  if (want.has('Risiken') && data.rel?.risks?.length) {
    out.push({ name: 'Risiken', rows: [['ID', 'Risiko', 'Wahrscheinlichkeit', 'Auswirkung', 'Stufe', 'Maßnahme', 'Verantwortlicher'],
      ...[...data.rel.risks].sort((x, y) => riskScore(y) - riskScore(x)).map((k) => [k.id, k.risk, k.probability, k.impact, riskLevel(k), k.measure, k.owner])] });
  }
  return out;
}
