// In-process MCP server (JSON-RPC 2.0, methods initialize, ping, tools/list, tools/call). No port, no process, no SQL, no file paths.
// No tool writes: it reaches the data only through AppService and computes only with the domain engine (ADR 0024).
import { randomUUID } from 'node:crypto';
import { KINDS, OPS } from '../../domain/model.js';
import { FIELD_TYPES } from '../../domain/v2/contract.js';
import { PROJECT_TYPES } from '../../domain/v2/design.js';
import { addQuestions, answer, ANSWER_TYPES, compare, newDialog, open as openQuestions, PRIORITIES, WORK_MODES, type Dialog } from '../../domain/v2/requirements.js';
import { capabilities } from './capabilities.js';
import { fieldGuide } from '../../domain/guide.js';
import { nextStep } from '../../domain/graph.js';
import type { ProjectData } from '../../domain/model.js';
import { blockedSummary, metrics, violations, waitingFor } from '../../domain/rules.js';
import { todayKey } from '../../domain/values.js';
import { definitionImpact } from '../../domain/v2/definitions.js';
import { budgetOf, loads } from '../../domain/v2/management.js';
import { planOf } from '../../domain/v2/planning.js';
import { riskLevel } from '../../domain/v2/reporting.js';
import { milestonesOf } from '../../domain/v2/tracking.js';
import { CHAPTERS } from '../../renderer/help-content.js';
import type { AppService } from '../app-service.js';

export const PROTOCOL_VERSION = '2025-06-18';
const PAGE = 50, PAGE_MAX = 200;

type Args = Record<string, unknown>;
type Property = { type: 'string' | 'integer' | 'array' | 'object' | 'boolean'; description: string; items?: object; properties?: object; /** checked by the domain code */ free?: true };
type Schema = { type: 'object'; properties: Record<string, Property>; required: string[]; additionalProperties: false };
export interface Plan { project: string; name: string; revision: number; changes: { object: string; field: string; value: string }[]; lines: { object: string; field: string; before: string; after: string; ok: boolean; reason: string }[] }
/** A proposal waiting for the user: value changes or a new project. */
/** A file the user may save; the model never sees or chooses a path. */
export interface FileOffer { kind: 'master' | 'package' | 'excel' | 'report' | 'portfolio' | 'delegation' | 'pdf' | 'documentation'; delegation?: { rows: number[]; modes: string[]; recipient: string }; project: string; profile: string; name: string; label: string }
export interface Manage { action: 'rename' | 'duplicate' | 'archive' | 'unarchive' | 'backup' | 'template' | 'example' | 'delegation_close' | 'delegation_revoke'; project: string; revision: number; value: string; name: string; text: string }
export type Proposal = { kind: 'dialog'; dialog: string } | { kind: 'design'; draft: Args; preview: ReturnType<AppService['planDesign']>['preview']; dialog: string; revision: number; changes?: { kind: string; added: string[]; removed: string[] }[] } | ({ kind: 'manage' } & Manage) | ({ kind: 'file' } & { file: FileOffer }) | ({ kind: 'change' } & Plan) | { kind: 'extend'; project: string; name: string; revision: number; input: Args; lines: ReturnType<AppService['planExtension']>['lines'] } | { kind: 'draft'; draft: Args; preview: Omit<ReturnType<AppService['planDraft']>, 'data'> };
interface Tool { name: string; description: string; inputSchema: Schema; run(service: AppService, args: Args, propose: (plan: Proposal) => void): unknown }

export class ToolError extends Error {
  constructor(public code: 'INVALID_ARGUMENT' | 'NOT_FOUND' | 'FAILED', message: string) { super(message); }
}

