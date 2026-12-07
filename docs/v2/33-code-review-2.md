# V2: Zweiter Code-Review (CR-14 bis CR-23, Stand 07.12.2026)

Geprüfter Ausgangsstand: `e8af226`. Regressionstests: `tests/unit/review2.test.mjs`.

| Nr | Einordnung | Korrektur | Grenze |
|---|---|---|---|
| CR-14 | bestätigt | Gemeinsame Grenzen für Schreiben und Lesen (XML 150 MB, Datei 160 MB); passt die Datei nicht, entfallen zuerst die Ergebnisblätter mit Hinweis, sonst wird nicht geschrieben | Getestet mit verkleinerten Grenzen; keine echte Datei an der Produktgrenze |
| CR-15 | bestätigt | Verweise mit Teilezahl, Länge und Prüfsumme; Nutzertexte in Verweisform werden ausgelagert; fehlende, doppelte, unbenutzte oder veränderte Teile sind Fehler | Prüfsumme erkennt Beschädigung, keine Fälschung |
| CR-16 | bestätigt | Vorschau liefert Stand-Token; Übernahme verlangt unveränderte Revision und Datei; die bearbeitete Datei bleibt als Kopie, dann wird neu geschrieben; Dateiname bleibt auch nach Ordnerwechsel | OneDrive: Konfliktkopien und Versionsverlauf verwaltet der Dienst, die App sieht nur die lokale Datei |
| CR-17 | bestätigt | Kein Abschneiden kleiner Werte; Grenzen schon während der Übersetzung; sonst feste Werte statt Excel-Formel | Zahlen ab 1e15 nicht als Excel-Formel |
| CR-18/19 | bestätigt | Jeder Abschluss zählt im Durchsatz; App und Excel nutzen dieselben Ereignisse und denselben Stichtag; Lücken werden genannt | Nicht Aufgezeichnetes bleibt unbekannt |
| CR-20 | Erweiterung | Tabelle `status_event`, Migration, Herkunft und Revision (ADR 0022) | Statuswerte nach Name, keine Board-ID |
| CR-21/22 | Erweiterung | Blätter „Ergebnis Info“ und „Ergebnis Warnungen“; fester Typvertrag statt Erraten aus Überschriften | – |
| CR-23 | bestätigt | Zurückgesetzte, früher abgelehnte oder nicht nachweislich neuere Werte werden nie vorausgewählt | Ein bestätigter Zwischenstand wird nicht als neue Delegationsrevision ausgegeben |

Angepasste Tests wegen gewollter Verhaltensänderung: `delegation.test.mjs` (Vorauswahl nach CR-23), `service.test.mjs` („neuere Datei“ ist jetzt Schema 3).

## Aus der Restimplementierung (Abschnitt 11)
Umgesetzt: Terminregeln wahlweise in Arbeitstagen (projektweit, nicht je Regel), Verlauf je Sprint, Migrationstests mit Dateien früherer Stände.
**Nicht umgesetzt:** projektübergreifende Stammdaten und Scopes; Import vorhandener Excel-Dropdowns, benannter Bereiche, Prüfungen und Formeln; Konfigurations-Merge; erweiterte Formel-Engine; Programmmanagement; projektübergreifende Abhängigkeiten, Meilensteine und Ressourcen; Portfolioaggregation; mehrere Kanban-Boards mit stabilen Board- und Status-IDs; eigene Hybridlogik; versionierter Vorlagenmanager; Überarbeitung der zwölf Demos; Delegationsrückläufer- und Konfliktbeispiele.

## Offene Punkte für ein späteres Release
Entscheidung des Eigentümers (07.12.2026): Diese Punkte werden in einem späteren Release umgesetzt, sie sind nicht Teil des aktuellen Stands.

- Projektübergreifende Stammdaten und Scopes
- Import vorhandener Excel-Dropdowns, benannter Bereiche, Prüfungen und Formeln
- Konfigurations-Merge und erweiterte Formel-Engine
- Programmmanagement, Portfolioaggregation, projektübergreifende Abhängigkeiten, Meilensteine und Ressourcen
- Mehrere Kanban-Boards (mit stabilen Board- und Status-IDs) und eigene Hybridlogik
- Versionierte Vorlagenverwaltung
- Überarbeitete Demos mit Delegationsrückläufer- und Konfliktbeispielen
