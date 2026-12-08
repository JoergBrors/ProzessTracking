// Fictional NE4 scenario (docs/v3/ki-definition.md, E2E-002): one process for 100 house connections. No real customers or places.
const date = (name, group) => ({ name, group, type: 'Datum', help: `${name} je Hausanschluss.` });
const text = (name, group) => ({ name, group, type: 'Text', help: `${name} je Hausanschluss.` });
const choice = (name, group, values) => ({ name, group, type: 'Einzelauswahl', values, help: `${name}: nur der passende Wert schaltet Folgeschritte frei.` });
const step = (name, group, more = {}) => ({ name, group, role: 'step', help: `Arbeitsschritt ${name}.`, ...more });

export const GROUPS = ['Stammdaten', 'Auftrag', 'Eigentümer', 'Genehmigungen', 'Leitungsauskunft', 'Begehung', 'Aufmaß', 'Planung', 'Material', 'Terminierung', 'Team', 'Verkehr', 'Tiefbau', 'Hauseinführung', 'Verkabelung', 'Spleißen', 'Messung', 'Montage', 'Abnahme', 'Mängel', 'Nachprüfung', 'Wiederherstellung', 'Dokumentation', 'Abrechnung', 'Abschluss'];

const PLAIN = {
  Stammdaten: ['Adresse erfasst', 'Anschlussart geklärt', 'Ansprechpartner erfasst'], Auftrag: ['Auftrag geprüft', 'Auftrag bestätigt', 'Kundeninformation versendet'],
  Eigentümer: ['Eigentümer ermittelt', 'Eigentümer informiert'], Leitungsauskunft: ['Leitungsauskunft angefragt', 'Leitungsauskunft geprüft', 'Konflikte bewertet'],
  Begehung: ['Begehung terminiert', 'Begehung durchgeführt', 'Fotos abgelegt'], Aufmaß: ['Aufmaß genommen', 'Trasse festgelegt', 'Aufmaß geprüft'],
  Planung: ['Feinplanung erstellt', 'Feinplanung geprüft', 'Stückliste erstellt'], Material: ['Material bestellt', 'Material geliefert', 'Material kommissioniert'],
  Terminierung: ['Grobtermin abgestimmt', 'Termin bestätigt', 'Anlieger informiert'], Verkehr: ['Beschilderung geplant', 'Absicherung aufgebaut', 'Absicherung abgebaut'],
  Tiefbau: ['Oberfläche geöffnet', 'Graben hergestellt', 'Rohr verlegt'], Hauseinführung: ['Bohrung hergestellt', 'Einführung abgedichtet', 'Leerrohr eingezogen'],
  Verkabelung: ['Kabel eingeblasen', 'Kabel im Haus verlegt', 'Kabel beschriftet'], Spleißen: ['Spleiß vorbereitet', 'Spleiß hergestellt', 'Spleißkassette dokumentiert'],
  Montage: ['Abschlusspunkt montiert', 'Dose gesetzt', 'Anlage beschriftet'], Wiederherstellung: ['Graben verfüllt', 'Oberfläche wiederhergestellt', 'Baustelle gereinigt'],
  Dokumentation: ['Lageplan abgelegt', 'Messprotokoll abgelegt', 'Fotodokumentation vollständig', 'Bestandsplan aktualisiert'], Abrechnung: ['Leistungen erfasst', 'Rechnung geprüft', 'Rechnung versendet'],
  Genehmigungen: ['Anträge zusammengestellt', 'Anträge eingereicht', 'Auflagen geprüft'], Team: ['Team vorgemerkt', 'Qualifikation geprüft'], Messung: ['Messgerät geprüft', 'Messprotokoll erstellt'],
  Abnahme: ['Abnahmetermin vereinbart', 'Begehung zur Abnahme', 'Protokoll unterschrieben'], Mängel: ['Mängel erfasst', 'Mängel zugewiesen'], Nachprüfung: ['Nachprüfung terminiert'], Abschluss: ['Kunde informiert', 'Unterlagen übergeben', 'Akte geschlossen', 'Erfahrungen festgehalten'],
};