const schema = (properties: Schema['properties'] = {}, required: string[] = []): Schema => ({ type: 'object', properties, required, additionalProperties: false });
const CHANGE = { type: 'object', properties: { object: { type: 'string' }, field: { type: 'string' }, value: { type: 'string' } }, required: ['object', 'field', 'value'], additionalProperties: false };
const strings = { type: 'array', items: { type: 'string' } };
const object = (properties: object, required: string[]) => ({ type: 'object', properties, required, additionalProperties: false });
const TASK = object({ key: { type: 'string' }, title: { type: 'string' }, phase: { type: 'string' }, days: { type: 'integer' }, dependsOn: strings, resources: strings }, ['key', 'title', 'phase']);
const ADDED = object({ key: { type: 'string' }, title: { type: 'string' }, phase: { type: 'string' }, days: { type: 'integer' }, dependsOn: strings, resources: strings }, ['key', 'title']);
const LINK = object({ object: { type: 'string' }, dependsOn: strings }, ['object', 'dependsOn']);
const MILESTONE = object({ name: { type: 'string' }, due: { type: 'string', description: 'JJJJ-MM-TT, nur ein vom Benutzer genannter Termin' }, tasks: strings }, ['name', 'due', 'tasks']);
const COST = object({ name: { type: 'string' }, planned: { type: 'number' }, kind: { type: 'string', enum: ['Material', 'Extern', 'Sonstiges'] }, task: { type: 'string' } }, ['name', 'planned']);
const PLANNING = {
  workdays: { type: 'array' as const, description: 'Arbeitstage, 1 = Montag bis 7 = Sonntag, nur wenn der Benutzer sie nennt', items: { type: 'integer' }, free: true as const },
  milestones: { type: 'array' as const, description: 'Meilensteine mit vom Benutzer genanntem Termin', items: MILESTONE, free: true as const },
  costs: { type: 'array' as const, description: 'Kostenpositionen, nur mit vom Benutzer genannten oder bestätigten Beträgen', items: COST, free: true as const },
};
const FIELD = object({ name: { type: 'string' }, role: { type: 'string', enum: ['data', 'step'] } }, ['name', 'role']);
const GATE = object({ field: { type: 'string' }, op: { type: 'string', enum: OPS }, expected: { type: 'string' }, compare: { type: 'string', description: 'zweites Datumsfeld bei dateOrder' }, whenDate: { type: 'string', description: 'Datumsfeld; die Regel gilt erst ab days Tagen davor' }, days: { type: 'integer' } }, ['field', 'op']);
const RULE = object({ step: { type: 'string' }, required: { type: 'boolean' }, after: strings, gates: { type: 'array', items: GATE } }, ['step']);
const DEFINITION = object({ field: { type: 'string' }, type: { type: 'string' }, mandatory: { type: 'boolean' }, values: strings, regex: object({ pattern: { type: 'string' }, error: { type: 'string' } }, ['pattern', 'error']), formula: { type: 'string', description: 'Feldnamen in eckigen Klammern' }, numbering: object({ schema: { type: 'string', description: 'z. B. AB-{SEQ:4}' }, start: { type: 'integer' } }, ['schema']) }, ['field', 'type']);
const text_ = { type: 'string' };
const DESIGN_FIELD = object({ name: text_, role: { type: 'string', enum: ['id', 'label', 'data', 'step'] }, group: text_, help: text_, allowed: text_, width: { type: 'string', enum: ['half', 'wide'] },
  type: { type: 'string', enum: FIELD_TYPES, description: 'nur bei data; Einzelauswahl, Mehrfachauswahl und Status brauchen values, Nachweise und Referenzen sind Text' }, mandatory: { type: 'boolean' }, values: strings, regex: object({ pattern: text_, error: text_ }, ['pattern', 'error']), formula: text_, numbering: object({ schema: text_, start: { type: 'integer' } }, ['schema']),
  kind: { type: 'string', enum: KINDS, description: 'nur bei step; ohne Angabe status' }, required: { type: 'boolean' }, after: { type: 'array', items: text_, description: 'Namen anderer Schritte' }, gates: { type: 'array', items: GATE } }, ['name']);
const GENERATE = { count: { type: 'integer' }, prefix: text_, label: text_, phases: { type: 'array', items: object({ name: text_, size: { type: 'integer' } }, ['name', 'size']) },
  values: { type: 'object', description: 'je Feldname {"cycle": [Werte]} oder {"from": "JJJJ-MM-TT", "stepDays": 7, "every": 20}' } };
const SETUP = {
  sources: { type: 'array' as const, description: 'Quellen aus einer Recherche im Projekt vermerken: [{title, url (https)}], nur Adressen aus dem Gespräch', items: { type: 'object' as const }, free: true as const },
  definitionChanges: { type: 'array' as const, description: 'vorhandene Felddefinitionen ändern: [{field, type, mandatory, deactivateValues, activateValues, removePattern, removeDefinition}]; Werte werden nie gelöscht', items: { type: 'object' as const }, free: true as const },
  removeRules: { type: 'array' as const, description: '[{step, after [Vorgänger, die entfallen], gateField (Wertregeln dieses Quellfelds entfallen)}]', items: { type: 'object' as const }, free: true as const },
  definitions: { type: 'array' as const, description: 'Feldtypen (Text, Zahl, Währung, Datum, Ja/Nein, Einzelauswahl, Status, Formel, Auto-ID …) mit Werteliste, Muster, Formel oder Nummernkreis', items: DEFINITION, free: true as const },
  layout: { type: 'array' as const, description: 'Eingabelayout: Gruppe eines Felds (group) oder Reihenfolge ändern (before: Feld, vor dem es stehen soll)', items: object({ field: { type: 'string' }, group: { type: 'string' }, before: { type: 'string' } }, ['field']), free: true as const },
  board: { type: 'object' as const, description: 'Kanban-Board: statusField und columns [{name, done, wip}]', free: true as const },
  sprints: { type: 'array' as const, description: 'Sprints mit Ziel, Start, Ende (JJJJ-MM-TT) und Paketen', items: object({ goal: { type: 'string' }, start: { type: 'string' }, end: { type: 'string' }, tasks: strings }, ['goal', 'start', 'end']), free: true as const },
};
const ASSIGN = object({ object: { type: 'string' }, resources: strings }, ['object', 'resources']);
const RISK = object({ risk: { type: 'string' }, probability: { type: 'string', enum: ['Niedrig', 'Mittel', 'Hoch'] }, impact: { type: 'string', enum: ['Niedrig', 'Mittel', 'Hoch'] }, measure: { type: 'string' } }, ['risk', 'probability', 'impact']);
const PROJECT = { project: { type: 'string' as const, description: 'UUID des Projekts aus project_list' } };
const PAGING = { offset: { type: 'integer' as const, description: 'Erster Treffer, ab 0' }, limit: { type: 'integer' as const, description: `Höchstens ${PAGE_MAX}, Standard ${PAGE}` } };

function page<T>(items: T[], args: Args) {
  const offset = Math.max(0, Number(args['offset'] ?? 0)), limit = Math.min(PAGE_MAX, Math.max(1, Number(args['limit'] ?? PAGE)));
  return { total: items.length, offset, items: items.slice(offset, offset + limit) };
}

function project(service: AppService, args: Args) {
  const id = String(args['project']);
  if (!service.overview().projects.some((p) => p.uuid === id)) throw new ToolError('NOT_FOUND', 'Dieses Projekt gibt es nicht.');
  return service.open(id);
}

