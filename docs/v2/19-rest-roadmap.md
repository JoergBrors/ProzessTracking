# V2: Rest-Roadmap

Was nach Phasen I, J, K und P noch fehlt, mit den Abhängigkeiten. Reihenfolge ist ein Vorschlag, keine Freigabe. Stand der Einzelpunkte: `20-implementierungsstatus.md`.

## Phase L – Delegationsmanagement
Umgesetzt: Cockpit (Empfänger, Auftrag, Frist, Fortschritt, Status, überfällig), Auswahl nach Themenblock oder Sprint, Abschließen, Widerruf (sperrt Rückgabe, schließt Reservierung), Teilrückgabe, Historie der Statuswechsel, Roundtrip über die Mastervorlage (`23-delegationsarchitektur.md`).
Zusätzlich umgesetzt: Teams und wiederverwendbare Profile (`29-phasen-l-bis-o.md`).
Offen: mehrere Empfänger je Objekt, Konflikt-Übersicht je Delegation im Cockpit, Oberfläche für Reservierungen (einsehen, schließen, verfallene Nummern freigeben), Rückläufer- und Konfliktbeispiele der Demos (D-04). Voraussetzung: keine; Grundlage (Baseline, Reservierung, Rückprüfung, Merge) steht.

## Phase M – Planung und Visualisierung
Umgesetzt: Gantt-Diagramm, Netzplan (Tabelle), Baseline mit Vergleich (`29-phasen-l-bis-o.md`).
Offen: PSP-Grafik, Netzplan als Grafik, Ist-Termine, Prognose, Neuplanung, Fristabgleich mit Prozessschritten. Voraussetzung: Zeichen-Komponente für SVG im Renderer (barrierefreie Alternative als Tabelle bleibt Pflicht).

## Phase N – Agile und hybride Methoden
Umgesetzt: Story Points, Burndown (aktueller Stand), Sprint-Kapazität, Rollen als Angabe.
Offen: tagesgenauer Burndown-Verlauf, Backlog-Rangfolge, mehrere Boards, Kanban-Kennzahlen (Durchlaufzeit, Cycle Time), Hybrid als eigene Logik.

## Phase O – Management
Umgesetzt: Ressourcen, Auslastung, Budget mit Abweichung und Prognose, Risikomatrix, Projektvorlage anlegen.
Offen: Programmebene, Vorlagenkatalog, zeitabhängige Kapazität. Voraussetzung für Budget: Währungsfelder und Formeln (vorhanden).

## Rest aus J, K, P
- Excel-Tabellen (ListObject) statt AutoFilter; Excel-Zellformeln; Import fremder Dropdowns und Datenüberprüfungen (K).
- Stammdaten global oder je Portfolio/Programm (heute je Projekt); Merge von Konfigurationsänderungen aus Excel (J).
- Excel-Praxistest, macOS, Store (externe Abnahme, `15-abnahmekriterien.md`).
- Screenreader-, Zoom- und Tastaturprüfung der V2-Ansichten (P).
- Messungen auf schwächerer Hardware; Anzeige sehr großer Tabellen (Renderer) bei mehr als 20 000 Objekten nicht gemessen (`26-performance.md`).

## Aktualisierung 07.12.2026 (zweiter Review)
Maßgeblich, wo ältere Abschnitte abweichen: `33-code-review-2.md` und `14-soll-ist-matrix.md` (Kennzahl dort: 21 von 48, mit externer Prüfung offen 25).

## Offene Punkte für ein späteres Release
Entscheidung des Eigentümers (07.12.2026): Diese Punkte werden in einem späteren Release umgesetzt, sie sind nicht Teil des aktuellen Stands.

- Projektübergreifende Stammdaten und Scopes
- Import vorhandener Excel-Dropdowns, benannter Bereiche, Prüfungen und Formeln
- Konfigurations-Merge und erweiterte Formel-Engine
- Programmmanagement, Portfolioaggregation, projektübergreifende Abhängigkeiten, Meilensteine und Ressourcen
- Mehrere Kanban-Boards (mit stabilen Board- und Status-IDs) und eigene Hybridlogik
- Versionierte Vorlagenverwaltung
- Überarbeitete Demos mit Delegationsrückläufer- und Konfliktbeispielen