export function ne4(today = '2027-03-01') {
  const fields = [
    { name: 'Objekt-ID', role: 'id', group: 'Stammdaten' }, { name: 'Bezeichnung', role: 'label', group: 'Stammdaten' },
    date('Plantermin', 'Terminierung'), text('Verbindliches Team', 'Team'), date('Abgabe Unterlagen', 'Dokumentation'),
    choice('Genehmigung Eigentümer', 'Genehmigungen', ['offen', 'erteilt', 'verweigert']), choice('Genehmigung Straße', 'Genehmigungen', ['offen', 'erteilt', 'nicht erforderlich', 'verweigert']),
    choice('Messergebnis', 'Messung', ['offen', 'bestanden', 'nicht bestanden']), { name: 'Messwert dB', group: 'Messung', type: 'Zahl', help: 'Gemessene Dämpfung.' },
    choice('Mangelstatus', 'Mängel', ['kein Mangel', 'offen', 'geschlossen']), choice('Nachprüfung', 'Nachprüfung', ['nicht nötig', 'offen', 'bestanden', 'nicht bestanden']),
    text('Nachweis Fotos', 'Dokumentation'), text('Nachweis Messprotokoll', 'Dokumentation'),
  ];
  for (const group of GROUPS) for (const name of PLAIN[group] ?? []) fields.push(step(name, group));
  const gate = (field, expected) => ({ field, op: 'equals', expected });
  fields.push(
    // permits run in parallel and block only what needs them
    step('Eigentümergenehmigung eingeholt', 'Genehmigungen', { gates: [gate('Genehmigung Eigentümer', 'erteilt')] }),
    step('Straßengenehmigung eingeholt', 'Genehmigungen', { required: false }),
    step('Team verbindlich zugeordnet', 'Team', { gates: [{ field: 'Verbindliches Team', op: 'filled', whenDate: 'Plantermin', days: 14 }] }),
    step('Tiefbau beginnen', 'Tiefbau', { after: ['Eigentümergenehmigung eingeholt'], gates: [{ field: 'Verbindliches Team', op: 'filled', whenDate: 'Plantermin', days: 5 }] }),
    step('Dämpfung gemessen', 'Messung', { gates: [{ field: 'Messwert dB', op: 'filled' }] }),
    step('Mangel behoben', 'Mängel', { required: false }),
    step('Nachprüfung durchgeführt', 'Nachprüfung', { required: false }),
    step('Abnahme erklären', 'Abnahme', { after: ['Dämpfung gemessen'], gates: [gate('Messergebnis', 'bestanden'), { field: 'Nachweis Messprotokoll', op: 'filled' }] }),
    step('Projektabschluss', 'Abschluss', { after: ['Abnahme erklären'], gates: [{ field: 'Plantermin', op: 'dateOrder', compare: 'Abgabe Unterlagen' }] }),
  );
  return {
    name: 'NE4 Hausanschlüsse (Test)', type: 'hybrid', goal: 'Fiktiv: 100 Hausanschlüsse in fünf Bauwellen herstellen und dokumentieren.', fields,
    generate: { count: 100, prefix: 'HA-', label: 'Hausanschluss Musterweg', phases: [1, 2, 3, 4, 5].map((n) => ({ name: 'Bauwelle ' + n, size: 20 })), values: { Plantermin: { from: today, every: 20, stepDays: 28 }, 'Genehmigung Eigentümer': { cycle: ['offen'] } } },
    milestones: [{ name: 'Erste Bauwelle abgeschlossen', due: today, tasks: ['HA-001', 'HA-020'] }], workdays: [1, 2, 3, 4, 5],
    assumptions: ['Fünf Bauwellen zu je 20 Anschlüssen'], unsupported: ['Automatische Eskalation an die Bauleitung'],
  };
}
