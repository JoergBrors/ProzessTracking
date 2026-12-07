// Fictitious NE4 example projects. Dates are relative to today so that blocked and overdue objects stay visible.
import type { Gate, Kind, ProjectData, Step } from './model.js';
import type { Definitions } from './v2/definitions.js';

const shift = (today: string, days: number) => new Date(Date.parse(today + 'T00:00:00Z') + days * 86_400_000).toISOString().slice(0, 10);

/** Demo A: ten objects and a simple chain of steps. */
function introduction(): ProjectData {
  const headers = ['Objekt-ID', 'Adresse', 'Begehung', 'Planung', 'Montage', 'Abnahme'];
  const states = [['Erledigt', 'Erledigt', 'Erledigt', 'Erledigt'], ['Erledigt', 'Erledigt', 'In Bearbeitung', 'Offen'], ['Erledigt', 'In Bearbeitung', 'Offen', 'Offen'],
    ['In Bearbeitung', 'Offen', 'Offen', 'Offen'], ['Offen', 'Offen', 'Offen', 'Offen']];
  return {
    version: 1, headers, id: 0, label: 1,
    steps: [{ col: 2, required: true, deps: [] }, { col: 3, required: true, deps: [2] }, { col: 4, required: true, deps: [3] }, { col: 5, required: true, deps: [4] }],
    rows: Array.from({ length: 10 }, (_, i) => ['A-' + String(i + 1).padStart(3, '0'), 'Beispielweg ' + (i + 1), ...states[i % states.length]!]),
  };
}

const STREETS = ['Lindenstraße', 'Ahornweg', 'Gartenring', 'Mühlenweg', 'Schulstraße'];
export const NE4_HEADERS = ['Objekt-ID', 'Straße', 'Hausnummer', 'Wohneinheiten', 'Bauabschnitt', 'GEE', 'Begehung', 'Planung', 'Teamzuordnung',
  'Montagetermin', 'Montage', 'Fotodokumentation', 'Abnahme', 'Dokumentation', 'Bemerkungen'];

/** Demo B: fifty buildings with approvals, predecessors and deadline rules. */
function ne4(today: string): ProjectData {
  const c = (name: string) => NE4_HEADERS.indexOf(name);
  const due = (days: number, gate: Omit<Gate, 'whenDate' | 'days'>): Gate => ({ ...gate, whenDate: c('Montagetermin'), days });
  const step = (name: string, kind: Kind, deps: string[] = [], gates: Gate[] = [], required = true): Step => ({ col: c(name), kind, required, deps: deps.map(c), gates });
  const steps = [
    step('GEE', 'approval'),
    step('Begehung', 'status'),
    step('Planung', 'status', ['Begehung']),
    step('Teamzuordnung', 'text', [], [], false),
    step('Montagetermin', 'date', ['Planung']),
    step('Montage', 'status', ['Planung'], [{ source: c('GEE'), op: 'equals', expected: 'Ja', whenDate: null }, due(2, { source: c('Teamzuordnung'), op: 'filled' })]),
    step('Fotodokumentation', 'status', ['Montage']),
    step('Abnahme', 'status', ['Montage', 'Fotodokumentation']),
    step('Dokumentation', 'status', ['Abnahme']),
  ];
  const D = 'Erledigt', W = 'In Bearbeitung', O = 'Offen';
  // GEE, Begehung, Planung, Team, Termin in Tagen, Montage, Foto, Abnahme, Doku, Bemerkung
  const cases: [string, string, string, string, number | null, string, string, string, string, string][] = [
    ['Ja', D, D, 'Team 01', -20, D, D, D, D, 'Vollständig abgeschlossen'],
    ['Ja', D, D, 'Team 02', -3, D, D, O, O, 'Abnahme steht aus'],
    ['Ja', D, D, 'Team 03', 1, W, O, O, O, 'Montage läuft'],
    ['Ja', D, D, '', 1, O, O, O, O, 'Blockiert: Team fehlt kurz vor dem Montagetermin'],
    ['Nein', D, D, 'Team 01', 10, O, O, O, O, 'Blockiert: GEE liegt nicht vor'],
    ['Ja', D, D, '', -5, O, O, O, O, 'Überfällig: Termin verstrichen, kein Team'],
    ['Ja', D, W, 'Team 02', null, O, O, O, O, 'Planung in Arbeit'],
    ['Ja', D, O, '', null, O, O, O, O, 'Begehung erledigt'],
    ['Nein', O, O, '', null, O, O, O, O, 'Noch nicht begonnen'],
    ['Ja', D, D, 'Team 04', 14, O, O, O, O, 'Termin geplant'],
  ];
  const rows = Array.from({ length: 50 }, (_, i) => {
    const [gee, begehung, planung, team, days, montage, foto, abnahme, doku, note] = cases[i % cases.length]!;
    return ['NE4-' + String(i + 1).padStart(3, '0'), STREETS[Math.floor(i / 10)]!, String((i % 10) * 2 + 1), String(2 + ((i * 3) % 11)), 'BA ' + (Math.floor(i / 17) + 1),
      gee, begehung, planung, team, days === null ? '' : shift(today, days), montage, foto, abnahme, doku, note];
  });
  const group = (col: number) => (col <= c('Bauabschnitt') ? 'Gebäude' : col <= c('Montagetermin') ? 'Vorbereitung' : 'Ausführung');
  return {
    version: 1, headers: NE4_HEADERS.slice(), id: 0, label: 0, steps, rows,
    help: {
      intro: 'Fiktiver NE4-Ausbau: Erst Freigabe und Begehung, dann Planung und Termin, danach Montage, Nachweise und Abnahme.',
      fields: [
        { col: c('GEE'), text: 'Grundstückseigentümererklärung. Ohne sie darf nicht montiert werden.', values: 'Ja = liegt unterschrieben vor\nNein = fehlt noch' },
        { col: c('Teamzuordnung'), text: 'Das Montageteam. Spätestens zwei Tage vor dem Termin eintragen.', values: '' },
        { col: c('Montage'), text: 'Stand der Arbeiten im Gebäude.', values: 'In Bearbeitung = Team ist vor Ort\nErledigt = Montage vollständig' },
      ],
    },
    layout: NE4_HEADERS.map((name, col) => ({ col, group: group(col), width: name === 'Bemerkungen' ? 'wide' as const : 'half' as const })),
    defs: ne4Definitions(c, rows.length),
  };
}