const values = (data: ProjectData, row: string[]) => Object.fromEntries(data.headers.map((h, i) => [h, row[i] ?? '']));
const status = (data: ProjectData, row: string[]) => { const m = metrics(data, row, todayKey()); return { status: m.status, progress: m.progress, ...(m.status === 'Blockiert' ? { waitingFor: waitingFor(data, row) } : {}) }; };

/** Where an object stands in the structure: phase, predecessors and resources. Without this a model would have to guess them. */
const structure = (data: ProjectData, id: string) => {
  const rel = data.rel, key = id.trim();
  return {
    phase: rel?.blocks.find((b) => b.id === rel.blockOf[key])?.name ?? '',
    dependsOn: rel?.links.filter((l) => l.to === key).map((l) => (l.type === 'EA' && !l.lag ? l.from : `${l.from} (${l.type}, ${l.lag} AT)`)) ?? [],
    resources: rel?.mgmt?.assignments?.filter((a) => a.object === key).map((a) => rel.mgmt!.resources?.find((r) => r.id === a.resource)?.name ?? a.resource) ?? [],
  };
};

export const TOOLS: Tool[] = [
  {
    name: 'project_list', description: 'Alle Projekte mit Fortschritt und offenen, blockierten und überfälligen Schritten.', inputSchema: schema(),
    run: (s) => s.overview().projects.map(({ uuid, name, revision, objects, progress, openSteps, blockedSteps, overdue, archivedAt }) =>
      ({ uuid, name, revision, objects, progress, openSteps, blockedSteps, overdue, archived: !!archivedAt })),
  },
  {
    name: 'project_get', description: 'Aufbau eines Projekts: Felder mit Art, Erklärung, Auswahlwerten und Voraussetzungen.', inputSchema: schema(PROJECT, ['project']),
    run: (s, a) => {
      const { info, data } = project(s, a);
      return {
        uuid: info.uuid, name: info.name, revision: info.revision, objects: data.rows.length, idField: data.headers[data.id], labelField: data.headers[data.label],
        fields: data.headers.map((_, col) => { const { name, type, choices, required, requirements, own } = fieldGuide(data, col); return { column: col, name, type, choices, required, requirements, explanation: own }; }),
        phases: data.rel?.blocks.map((b) => b.name) ?? [], resources: data.rel?.mgmt?.resources?.map((r) => r.name) ?? [],
      };
    },
  },
  {
    name: 'project_health', description: 'Stand von Sicherung und automatischer Master-Excel eines Projekts.', inputSchema: schema(PROJECT, ['project']),
    run: (s, a) => { const { info } = project(s, a); const { backup, backupFailed, master, masterFailed } = s.health(info.uuid); return { backup, backupFailed, master, masterFailed }; },
  },
  {
    name: 'project_validate', description: 'Regelverstöße und Werte, die nicht zu den Felddefinitionen passen.', inputSchema: schema({ ...PROJECT, ...PAGING }, ['project']),
    run: (s, a) => {
      const { info, data } = project(s, a);
      const found = [
        ...data.rows.flatMap((r) => violations(data, r, todayKey()).map((v) => { const [col, kind] = v.split(':'); return { object: r[data.id], field: data.headers[Number(col)], problem: 'Regelverstoß: ' + kind }; })),
        ...(data.defs ? definitionImpact(data.defs, data.headers, data.rows, data.id).map((x) => ({ object: x.object, field: '', problem: x.error })) : []),
      ];
      return { revision: info.revision, ...page(found, a) };
    },
  },
  {
    name: 'blocked_summary', description: 'Welche Objekte sind blockiert und welche Bedingungen fehlen, zusammengefasst nach Schritt und Grund mit Anzahl und Beispiel-IDs. Für „was ist blockiert und warum“ dieses Werkzeug statt vieler Objektabfragen. blocked zählt Objekte, die nicht weiterkommen; groups nennt fehlende Bedingungen auch für spätere Schritte.',
    inputSchema: schema(PROJECT, ['project']),
    run: (s, a) => { const { info, data } = project(s, a); return { revision: info.revision, ...blockedSummary(data, todayKey()) }; },
  },
  {
    name: 'object_search', description: 'Objekte eines Projekts mit Status, nächstem Schritt, Phase, Vorgängern und Ressourcen, optional nach Text in einem beliebigen Feld.', inputSchema: schema({ ...PROJECT, query: { type: 'string', description: 'Suchtext' }, ...PAGING }, ['project']),
    run: (s, a) => {
      const { info, data } = project(s, a), q = String(a['query'] ?? '').toLocaleLowerCase('de-DE');
      const hits = data.rows.filter((r) => !q || r.some((v) => v.toLocaleLowerCase('de-DE').includes(q)));
      return { revision: info.revision, ...page(hits, a), items: page(hits, a).items.map((r) => {
        const next = nextStep(data, r, todayKey());
        return { id: r[data.id], label: r[data.label], ...status(data, r), next: next && { field: next.name, state: next.state }, ...structure(data, r[data.id]!),
          // the duration is needed to repeat or move work; 0 marks a milestone
          ...(data.rel?.plan?.durationCol != null ? { days: r[data.rel.plan.durationCol] } : {}) };
      }) };
    },
  },
  {
    name: 'object_get', description: 'Alle Werte eines Objekts mit Status, nächstem Schritt, Phase, Vorgängern und Ressourcen.', inputSchema: schema({ ...PROJECT, object: { type: 'string', description: 'Objekt-ID' } }, ['project', 'object']),
    run: (s, a) => {
      const { info, data } = project(s, a);
      const row = data.rows.find((r) => r[data.id]!.trim() === String(a['object']).trim());
      if (!row) throw new ToolError('NOT_FOUND', 'Dieses Objekt gibt es nicht.');
      const next = nextStep(data, row, todayKey());
      return {
        revision: info.revision, id: row[data.id], values: values(data, row), ...status(data, row), ...structure(data, row[data.id]!),
        next: next && { field: next.name, state: next.state, waitsFor: [...next.blockers.deps.map((d) => data.headers[d]), ...next.blockers.gates.map((g) => g.text)] },
      };
    },
  },
  {
    name: 'history_list', description: 'Änderungsverlauf eines Projekts, neueste zuerst.', inputSchema: schema({ ...PROJECT, ...PAGING }, ['project']),
    run: (s, a) => { const { info } = project(s, a); return page(s.history(info.uuid).slice().reverse(), a); },
  },
  {
    name: 'export_list', description: 'Bisherige Exporte eines Projekts: Zeitpunkt, Format, Revision, SHA-256 und ob die Datei zurückgelesen wurde.', inputSchema: schema(PROJECT, ['project']),
    run: (s, a) => s.exports(project(s, a).info.uuid),
  },
  {
    name: 'delegation_list', description: 'Ausgegebene Delegationen mit Empfänger, Frist und Stand.', inputSchema: schema(PROJECT, ['project']),
    run: (s, a) => s.delegations(project(s, a).info.uuid),
  },
  {
    name: 'change_propose', description: 'Schlägt Wertänderungen an Objekten vor und prüft sie. Ändert nichts: Der Benutzer sieht die Vorschau und bestätigt sie selbst.',
    inputSchema: schema({ ...PROJECT, changes: { type: 'array', description: '1 bis 50 Änderungen: Objekt-ID, Feldname, neuer Wert', items: CHANGE } }, ['project', 'changes']),
    run: (s, a, propose) => {
      const { info } = project(s, a);
      const changes = a['changes'] as Plan['changes'];
      const { name, revision, lines } = s.planChanges(info.uuid, changes);
      propose({ kind: 'change', project: info.uuid, name, revision, changes, lines });
      return { applied: false, note: lines.every((l) => l.ok) ? 'Vorschau liegt dem Benutzer zur Bestätigung vor. Noch ist nichts geändert.' : 'Nicht übernehmbar. Korrigiere die abgelehnten Zeilen und schlage erneut vor.', lines };
    },
  },
  {
    name: 'project_draft', description: 'Entwurf für ein neues Projekt: Arbeitspakete mit Phase, geschätzter Dauer in Arbeitstagen (0 = Meilenstein, weglassen wenn unbekannt) und Vorgängern, dazu Risiken, offene Fragen und Annahmen. Legt nichts an: Der Benutzer sieht die Vorschau und bestätigt sie selbst. Für Änderungen den ganzen Entwurf erneut senden. Nur für Arbeitspakete: Durchlaufen viele gleichartige Objekte denselben Ablauf, nimm project_design, auch wenn eine Master-Excel gewünscht ist.',
    inputSchema: schema({
      name: { type: 'string', description: 'Projektname' }, goal: { type: 'string', description: 'Ziel des Projekts' },
      tasks: { type: 'array', description: '1 bis 200 Arbeitspakete', items: TASK, free: true }, risks: { type: 'array', description: 'Risiken', items: RISK, free: true },
      questions: { type: 'array', description: 'Offene Fragen', items: { type: 'string' }, free: true }, assumptions: { type: 'array', description: 'Getroffene Annahmen', items: { type: 'string' }, free: true },
      ...PLANNING,
    }, ['name', 'goal', 'tasks']),
    run: (s, a, propose) => {
      let built: ReturnType<AppService['planDraft']>;
      try { built = s.planDraft(a); } catch (e) { throw new ToolError('INVALID_ARGUMENT', (e as Error).message); }
      const { data, ...preview } = built;
      propose({ kind: 'draft', draft: a, preview });
      return { created: false, note: 'Vorschau liegt dem Benutzer zur Bestätigung vor. Noch ist nichts angelegt.', workPackages: data.rows.length, dependencies: data.rel!.links.length, phases: data.rel!.blocks.length, questions: preview.questions };
    },
  },
  {
    name: 'project_extend', description: 'Ergänzt ein bestehendes Projekt: neue Arbeitspakete (Vorgänger als Objekt-ID oder Kennung eines neuen Pakets) und Ressourcen mit Zuordnung zu Objekten. Entfernt und überschreibt nichts. Ändert noch nichts: Der Benutzer bestätigt die Vorschau.',
    inputSchema: schema({ ...PROJECT, tasks: { type: 'array', description: 'Neue Arbeitspakete', items: ADDED, free: true }, assignments: { type: 'array', description: 'Ressourcen je bestehendem Objekt', items: ASSIGN, free: true }, links: { type: 'array', description: 'Zusätzliche Vorgänger für bestehende Objekte (auch Kennungen neuer Pakete)', items: LINK, free: true }, fields: { type: 'array', description: 'Neue Felder: data = Angabe, step = Prozessschritt mit Status', items: FIELD, free: true }, rules: { type: 'array', description: 'Regeln je Prozessschritt (Feldnamen): Pflicht, vorherige Schritte, Wertbedingungen. Bestehende Regeln werden nicht entfernt.', items: RULE, free: true }, ...SETUP, ...PLANNING }, ['project']),
    run: (s, a, propose) => {
      const { info } = project(s, a), { project: _, ...input } = a;
      let plan: ReturnType<AppService['planExtension']>;
      try { plan = s.planExtension(info.uuid, input); } catch (e) { throw new ToolError('INVALID_ARGUMENT', (e as Error).message); }
      const { name, revision, lines } = plan;
      propose({ kind: 'extend', project: info.uuid, name, revision, input, lines });
      return { applied: false, note: 'Vorschau liegt dem Benutzer zur Bestätigung vor. Noch ist nichts geändert.', lines };
    },
  },
  {
    name: 'project_analysis', description: 'Berechnete Auswertung eines Projekts: Termine und kritischer Pfad, Meilensteine, Kosten, Auslastung der Ressourcen und Risiken. Zahlen nicht selbst rechnen, sondern hier lesen.', inputSchema: schema(PROJECT, ['project']),
    run: (s, a) => {
      const { info, data } = project(s, a), plan = planOf(data), rel = data.rel;
      return {
        revision: info.revision,
        schedule: plan && { projectEnd: plan.projectEnd, critical: plan.critical.slice(0, 100), problems: plan.problems.slice(0, 20), objects: plan.rows.slice(0, 100).map(({ id, start, end, float }) => ({ id, start, end, float })) },
        milestones: milestonesOf(data).slice(0, 50).map((m) => ({ name: m.milestone.name, due: m.milestone.due, forecast: m.forecast, state: m.state, missing: m.missing.slice(0, 10) })),
        costs: rel?.mgmt ? budgetOf(data) : null,
        resources: loads(rel?.mgmt).map((l) => ({ name: l.resource.name, hours: l.hours, capacity: l.capacity, over: l.over, cost: l.cost, objects: l.objects.length })),
        risks: (rel?.risks ?? []).slice(0, 100).map((r) => ({ ...r, level: riskLevel(r) })),
      };
    },
  },
  {
    name: 'file_offer', description: 'Bietet dem Benutzer eine Datei zum Speichern an: master (Master-Excel), package (ZIP mit Master-Excel und Projektdatei), excel (Datentabelle), report (Bericht eines vorhandenen Profils), portfolio, pdf (Auswertung als PDF, optional mit Berichtsprofil) oder delegation (Erfassungsdatei für Dritte: objects und editable angeben; beim Speichern wird die Delegation im Projekt vermerkt). Der Benutzer wählt selbst den Speicherort.',
    inputSchema: schema({ kind: { type: 'string', description: 'master, package, excel, report, portfolio, pdf, documentation (Prozessbeschreibung, Datenwörterbuch, Abhängigkeiten) oder delegation' }, objects: { type: 'array', description: 'Objekt-IDs, nur bei delegation', items: { type: 'string' }, free: true }, editable: { type: 'array', description: 'Namen der Felder, die der Empfänger ausfüllt, nur bei delegation', items: { type: 'string' }, free: true }, recipient: { type: 'string', description: 'Empfänger, nur bei delegation' }, project: { type: 'string', description: 'UUID; nicht bei portfolio' }, profile: { type: 'string', description: 'Name des Berichtsprofils, nur bei report' } }, ['kind']),
    run: (s, a, propose) => {
      const kind = String(a['kind']) as FileOffer['kind'];
      const labels = { master: 'Master-Excel', package: 'Projektpaket (ZIP)', excel: 'Excel-Datentabelle', report: 'Bericht', portfolio: 'Portfolio', delegation: 'Erfassungsdatei', pdf: 'Auswertung (PDF)', documentation: 'Prozessdokumentation (PDF)' };
      if (!Object.hasOwn(labels, kind)) throw new ToolError('INVALID_ARGUMENT', 'Unbekannte Dateiart.');
      let id = '', name = 'Portfolio', profile = '';
      let delegation: FileOffer['delegation'];
      if (kind !== 'portfolio') {
        const { info, data } = project(s, a);
        id = info.uuid; name = info.name;
        if (kind === 'delegation') {
          const list = (v: unknown) => (Array.isArray(v) ? v.map(String) : []);
          const rows = list(a['objects']).map((o) => data.rows.findIndex((r) => r[data.id]!.trim() === o));
          const editable = list(a['editable']).map((n) => data.headers.indexOf(n));
          if (!rows.length || rows.includes(-1) || !editable.length || editable.includes(-1) || editable.includes(data.id)) throw new ToolError('INVALID_ARGUMENT', 'objects und editable müssen vorhandene Objekt-IDs und Feldnamen sein; die Objekt-ID ist nicht änderbar.');
          delegation = { rows, modes: data.headers.map((_, c) => (editable.includes(c) ? 'write' : c === data.id || c === data.label ? 'read' : 'omit')), recipient: String(a['recipient'] ?? '') };
          name = `${name} · Empfänger: ${delegation.recipient || 'nicht angegeben'} · ${rows.length} Objekte: ${rows.map((r) => data.rows[r]![data.id]).join(', ')} · ausfüllbar: ${editable.map((c) => data.headers[c]).join(', ')} · außerdem lesbar: ${delegation.modes.flatMap((m, c) => (m === 'read' ? [data.headers[c]] : [])).join(', ')}`;
        }
        if (kind === 'report' || (kind === 'pdf' && a['profile'])) {
          const found = data.rel?.audiences?.find((x) => x.name === a['profile']);
          if (!found) throw new ToolError('NOT_FOUND', 'Berichtsprofil nicht gefunden. Vorhanden: ' + (data.rel?.audiences?.map((x) => x.name).join(', ') || 'keines; der Benutzer legt es unter „Berichte“ an.'));
          profile = found.id;
        }
      }
      propose({ kind: 'file', file: { kind, project: id, profile, name, label: labels[kind], ...(delegation ? { delegation } : {}) } });
      return { saved: false, note: 'Die Datei wird dem Benutzer angeboten. Noch ist nichts gespeichert.' };
    },
  },
  {
    name: 'project_manage', description: 'Schlägt eine Verwaltungsaktion vor: rename (value = neuer Name), duplicate, archive, unarchive, backup (Sicherung jetzt), template (leere Vorlage aus der Struktur, value = Name) oder example (Beispielprojekt, value = id aus template_catalog; ohne project), delegation_close oder delegation_revoke (value = id aus delegation_list). Ausgeführt wird erst nach Bestätigung. Löschen und Wiederherstellen gibt es nicht.',
    inputSchema: schema({ action: { type: 'string', description: 'rename, duplicate, archive, unarchive, backup, template oder example' }, project: { type: 'string', description: 'UUID; nicht bei example' }, value: { type: 'string', description: 'neuer Name oder id des Beispiels' } }, ['action']),
    run: (s, a, propose) => {
      const action = String(a['action']) as Manage['action'], value = String(a['value'] ?? '').trim().slice(0, 120);
      let id = '', revision = 0, name = value;
      if (action === 'example') {
        const found = s.catalog().find((c) => c.id === value);
        if (!found) throw new ToolError('NOT_FOUND', 'Beispiel nicht gefunden; die id steht in template_catalog.');
        name = found.name;
      } else {
        const { info } = project(s, a);
        id = info.uuid; revision = info.revision; name = info.name;
      }
      if (action === 'rename' && !value) throw new ToolError('INVALID_ARGUMENT', 'value ist der neue Name.');
      const texts: Record<Manage['action'], string> = {
        rename: `Projekt „${name}“ umbenennen in „${value}“`, duplicate: `Projekt „${name}“ duplizieren`, archive: `Projekt „${name}“ archivieren`, unarchive: `Projekt „${name}“ aus dem Archiv holen`,
        delegation_close: `Delegation ${value} in „${name}“ als erledigt abschließen`, delegation_revoke: `Delegation ${value} in „${name}“ widerrufen (Rückgaben werden dann abgelehnt)`, backup: `Projekt „${name}“ jetzt sichern`, template: `Aus „${name}“ eine Vorlage ohne Objekte anlegen`, example: `Beispielprojekt „${name}“ anlegen`,
      };
      if (!Object.hasOwn(texts, action)) throw new ToolError('INVALID_ARGUMENT', 'Unbekannte Aktion.');
      propose({ kind: 'manage', action, project: id, revision, value, name, text: texts[action] });
      return { done: false, note: 'Der Benutzer muss die Aktion bestätigen.' };
    },
  },
  {
    name: 'capabilities_get', description: 'Tatsächliche Fähigkeiten dieser Version: Projektarten, Feldtypen, Regeloperatoren, Grenzen, Werkzeuge, Einschränkungen.', inputSchema: schema(),
    run: () => capabilities(TOOLS.map((t) => t.name)),
  },
  {
    name: 'requirements_ask', description: 'Stellt dem Benutzer strukturierte Rückfragen und speichert sie. Ohne dialog beginnt ein neuer Dialog. Je Frage: id, question, category, background, type (' + ANSWER_TYPES.join(', ') + '), options, default, priority (' + PRIORITIES.join(', ') + '), showIf {question, equals}, columns (bei type group), notBefore, min, max, answer (falls der Benutzer es schon gesagt hat). Bekannte Fragen werden nicht erneut gestellt.',
    inputSchema: schema({ dialog: { type: 'string', description: 'Kennung des Dialogs' }, mode: { type: 'string', description: WORK_MODES.join(', ') }, title: { type: 'string', description: 'kurzer Titel' }, questions: { type: 'array', description: 'Fragen', items: { type: 'object' }, free: true } }, ['questions']),
    run: (s, a, propose) => {
      const mode = (WORK_MODES as readonly string[]).includes(String(a['mode'])) ? a['mode'] as Dialog['mode'] : 'PROJECT_CREATE';
      const former = s.dialog(a['dialog']);
      // a finished dialog is not reopened; a further wish starts a new one
      const found = (former && former.state !== 'COMMITTED' && former.state !== 'CANCELLED' ? former : null) ?? newDialog(randomUUID(), String(a['title'] ?? ''), mode, new Date().toISOString());
      // choices of existing things come from the application, not from the model
      const real: Record<string, () => string[]> = { project: () => s.overview().projects.map((p) => p.name), template: () => s.catalog().map((c) => c.name), resource: () => [...new Set(s.overview().projects.flatMap((p) => s.open(p.uuid).data.rel?.mgmt?.resources?.map((r) => r.name) ?? []))] };
      const questions = (a['questions'] as any[]).map((q) => (real[q?.type] ? (real[q.type]!().length ? { ...q, options: real[q.type]!().slice(0, 30) } : { ...q, type: 'text' }) : q));
      const { dialog, added, known } = addQuestions(found, questions);
      s.saveDialog(dialog);
      propose({ kind: 'dialog', dialog: dialog.id });
      return { dialog: dialog.id, state: dialog.state, added, alreadyKnown: known, open: openQuestions(dialog).map((q) => q.id), note: 'Der Benutzer sieht die Fragen als Formular.' };
    },
  },
  {
    name: 'requirements_get', description: 'Stand eines Anforderungsdialogs: Antworten, Herkunft, Status, zugeordnete Elemente und Unterschiede der letzten Entwurfsrevisionen.',
    inputSchema: schema({ dialog: { type: 'string', description: 'Kennung des Dialogs' } }, ['dialog']),
    run: (s, a) => {
      const d = s.dialog(a['dialog']);
      if (!d) throw new ToolError('NOT_FOUND', 'Dialog nicht gefunden.');
      const [before, after] = d.drafts.slice(-2);
      return { id: d.id, mode: d.mode, state: d.state, revision: d.revision, requirements: d.requirements, draftRevision: d.drafts.at(-1)?.revision ?? 0, draft: d.drafts.at(-1)?.input, changes: before && after ? compare(before.summary, after.summary) : [] };
    },
  },
  {
    name: 'requirements_answer', description: 'Speichert Antworten, die der Benutzer im Gespräch gegeben hat. how: answer (Standard), default, skip oder assume. Nennt die betroffenen Elemente.',
    inputSchema: schema({ dialog: { type: 'string', description: 'Kennung des Dialogs' }, answers: { type: 'array', description: '[{id, value, how}]', items: { type: 'object' }, free: true } }, ['dialog', 'answers']),
    run: (s, a, propose) => {
      let d = s.dialog(a['dialog']);
      if (!d) throw new ToolError('NOT_FOUND', 'Dialog nicht gefunden.');
      const affected: string[] = [];
      for (const x of (a['answers'] as any[]).slice(0, 40)) { const next = answer(d, String(x?.id), x?.value, ['default', 'skip', 'assume'].includes(x?.how) ? x.how : 'answer'); d = next.dialog; affected.push(...next.affected); }
      s.saveDialog(d);
      propose({ kind: 'dialog', dialog: d.id });
      return { state: d.state, open: openQuestions(d).map((q) => q.id), affected: [...new Set(affected)], conflicting: d.requirements.filter((q) => q.status === 'CONFLICTING').map((q) => q.id) };
    },
  },
  {
    name: 'project_design', description: 'Entwirft ein vollständiges Prozess-, Hybrid-, Agil- oder Vorlagenprojekt (nichts wird angelegt). fields: [{name, role id|label|data|step, group, help, allowed, type (Feldtyp), mandatory, values, regex {pattern,error}, formula, numbering {schema}, width (half|wide), kind (status|date|yesno|approval|number|text, nur step), required, after [Schrittnamen], gates [{field, op, expected, compare, whenDate, days}]}]. Objekte: objects [{values {Feldname: Wert}, phase, resources}] oder generate {count, prefix, label, phases [{name, size}], values {Feld: {cycle [..]} oder {from, stepDays, every}}}.',
    inputSchema: schema({
      name: { type: 'string', description: 'Projektname' }, type: { type: 'string', description: PROJECT_TYPES.join(', ') }, goal: { type: 'string', description: 'Ziel und Umfang' },
      fields: { type: 'array', description: 'Felder und Prozessschritte', items: DESIGN_FIELD, free: true }, objects: { type: 'array', description: 'einzelne Objekte', items: { type: 'object' }, free: true },
      generate: { type: 'object', description: 'viele Objekte', properties: GENERATE, free: true }, links: { type: 'array', description: '[{from, to}] Objekt-IDs', items: { type: 'object' }, free: true },
      ...PLANNING, risks: { type: 'array', description: 'Risiken', items: RISK, free: true }, board: SETUP.board, sprints: SETUP.sprints,
      resources: { type: 'array', description: 'Ressourcenstamm [{name, capacity (Stunden), rate, perDay, days "1;2;3"}]', items: { type: 'object' }, free: true }, workdays: { type: 'array', description: '1=Montag', items: { type: 'integer' }, free: true }, deadlineWorkdays: { type: 'boolean', description: 'Fristen in Arbeitstagen' }, durationField: { type: 'string', description: 'Feld mit der Dauer' },
      assumptions: { type: 'array', description: 'Annahmen', items: { type: 'string' }, free: true }, questions: { type: 'array', description: 'offene Fragen', items: { type: 'string' }, free: true }, unsupported: { type: 'array', description: 'nicht Umsetzbares', items: { type: 'string' }, free: true },
      overrides: { type: 'object', description: 'einzelne Werte {Objekt-ID: {Feld: Wert}}', free: true }, coverage: { type: 'array', description: '[{requirement, elements}]', items: { type: 'object' }, free: true }, demo: { type: 'boolean', description: 'Demoversion mit erfundenen Daten' }, dialog: { type: 'string', description: 'Kennung des Anforderungsdialogs' },
    }, ['name', 'type', 'goal', 'fields']),
    run: (s, a, propose) => {
      const { dialog, demo, deadlineWorkdays, ...rest } = a as Args;
      const design = { ...rest, ...(demo === 'ja' || demo === true ? { demo: true } : {}), ...(deadlineWorkdays === 'ja' || deadlineWorkdays === true ? { deadlineWorkdays: true } : {}) };
      const done = s.designRevision(dialog, design);
      propose({ kind: 'design', draft: design, preview: done.preview, dialog: done.dialog, revision: done.revision, changes: done.changes });
      const p = done.preview;
      return { applied: false, status: 'zur Freigabe bereit', dialog: done.dialog, draftRevision: done.revision, objects: p.objects, fields: p.fields.length, steps: p.steps.length, gates: p.steps.reduce((n, x) => n + x.gates.length, 0), ruleViolations: p.violations, unsupported: p.unsupported, openRequired: done.openRequired, changes: done.changes, note: 'Der Benutzer sieht die vollständige Vorschau und legt das Projekt selbst an.' };
    },
  },
  {
    name: 'draft_update', description: 'Ändert den neuesten Entwurf eines Dialogs schrittweise (neue Revision), statt ihn neu zu senden. Große Entwürfe: zuerst mit project_design anlegen, dann in Teilen ergänzen. patch: fields (nach Name zusammengeführt), removeFields [Namen], sonst ersetzt jeder Eintrag den bisherigen (null entfernt).',
    inputSchema: schema({ dialog: { type: 'string', description: 'Kennung des Dialogs' }, patch: { type: 'object', description: 'Änderungen', free: true } }, ['dialog', 'patch']),
    run: (s, a, propose) => {
      const done = s.patchDraft(a['dialog'], a['patch']);
      propose({ kind: 'design', draft: done.design, preview: done.preview, dialog: done.dialog, revision: done.revision, changes: done.changes });
      return { applied: false, draftRevision: done.revision, objects: done.preview.objects, fields: done.preview.fields.length, steps: done.preview.steps.length, changes: done.changes };
    },
  },
  {
    name: 'operation_status', description: 'Stand und Schrittprotokoll eines Dialogs: offene Fragen, Entwurfsrevision, Anlage, Fehler.',
    inputSchema: schema({ dialog: { type: 'string', description: 'Kennung des Dialogs' } }, ['dialog']),
    run: (s, a) => {
      const d = s.dialog(a['dialog']);
      if (!d) throw new ToolError('NOT_FOUND', 'Dialog nicht gefunden.');
      return { state: d.state, open: openQuestions(d).map((q) => q.id), draftRevision: d.drafts.at(-1)?.revision ?? 0, project: d.project ?? null, operations: d.operations ?? [] };
    },
  },
  {
    name: 'help_search', description: 'Sucht im Handbuch der Anwendung. Für Fragen zur Bedienung nutzen, statt zu raten.', inputSchema: schema({ query: { type: 'string', description: 'Suchwörter' } }, ['query']),
    run: (_s, a) => {
      const words = String(a['query']).toLocaleLowerCase('de-DE').split(/\s+/).filter((w) => w.length > 2);
      const score = (text: string, weight: number) => words.filter((w) => text.toLocaleLowerCase('de-DE').includes(w)).length * weight;
      return CHAPTERS.map((c) => ({ c, n: score(c.title, 5) + score(c.goal, 2) + score(c.steps.join(' '), 1) })).filter((x) => x.n)
        .sort((x, y) => y.n - x.n).slice(0, 3).map(({ c }) => ({ title: c.title, goal: c.goal, requirements: c.requirements, steps: c.steps, errors: c.errors }));
    },
  },
  { name: 'portfolio_overview', description: 'Eine Zeile je aktivem Projekt.', inputSchema: schema(), run: (s) => s.portfolio() },
  { name: 'template_catalog', description: 'Verfügbare Beispielprojekte mit Branche und Methode.', inputSchema: schema(), run: (s) => s.catalog() },
];

