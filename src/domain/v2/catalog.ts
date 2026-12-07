// Demo catalog: twelve realistic but entirely fictitious IT-management example projects (extension D of the V2 mandate).
// Each demo is generated deterministically from a small specification, so that the data is reproducible and no real customer data exists anywhere.
// Dates are relative to "today" like the older demos. Every demo uses field types, lists (dependent), regex, a number range, a formula,
// topic blocks, dependencies, milestones, a planning calendar, risks and report profiles; agile methods also get sprints and a board.
import type { ProjectData, Step } from '../model.js';
import type { Definitions } from './definitions.js';
import { recomputeRow, withDefaults } from './definitions.js';
import { exprFromNames } from './definitions.js';
import type { Relations, Risk } from './relations.js';

export type Method = 'Scrum' | 'Wasserfall' | 'Hybrid' | 'Kanban' | 'Stage-Gates' | 'Scrumban' | 'Programm' | 'Portfolio' | 'Kritischer Pfad';
export interface CatalogDemo {
  id: string; name: string; industry: string; method: Method; summary: string; objects: number;
  /** Short guided tour through the demo (what to look at, in which view). */
  guide: string[];
  data: (today: string) => ProjectData;
}

interface Spec {
  id: string; name: string; industry: string; method: Method; summary: string; prefix: string; count: number; seed: number;
  areas: string[]; people: string[][]; steps: string[]; verbs: string[]; things: string[];
  dayRate: number; risks: [string, string, string, string, string][]; guide: string[]; agile?: boolean; milestoneEvery: number; unit: string;
}

const shift = (today: string, days: number) => new Date(Date.parse(today + 'T00:00:00Z') + days * 86_400_000).toISOString().slice(0, 10);
/** Small deterministic generator (mulberry32): the same specification always yields the same project. */
function rng(seed: number) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

const HEADERS = ['Objekt-ID', 'Bezeichnung', 'Bereich', 'Verantwortlich', 'Priorität', 'Aufwand (PT)', 'Tagessatz', 'Kosten', 'Termin', 'Ticket'];
const FIXED = HEADERS.length;