/** V2 field definitions of Demo B: automatic object numbers, typed numbers and dates, and lists with stable entry ids. */
function ne4Definitions(c: (name: string) => number, objects: number): Definitions {
  const entries = (list: string, values: string[]) => values.map((display, i) => ({ id: list + (i + 1), list, display, active: true }));
  return {
    v: 1,
    fields: [
      { col: c('Objekt-ID'), type: 'Auto-ID', mandatory: true, counter: 'objekt' },
      { col: c('Wohneinheiten'), type: 'Zahl', mandatory: true },
      { col: c('Bauabschnitt'), type: 'Einzelauswahl', list: 'ba' },
      { col: c('GEE'), type: 'Einzelauswahl', list: 'janein' },
      { col: c('Montagetermin'), type: 'Datum' },
    ],
    lists: [{ id: 'ba', name: 'Bauabschnitt' }, { id: 'janein', name: 'Ja/Nein' }],
    entries: [...entries('ba', ['BA 1', 'BA 2', 'BA 3']), ...entries('janein', ['Ja', 'Nein'])],
    regexes: [], formulas: [],
    counters: [{ id: 'objekt', name: 'Objektnummer', schema: 'NE4-{SEQ:3}', start: 1, step: 1, last: objects, reset: 'Nie', reservations: [] }],
  };
}

/**
 * Demo D: a classic NE4 project with about 300 residential units. The columns, their priority (must / should) and
 * types come from the process template "Prozessverlauf - dokumentierter NE4 Ausbau"; all values are invented.
 * Each object is a building; the units add up to roughly 300.
 */
export const PRAXIS_HEADERS = ['Objekt-ID', 'Adresse', 'Standort', 'Straße', 'Hausnummer', 'Hausnummerzusatz', 'Wohneinheiten', 'Team-Nr.',
  'Auskundung Freigabe GWG', 'Auskundungstermin', 'Auskundung erfolgt', 'Auskundung in App dokumentiert, Protokoll erstellt', 'Auskundungsprotokoll Freigabe GWG',
  'GEE liegt vor', 'Schriftliche Anmeldung bei Bewohner', 'Montagetermin', 'Erstellung Montageprotokoll', 'Freigabe KSK oder GWG', 'Endabnahme (optional)', 'Rechnung erstellt'];

