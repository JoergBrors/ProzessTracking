// Fictitious NE4 example projects. Dates are relative to today so that blocked and overdue objects stay visible.
import type { Gate, Kind, ProjectData, Step } from './model.js';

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
  };
}

export const DEMOS = {
  a: { name: 'Demo A – Einstieg', data: introduction },
  b: { name: 'Demo B – NE4-Ausbau', data: ne4 },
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