function build(spec: Spec, today: string): ProjectData {
  const rand = rng(spec.seed), pick = <T>(list: T[]) => list[Math.floor(rand() * list.length)]!;
  const headers = [...HEADERS, ...spec.steps];
  const stepCols = spec.steps.map((_, i) => FIXED + i);
  const steps: Step[] = stepCols.map((col, i) => ({ col, required: true, deps: i ? [col - 1] : [] }));
  const defs: Definitions = {
    v: 1,
    fields: [
      { col: 0, type: 'Auto-ID', counter: 'NK1', mandatory: true },
      { col: 1, type: 'Text', mandatory: true },
      { col: 2, type: 'Einzelauswahl', list: 'bereiche', mandatory: true },
      { col: 3, type: 'Referenz', list: 'personen', parent: 2 },
      { col: 4, type: 'Einzelauswahl', list: 'prio', default: 'Mittel' },
      { col: 5, type: 'Zahl' },
      { col: 6, type: 'Währung', default: spec.dayRate.toFixed(2) },
      { col: 7, type: 'Formel' },
      { col: 8, type: 'Datum' },
      { col: 9, type: 'Text', regex: 'ticket' },
    ],
    lists: [{ id: 'bereiche', name: 'Bereiche', kind: 'Abteilung' }, { id: 'personen', name: 'Personen', kind: 'Mitarbeiter' }, { id: 'prio', name: 'Prioritäten', kind: 'Priorität' }],
    entries: [
      ...spec.areas.map((a, i) => ({ id: 'B' + (i + 1), list: 'bereiche', display: a, active: true })),
      ...spec.people.flatMap((group, i) => group.map((p, j) => ({ id: `P${i + 1}_${j + 1}`, list: 'personen', display: p, parent: 'B' + (i + 1), active: true }))),
      ...['Hoch', 'Mittel', 'Niedrig'].map((p, i) => ({ id: 'R' + (i + 1), list: 'prio', display: p, active: true })),
    ],
    regexes: [{ id: 'ticket', pattern: '^[A-Z]{2,5}-[0-9]{3,5}$', error: 'Ticketnummer wie ABC-1234' }],
    formulas: [{ id: 'kosten', col: 7, expr: exprFromNames('[Aufwand (PT)]*[Tagessatz]', headers) }],
    counters: [{ id: 'NK1', name: 'Objektnummern', schema: spec.prefix + '-{SEQ:3}', start: 1, step: 1, last: spec.count, reset: 'Nie', reservations: [] }],
  };
  const rows: string[][] = [];
  const ids: string[] = [];
  const areaOf: number[] = [];
  const progressDone = spec.method === 'Stage-Gates' ? 0.3 : 0.4;
  for (let i = 0; i < spec.count; i++) {
    const id = spec.prefix + '-' + String(i + 1).padStart(3, '0');
    const milestone = (i + 1) % spec.milestoneEvery === 0;
    const area = Math.min(spec.areas.length - 1, Math.floor((i / spec.count) * spec.areas.length));
    areaOf.push(area); ids.push(id);
    const effort = milestone ? 0 : 2 + Math.floor(rand() * 13);
    const state = i / spec.count < progressDone ? 3 : i / spec.count < progressDone + 0.1 ? 1 : 0; // number of finished steps
    const stepValues = spec.steps.map((_, s) => (s < state ? 'Erledigt' : s === state && state > 0 ? 'In Bearbeitung' : 'Offen'));
    const row = Array<string>(headers.length).fill('');
    row[0] = id;
    row[1] = milestone ? `Meilenstein: ${pick(spec.things)} abgeschlossen` : `${pick(spec.verbs)} ${pick(spec.things)}`;
    row[2] = spec.areas[area]!;
    row[3] = pick(spec.people[area]!);
    row[4] = ['Hoch', 'Mittel', 'Niedrig'][Math.floor(rand() * 3)]!;
    row[5] = String(effort);
    row[6] = (spec.dayRate + Math.floor(rand() * 5) * 20).toFixed(2);
    row[8] = shift(today, Math.round((i / spec.count) * 240) - 60);
    row[9] = spec.prefix.replace(/[^A-Z]/g, '').padEnd(2, 'X').slice(0, 4) + '-' + (1000 + i * 7);
    stepValues.forEach((v, s) => (row[stepCols[s]!] = v));
    rows.push(recomputeRow(defs, withDefaults(defs, row)));
  }
  // dependencies: a chain inside every area, plus a few links from one area to the next (always forward, so no cycle)
  const links: Relations['links'] = [];
  const lastIn: Record<number, number> = {};
  ids.forEach((id, i) => { const a = areaOf[i]!; if (lastIn[a] !== undefined) links.push({ from: ids[lastIn[a]!]!, to: id, type: 'EA', lag: 0 }); lastIn[a] = i; });
  for (let a = 0; a + 1 < spec.areas.length; a++) { const from = ids[lastIn[a]!], first = areaOf.indexOf(a + 1); if (from && first >= 0) links.push({ from, to: ids[first]!, type: 'EA', lag: 1 }); }
  const blocks = spec.areas.map((name, i) => ({ id: 'B' + (i + 1), name }));
  const blockOf = Object.fromEntries(ids.map((id, i) => [id, 'B' + (areaOf[i]! + 1)]));
  const risks: Risk[] = spec.risks.map(([risk, probability, impact, measure, owner], i) => ({ id: 'R' + (i + 1), risk, probability, impact, measure, owner }));
  const rel: Relations = {
    v: 1, blocks, blockOf, links, risks,
    plan: { start: shift(today, -60), durationCol: 5, dateCol: null, defaultDays: 3, workdays: [1, 2, 3, 4, 5], holidays: [shift(today, 30), shift(today, 31)] },
    audiences: [
      { id: 'A1', name: 'Lenkungskreis', sections: ['Kennzahlen', 'Meilensteine', 'Risiken'], fields: [] },
      { id: 'A2', name: 'Team', sections: ['Objekte', 'Termine'], fields: [3, 4, 8] },
    ],
  };
  if (spec.agile) {
    const per = Math.ceil(spec.count / 6);
    const sprints = Array.from({ length: 4 }, (_, i) => ({ id: 'S' + (i + 1), goal: `Ziel ${i + 1}: ${spec.areas[i % spec.areas.length]}`, start: shift(today, -28 + i * 14), end: shift(today, -15 + i * 14) }));
    rel.agile = {
      sprints, sprintOf: Object.fromEntries(ids.slice(0, per * 4).map((id, i) => [id, 'S' + (Math.floor(i / per) + 1)])),
      board: { statusCol: stepCols[Math.min(1, stepCols.length - 1)]!, columns: [{ name: 'Offen' }, { name: 'In Bearbeitung', wip: Math.max(8, Math.round(spec.count / 6)) }, { name: 'Erledigt', done: true }] },
    };
    rel.audiences![1]!.sections.push('Sprints', 'Board');
  }
  return { version: 1, headers, id: 0, label: 1, steps, rows, defs, rel };
}