function praxis(today: string): ProjectData {
  const c = (name: string) => PRAXIS_HEADERS.indexOf(name);
  // Deterministic: the same project every time, only the dates move with today.
  let seed = 4711;
  const next = (n: number) => { seed = (seed * 1103515245 + 12345) % 2147483648; return Math.floor((seed / 2147483648) * n); };
  const towns = ['Musterstadt-Nord', 'Musterstadt-Süd', 'Musterstadt-Ost'];
  const streets = ['Lindenallee', 'Ahornweg', 'Gartenring', 'Mühlenweg', 'Schulstraße', 'Birkenhof', 'Am Park', 'Rosenstraße', 'Eichenweg', 'Bahnhofstraße', 'Wiesengrund', 'Kirchplatz'];
  const step = (name: string, kind: Kind, deps: string[] = [], gates: Gate[] = [], required = true): Step => ({ col: c(name), kind, required, deps: deps.map(c), gates });
  const steps: Step[] = [
    step('Team-Nr.', 'text', [], [], false),
    step('Auskundung Freigabe GWG', 'date'),
    step('Auskundungstermin', 'date', ['Auskundung Freigabe GWG']),
    step('Auskundung erfolgt', 'date', ['Auskundungstermin']),
    step('Auskundung in App dokumentiert, Protokoll erstellt', 'yesno', ['Auskundung erfolgt']),
    step('Auskundungsprotokoll Freigabe GWG', 'date', ['Auskundung in App dokumentiert, Protokoll erstellt']),
    step('GEE liegt vor', 'date'),
    step('Schriftliche Anmeldung bei Bewohner', 'date', ['Auskundungsprotokoll Freigabe GWG']),
    step('Montagetermin', 'date', ['Auskundungsprotokoll Freigabe GWG', 'GEE liegt vor', 'Schriftliche Anmeldung bei Bewohner']),
    // The team must stand two days before the installation date.
    step('Erstellung Montageprotokoll', 'date', ['Montagetermin'], [{ source: c('Team-Nr.'), op: 'filled', whenDate: c('Montagetermin'), days: 2 }]),
    step('Freigabe KSK oder GWG', 'date', ['Erstellung Montageprotokoll']),
    step('Endabnahme (optional)', 'date', ['Freigabe KSK oder GWG'], [], false),
    step('Rechnung erstellt', 'date', ['Freigabe KSK oder GWG']),
  ];
  // Done steps in process order; the stage says how far a building has come.
  const order = ['Auskundung Freigabe GWG', 'Auskundungstermin', 'Auskundung erfolgt', 'Auskundung in App dokumentiert, Protokoll erstellt', 'Auskundungsprotokoll Freigabe GWG',
    'GEE liegt vor', 'Schriftliche Anmeldung bei Bewohner', 'Montagetermin', 'Erstellung Montageprotokoll', 'Freigabe KSK oder GWG', 'Rechnung erstellt'];
  const rows: string[][] = [];
  let units = 0;
  for (let i = 0; units < 300; i++) {
    const row = Array<string>(PRAXIS_HEADERS.length).fill('');
    const homes = 1 + next(4) + (next(5) === 0 ? 4 + next(4) : 0);
    units += homes;
    const number = String(1 + ((i % 9) * 2) + (Math.floor(i / 9) % 2)), extra = next(6) === 0 ? 'abc'[next(3)]! : '';
    const street = streets[Math.floor(i / 9) % streets.length]!;
    row[c('Objekt-ID')] = 'NE4-' + String(i + 1).padStart(3, '0');
    row[c('Adresse')] = `${street} ${number}${extra ? ' ' + extra : ''}`;
    row[c('Standort')] = towns[Math.floor(i / 40) % towns.length]!;
    row[c('Straße')] = street;
    row[c('Hausnummer')] = number;
    row[c('Hausnummerzusatz')] = extra;
    row[c('Wohneinheiten')] = String(homes);
    // Stage 0..11: the first buildings are finished, the last ones have not started.
    const stage = Math.max(0, 11 - Math.floor((i * 12) / 80) + next(3) - 1);
    const done = Math.min(order.length, stage);
    order.slice(0, done).forEach((name, k) => { row[c(name)] = shift(today, -(order.length - k) * 4 - next(3)); });
    row[c('Auskundung in App dokumentiert, Protokoll erstellt')] = done >= 4 ? 'Ja' : '';
    // A building that is already being installed has a team; only planned ones may still lack it.
    if (done >= 7) row[c('Team-Nr.')] = done === 7 && next(6) === 0 ? '' : 'Team ' + String(1 + next(8)).padStart(2, '0');
    if (done === 7) row[c('Montagetermin')] = shift(today, next(9) - 2); // planned: partly past, partly soon
    if (done === 11 && next(3) === 0) row[c('Endabnahme (optional)')] = shift(today, -2);
    rows.push(row);
  }
  const group = (name: string) => (['Team-Nr.'].includes(name) ? 'Team & Einsatzplanung'
    : name.startsWith('Auskundung') ? 'Auskundung'
    : ['GEE liegt vor', 'Schriftliche Anmeldung bei Bewohner'].includes(name) ? 'Genehmigungen & Bewohner'
    : ['Montagetermin', 'Erstellung Montageprotokoll'].includes(name) ? 'Montage'
    : ['Freigabe KSK oder GWG', 'Endabnahme (optional)', 'Rechnung erstellt'].includes(name) ? 'Abnahme & Abschluss' : 'Objekt & Standort');
  return {
    version: 1, headers: PRAXIS_HEADERS.slice(), id: 0, label: 1, steps, rows,
    layout: PRAXIS_HEADERS.map((name, col) => ({ col, group: group(name), width: 'half' as const })),
    help: {
      intro: 'Prozessverlauf eines dokumentierten NE4-Ausbaus. Reihenfolge: Auskundung (Freigabe GWG, Termin, Durchführung, Protokoll), danach GEE und Anmeldung beim Bewohner, '
        + 'dann Montage, Freigabe KSK oder GWG und Rechnung. Pflichtschritte sind „must have“, die Endabnahme ist optional („should have“).',
      fields: [
        { col: c('Wohneinheiten'), text: 'Anzahl der Wohneinheiten im Gebäude.', values: '' },
        { col: c('Team-Nr.'), text: 'Das Montageteam. Spätestens zwei Tage vor dem Montagetermin muss ein Team eingetragen sein.', values: '' },
        { col: c('Auskundung Freigabe GWG'), text: 'Datum, an dem die Wohnungsgesellschaft (GWG) die Auskundung freigegeben hat.', values: '' },
        { col: c('Auskundung in App dokumentiert, Protokoll erstellt'), text: 'Ob die Auskundung in der App dokumentiert und das Protokoll erstellt wurde.', values: 'Ja = erledigt\nNein = noch nicht' },
        { col: c('GEE liegt vor'), text: 'Datum der Grundstückseigentümererklärung. Ohne sie darf nicht montiert werden.', values: '' },
        { col: c('Montagetermin'), text: 'Geplanter Montagetag. Setzt Auskundungsprotokoll, GEE und Anmeldung beim Bewohner voraus.', values: '' },
        { col: c('Freigabe KSK oder GWG'), text: 'Freigabe der Montage durch KSK oder GWG.', values: '' },
        { col: c('Endabnahme (optional)'), text: 'Optional („should have“): nur eintragen, wenn eine Endabnahme stattfindet.', values: '' },
      ],
    },
  };
}