function checkArgs(tool: Tool, args: Args) {
  const { properties, required } = tool.inputSchema;
  for (const name of required) if (args[name] === undefined) throw new ToolError('INVALID_ARGUMENT', `Angabe fehlt: ${name}`);
  for (const [name, value] of Object.entries(args)) {
    const p = Object.hasOwn(properties, name) ? properties[name] : undefined;
    if (!p) throw new ToolError('INVALID_ARGUMENT', `Unbekannte Angabe: ${name}`);
    const change = (x: any) => !!x && typeof x === 'object' && Object.keys(x).sort().join() === 'field,object,value' && Object.values(x).every((v) => typeof v === 'string' && v.length <= 2000);
    const valid = p.free ? (p.type === 'object' ? !!value && typeof value === 'object' && !Array.isArray(value) : Array.isArray(value)) : p.type === 'string' ? typeof value === 'string' && value.length <= (name === 'goal' ? 2000 : 200) : p.type === 'integer' ? Number.isInteger(value) : p.type === 'boolean' ? typeof value === 'boolean' : Array.isArray(value) && value.length >= 1 && value.length <= 50 && value.every(change);
    if (!valid) throw new ToolError('INVALID_ARGUMENT', `Ungültige Angabe: ${name}`);
  }
}

export interface Request { jsonrpc: '2.0'; id?: number | string; method: string; params?: { name?: string; arguments?: Args } }