const SPECS: Spec[] = [
  { id: 'it01', name: 'IT-Demo 01 – Kundenportal (Scrum)', industry: 'Software', method: 'Scrum', summary: 'Neues Self-Service-Portal in vier Sprints: Backlog, Sprintziele und Board.', prefix: 'KP', count: 60, seed: 11, agile: true, milestoneEvery: 12, unit: 'Story',
    areas: ['Frontend', 'Backend', 'Qualität', 'Betrieb'], people: [['Anna Alt', 'Ben Bauer'], ['Cem Cord', 'Dora Dietz'], ['Eva Ernst'], ['Finn Fuchs', 'Gina Groß']],
    steps: ['Refinement', 'Entwicklung', 'Test', 'Abnahme'], verbs: ['Umsetzen:', 'Prüfen:', 'Verfeinern:', 'Anbinden:'], things: ['Anmeldung', 'Profilseite', 'Rechnungsansicht', 'Ticketformular', 'Suche', 'Benachrichtigungen', 'API-Gateway'], dayRate: 640,
    risks: [['Anforderungen ändern sich häufig', 'Hoch', 'Mittel', 'Sprintziele festschreiben, Änderungen über das Backlog', 'Product Owner'], ['Testumgebung zu klein', 'Mittel', 'Hoch', 'Umgebung vor Sprint 3 erweitern', 'Betrieb'], ['Schlüsselperson fällt aus', 'Niedrig', 'Hoch', 'Wissen im Team teilen', 'Scrum Master']],
    guide: ['Öffnen Sie „Agil“: vier Sprints mit Zielen und das Board mit WIP-Limit.', 'In „Struktur“ sehen Sie je Fachbereich einen Themenblock.', 'In „Berichte“ erhält das Team Sprints und Board, der Lenkungskreis nur Kennzahlen.'] },
  { id: 'it02', name: 'IT-Demo 02 – SAP-Migration (Wasserfall)', industry: 'ERP', method: 'Wasserfall', summary: 'Migration eines ERP-Systems in klassischen Phasen mit Abhängigkeiten und Meilensteinen.', prefix: 'SAP', count: 90, seed: 22, milestoneEvery: 15, unit: 'Arbeitspaket',
    areas: ['Konzeption', 'Datenmigration', 'Schnittstellen', 'Test', 'Produktivsetzung'], people: [['Hanna Hell'], ['Ivo Imhof', 'Jana Jung'], ['Karl Kern'], ['Lea Lenz', 'Max Maier'], ['Nora Nolte']],
    steps: ['Konzept', 'Umsetzung', 'Test', 'Freigabe'], verbs: ['Migrieren:', 'Konzipieren:', 'Testen:', 'Freigeben:'], things: ['Stammdaten', 'Bewegungsdaten', 'Berechtigungen', 'Schnittstelle Finanzen', 'Schnittstelle Logistik', 'Berichtswesen'], dayRate: 880,
    risks: [['Datenqualität im Altsystem', 'Hoch', 'Hoch', 'Bereinigung vor der Migration, Probeläufe', 'Migrationsleitung'], ['Cutover-Fenster zu knapp', 'Mittel', 'Hoch', 'Generalprobe mit Zeitmessung', 'Projektleitung']],
    guide: ['„Termine“ zeigt den berechneten Plan; die Meilensteine haben Aufwand 0.', 'In „Struktur“ liegen die Abhängigkeiten (Ende → Anfang).', 'Ändern Sie den Aufwand eines Pakets: Kosten (Formel) und Termine folgen.'] },
  { id: 'it03', name: 'IT-Demo 03 – Microsoft-365-Rollout (Hybrid)', industry: 'Arbeitsplatz', method: 'Hybrid', summary: 'Pilotwellen agil, Rahmenplan klassisch: Hybridprojekt mit Sprints und festen Meilensteinen.', prefix: 'M365', count: 70, seed: 33, agile: true, milestoneEvery: 14, unit: 'Aufgabe',
    areas: ['Identität', 'Exchange und Teams', 'Endgeräte', 'Schulung'], people: [['Olga Opitz'], ['Paul Pohl', 'Quirin Quast'], ['Rosa Roth', 'Sven Stein'], ['Tina Thiel']],
    steps: ['Planung', 'Pilot', 'Rollout', 'Abschluss'], verbs: ['Einführen:', 'Pilotieren:', 'Schulen:', 'Migrieren:'], things: ['Postfächer', 'Teams-Kanäle', 'Conditional Access', 'Geräteprofile', 'Schulungsunterlagen', 'Support-Hotline'], dayRate: 720,
    risks: [['Widerstand in Fachbereichen', 'Mittel', 'Mittel', 'Schulung und Champions je Bereich', 'Change-Management'], ['Lizenzengpass', 'Niedrig', 'Hoch', 'Bestand vor jeder Welle prüfen', 'Einkauf']],
    guide: ['„Struktur“ gliedert die Einführung in Themenblöcke, „Agil“ zeigt die Pilotwellen als Sprints.', 'Das Profil „Team“ in „Berichte“ blendet Kosten und Tagessatz aus.'] },
  { id: 'it04', name: 'IT-Demo 04 – Cloud-Migration', industry: 'Infrastruktur', method: 'Hybrid', summary: 'Anwendungen wellenweise in die Cloud: Landing Zone, Wellenplanung, Abschaltung.', prefix: 'CLD', count: 80, seed: 44, agile: true, milestoneEvery: 16, unit: 'Anwendung',
    areas: ['Landing Zone', 'Welle 1', 'Welle 2', 'Außerbetriebnahme'], people: [['Uwe Urban'], ['Vera Voss', 'Walter Wulf'], ['Xenia Xander', 'Yvonne Yilmaz'], ['Zoran Zeller']],
    steps: ['Analyse', 'Migration', 'Abnahme', 'Abschaltung'], verbs: ['Migrieren:', 'Analysieren:', 'Abnehmen:', 'Abschalten:'], things: ['CRM', 'Dateiserver', 'Reporting-Datenbank', 'Intranet', 'Buchhaltung', 'Testsysteme'], dayRate: 760,
    risks: [['Abhängigkeiten zwischen Anwendungen unbekannt', 'Hoch', 'Hoch', 'Abhängigkeitsanalyse vor jeder Welle', 'Architektur'], ['Kosten steigen nach der Migration', 'Mittel', 'Mittel', 'Kostenüberwachung ab Welle 1', 'FinOps']],
    guide: ['Jede Welle ist ein Themenblock; „Termine“ zeigt, welche Anwendung auf welcher wartet.', 'Prüfen Sie in „Berichte“ den Lenkungskreis-Bericht mit den Risiken.'] },
  { id: 'it05', name: 'IT-Demo 05 – ITSM/ITIL-Verbesserung (Kanban)', industry: 'IT-Service', method: 'Kanban', summary: 'Laufende Verbesserungen am Service-Management als Kanban-Board mit WIP-Limit.', prefix: 'ITSM', count: 45, seed: 55, agile: true, milestoneEvery: 15, unit: 'Verbesserung',
    areas: ['Incident', 'Problem', 'Change', 'Service-Katalog'], people: [['Aaron Abel'], ['Britta Brandt'], ['Carsten Conrad', 'Dilara Demir'], ['Emil Eich']],
    steps: ['Erfassen', 'Bearbeiten', 'Prüfen', 'Schließen'], verbs: ['Verbessern:', 'Automatisieren:', 'Dokumentieren:', 'Messen:'], things: ['Eskalationsstufen', 'Wissensdatenbank', 'Änderungskalender', 'Servicekatalog', 'Kennzahlen', 'Vorlagen'], dayRate: 600,
    risks: [['WIP wächst über das Limit', 'Mittel', 'Mittel', 'Limit sichtbar machen, Pull statt Push', 'Service Owner']],
    guide: ['„Agil“ zeigt das Board; in „In Bearbeitung“ gilt ein WIP-Limit, bei Überschreitung erscheint „Limit überschritten“.'] },
  { id: 'it06', name: 'IT-Demo 06 – Cybersecurity-Programm (Stage-Gates)', industry: 'Sicherheit', method: 'Stage-Gates', summary: 'Sicherheitsmaßnahmen mit Freigabetoren: jeder Schritt setzt den vorherigen voraus.', prefix: 'SEC', count: 55, seed: 66, milestoneEvery: 11, unit: 'Maßnahme',
    areas: ['Governance', 'Schutzmaßnahmen', 'Erkennung', 'Reaktion'], people: [['Fabio Falk'], ['Greta Graf', 'Hugo Haas'], ['Ida Iser'], ['Jens Jost', 'Kim Kraus']],
    steps: ['Konzept', 'Freigabe', 'Umsetzung', 'Wirksamkeit'], verbs: ['Einführen:', 'Härten:', 'Überwachen:', 'Üben:'], things: ['Rollenkonzept', 'Patch-Management', 'Log-Auswertung', 'Notfallplan', 'Awareness-Training', 'Zugangskontrolle'], dayRate: 800,
    risks: [['Freigaben verzögern sich', 'Hoch', 'Mittel', 'Freigabetermine vorab einplanen', 'CISO'], ['Maßnahme wirkt nicht wie geplant', 'Mittel', 'Hoch', 'Wirksamkeitsprüfung als eigener Schritt', 'Sicherheitsarchitektur']],
    guide: ['In „Prozessvorlage“ sehen Sie die Tore: Ein Schritt lässt sich erst setzen, wenn der vorherige erledigt ist.', 'Versuchen Sie in „Objekte“, „Umsetzung“ vor „Freigabe“ zu erledigen: Die App weist es ab.'] },
  { id: 'it07', name: 'IT-Demo 07 – Rechenzentrumsumzug (kritischer Pfad)', industry: 'Infrastruktur', method: 'Kritischer Pfad', summary: 'Umzug mit langen Abhängigkeitsketten; Terminplanung zeigt, was den Endtermin bestimmt.', prefix: 'RZ', count: 100, seed: 77, milestoneEvery: 20, unit: 'Vorgang',
    areas: ['Vorbereitung', 'Netzwerk', 'Server und Storage', 'Umzugswochenende', 'Nacharbeit'], people: [['Lars Lang'], ['Mira Mohr', 'Nils Nagel'], ['Olli Otto', 'Pia Paulsen'], ['Quentin Quade'], ['Rita Rau']],
    steps: ['Planung', 'Vorbereitung', 'Durchführung', 'Prüfung'], verbs: ['Verkabeln:', 'Umziehen:', 'Prüfen:', 'Abbauen:'], things: ['Racks', 'Core-Switches', 'Storage-Systeme', 'Backup-Anlage', 'Klimatisierung', 'USV'], dayRate: 700,
    risks: [['Lieferverzug bei Hardware', 'Mittel', 'Hoch', 'Puffer in der Kette, Ersatzlieferant', 'Einkauf'], ['Umzugsfenster verschiebt sich', 'Niedrig', 'Hoch', 'Rückfallplan je Dienst', 'Betriebsleitung']],
    guide: ['„Termine“: Die längste Kette bestimmt das Ende; verlängern Sie einen Vorgang in der Kette und beobachten Sie den Endtermin.', 'Die Meilensteine (Aufwand 0) markieren die Etappen.'] },
  { id: 'it08', name: 'IT-Demo 08 – Release-Management (Scrumban)', industry: 'Software', method: 'Scrumban', summary: 'Regelmäßige Releases mit Kanban-Fluss und Sprint-Takt.', prefix: 'REL', count: 50, seed: 88, agile: true, milestoneEvery: 10, unit: 'Änderung',
    areas: ['Planung', 'Build und Test', 'Freigabe', 'Betrieb'], people: [['Sara Sander'], ['Timo Thum', 'Uta Uhl'], ['Vito Vogt'], ['Wanda Wolff']],
    steps: ['Eingeplant', 'Gebaut', 'Getestet', 'Ausgeliefert'], verbs: ['Bündeln:', 'Bauen:', 'Testen:', 'Ausliefern:'], things: ['Hotfix', 'Funktionsrelease', 'Datenbankmigration', 'Konfigurationsänderung', 'Release Notes'], dayRate: 650,
    risks: [['Regression im Release', 'Mittel', 'Hoch', 'Automatische Regressionstests vor Freigabe', 'QA-Leitung']],
    guide: ['Sprints geben den Takt, das Board zeigt den Fluss; „Berichte“ liefert den Releasestand für das Team.'] },
  { id: 'it09', name: 'IT-Demo 09 – Digitalisierungsprogramm', industry: 'Programm', method: 'Programm', summary: 'Mehrere Teilprojekte unter einem Programm: je Bereich ein Themenblock mit eigenen Terminen.', prefix: 'DIG', count: 120, seed: 99, agile: true, milestoneEvery: 20, unit: 'Vorhaben',
    areas: ['Kundenservice', 'Produktion', 'Verwaltung', 'Datenplattform', 'Change und Schulung'], people: [['Xaver Xu'], ['Yara Yoon', 'Zita Zahn'], ['Alma Auer'], ['Bruno Busch', 'Clara Cramer'], ['Dario Dahl']],
    steps: ['Idee', 'Konzept', 'Umsetzung', 'Betrieb'], verbs: ['Digitalisieren:', 'Automatisieren:', 'Vernetzen:', 'Schulen:'], things: ['Antragsprozess', 'Wartungsplanung', 'Rechnungseingang', 'Datenkatalog', 'Self-Service', 'Dashboards'], dayRate: 690,
    risks: [['Teilprojekte konkurrieren um Personal', 'Hoch', 'Mittel', 'Kapazitätsabgleich im Lenkungskreis', 'Programmleitung'], ['Nutzen schwer messbar', 'Mittel', 'Mittel', 'Kennzahlen je Teilprojekt festlegen', 'PMO']],
    guide: ['„Portfolio“ zeigt dieses Projekt neben den anderen Demos mit Ampel.', 'Jeder Themenblock ist ein Teilprojekt; das PMO-Profil in „Berichte“ sieht nur Objekte und Termine.'] },
  { id: 'it10', name: 'IT-Demo 10 – IT-Portfolio', industry: 'IT-Steuerung', method: 'Portfolio', summary: 'Vorhaben der IT bewerten und steuern: Priorität, Aufwand und Kosten je Vorhaben.', prefix: 'POR', count: 40, seed: 110, milestoneEvery: 10, unit: 'Vorhaben',
    areas: ['Wachstum', 'Pflicht und Recht', 'Modernisierung'], people: [['Elias Engel'], ['Fiona Fink', 'Gero Graf'], ['Hilde Horn']],
    steps: ['Antrag', 'Bewertung', 'Entscheidung', 'Start'], verbs: ['Bewerten:', 'Priorisieren:', 'Beauftragen:', 'Zurückstellen:'], things: ['Datenschutz-Anpassung', 'Altsystem-Ablösung', 'Kundenportal Phase 2', 'Automatisierung Rechnungen', 'Rechenzentrums-Strategie'], dayRate: 750,
    risks: [['Zu viele Vorhaben gleichzeitig', 'Hoch', 'Hoch', 'Priorisierung mit Kapazitätsgrenze', 'IT-Leitung']],
    guide: ['Nach Priorität und Kosten sortieren (Objekte): Welche Vorhaben sind teuer und niedrig priorisiert?', 'Der Lenkungskreis-Bericht zeigt Kennzahlen und Risiken auf einen Blick.'] },
  { id: 'it11', name: 'IT-Demo 11 – NE4-Glasfaserausbau', industry: 'Telekommunikation', method: 'Wasserfall', summary: 'Ausbau je Straße und Bauabschnitt mit Tiefbau, Montage und Abnahme.', prefix: 'NE4', count: 150, seed: 121, milestoneEvery: 25, unit: 'Ausbaupunkt',
    areas: ['Planung', 'Tiefbau', 'Montage', 'Aktivierung'], people: [['Ingo Irmer'], ['Jule Jahn', 'Kurt Kahl'], ['Lena Lutz', 'Mats Merz'], ['Nele Nau']],
    steps: ['Begehung', 'Planung', 'Montage', 'Abnahme'], verbs: ['Begehen:', 'Verlegen:', 'Montieren:', 'Abnehmen:'], things: ['Lindenstraße', 'Ahornweg', 'Gartenring', 'Mühlenweg', 'Schulstraße', 'Hauptstraße'], dayRate: 620,
    risks: [['Genehmigungen verzögern den Tiefbau', 'Hoch', 'Hoch', 'Anträge je Bauabschnitt frühzeitig stellen', 'Bauleitung'], ['Wetterbedingte Ausfälle', 'Mittel', 'Mittel', 'Puffer im Winter', 'Bauleitung']],
    guide: ['Die Prozessschritte entsprechen dem NE4-Ablauf: Montage erst nach Planung, Abnahme erst nach Montage.', 'Mit 150 Objekten eignet sich dieses Demo für Tabellenansicht, Filter und Delegation an Teams.'] },
  { id: 'it12', name: 'IT-Demo 12 – Bauprojekt Verwaltungsgebäude', industry: 'Bau', method: 'Wasserfall', summary: 'Neubau mit Gewerken, Abnahmen und festen Terminen; IT-Ausstattung als eigener Bereich.', prefix: 'BAU', count: 75, seed: 132, milestoneEvery: 15, unit: 'Gewerk',
    areas: ['Rohbau', 'Gebäudetechnik', 'Ausbau', 'IT-Ausstattung'], people: [['Oskar Oertel'], ['Petra Prinz', 'Rolf Rose'], ['Selma Seidel'], ['Tom Tietz', 'Ulla Ulrich']],
    steps: ['Ausschreibung', 'Ausführung', 'Abnahme', 'Gewährleistung'], verbs: ['Ausschreiben:', 'Errichten:', 'Abnehmen:', 'Dokumentieren:'], things: ['Fundament', 'Elektroinstallation', 'Lüftung', 'Trockenbau', 'Netzwerkverkabelung', 'Arbeitsplatzausstattung'], dayRate: 560,
    risks: [['Gewerke blockieren sich gegenseitig', 'Mittel', 'Hoch', 'Abhängigkeiten in der Terminplanung pflegen', 'Bauleitung']],
    guide: ['„Struktur“ zeigt die Abhängigkeiten zwischen den Gewerken; „Termine“ den Gesamtplan.', 'Die IT-Ausstattung hängt vom Ausbau ab: verschieben Sie einen Ausbau-Vorgang und sehen Sie die Folge.'] },
];

export const CATALOG: CatalogDemo[] = SPECS.map((s) => ({ id: s.id, name: s.name, industry: s.industry, method: s.method, summary: s.summary, objects: s.count, guide: s.guide, data: (today: string) => build(s, today) }));
export const catalogDemo = (id: string) => CATALOG.find((d) => d.id === id);