export const DEMOS = {
  a: { name: 'Demo A – Einstieg', data: introduction },
  b: { name: 'Demo B – NE4-Ausbau', data: ne4 },
  d: { name: 'Demo D – NE4-Praxisprojekt (ca. 300 WE)', data: praxis },
} satisfies Record<string, { name: string; data: (today: string) => ProjectData }>;
export type DemoKey = keyof typeof DEMOS;

/**
 * Demo C: the sheets of the practice workbook for the Excel import. Rows are positional; title rows, a sub header,
 * a note line before the data, leading zeros, special characters and further sheets are intentional.
 */
export function practiceSheets(today: string): { name: string; rows: string[][] }[] {
  const header = ['Kunden-ID', 'Anschrift', 'PLZ', 'Wohneinheiten', 'Vorbereitung', '', 'Ausbau', '', '', 'Interne Notiz'];
  const sub = ['', '', '', '', 'GEE liegt vor', 'Begehung', 'Teamzuordnung', 'Montagetermin', 'Montage', ''];
  const rows = Array.from({ length: 12 }, (_, i) => ['00' + (4700 + i), 'Müller-Straße ' + (i + 1) + ' (Höfe & Gärten)', '0' + (1067 + i), String(3 + (i % 5)),
    i % 4 ? 'Ja' : 'Nein', i % 3 ? 'erledigt' : 'offen', i % 5 ? 'Team 0' + (1 + (i % 3)) : '', i % 2 ? shift(today, i - 4) : '', i % 6 === 1 ? 'in Arbeit' : 'offen', 'nur Beispiel']);
  return [
    { name: 'Deckblatt', rows: [['Fiktive Musterarbeitsmappe für ProzessTracking'], ['Alle Daten sind erfunden.'], ['Importiert wird das Blatt "Ausbauliste".']] },
    { name: 'Ausbauliste', rows: [['NE4-Ausbauliste Musterstadt (fiktiv)'], [], header, sub, ['Hinweis: Die Daten beginnen in Zeile 6.'], ...rows] },
    { name: 'Teams', rows: [['Team', 'Leitung'], ['Team 01', 'A. Beispiel'], ['Team 02', 'B. Muster'], ['Team 03', 'C. Probe']] },
  ];
}