export function createMcpServer(service: AppService, version: string, propose: (plan: Proposal) => void = () => {}) {
  return function handle(request: Request): object | null {
    if (request.id === undefined) return null; // a notification gets no answer
    const reply = (result: object) => ({ jsonrpc: '2.0', id: request.id, result });
    const fail = (code: number, message: string) => ({ jsonrpc: '2.0', id: request.id, error: { code, message } });
    if (request.method === 'initialize') return reply({ protocolVersion: PROTOCOL_VERSION, capabilities: { tools: {} }, serverInfo: { name: 'prozesstracking', version } });
    if (request.method === 'ping') return reply({});
    if (request.method === 'tools/list') return reply({ tools: TOOLS.map(({ name, description, inputSchema }) => ({ name, description, inputSchema, annotations: { readOnlyHint: true } })) });
    if (request.method !== 'tools/call') return fail(-32601, 'Unbekannte Methode.');
    const tool = TOOLS.find((t) => t.name === request.params?.name);
    if (!tool) return fail(-32602, 'Unbekanntes Werkzeug.');
    try {
      const args = request.params?.arguments ?? {};
      checkArgs(tool, args);
      return reply({ content: [{ type: 'text', text: JSON.stringify(tool.run(service, args, propose)) }], isError: false });
    } catch (e) {
      // no stack and no path reaches a model
      // messages of the domain checks are written for the user and let the model correct its input
      // the builders check pure input; their messages are passed on unless they could name a path
      const builder = ['project_draft', 'project_design', 'draft_update', 'project_extend', 'requirements_ask', 'requirements_answer'].includes(tool.name);
      const checked = e instanceof Error && !/[\\/][\w.-]+[\\/]|[A-Za-z]:\\/.test(e.message) && (builder || /^(Entwurf|Erweiterung|Anforderungen):/.test(e.message));
      const code = e instanceof ToolError ? e.code : checked ? 'INVALID' : 'FAILED';
      return reply({ content: [{ type: 'text', text: JSON.stringify({ code, message: e instanceof ToolError || checked ? (e as Error).message : 'Die Abfrage ist fehlgeschlagen.' }) }], isError: true });
    }
  };
}
