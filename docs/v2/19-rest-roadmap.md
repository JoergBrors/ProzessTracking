# V2: Rest-Roadmap

Was nach Phasen I, J, K und P noch fehlt, mit den Abhängigkeiten. Reihenfolge ist ein Vorschlag, keine Freigabe. Stand der Einzelpunkte: `20-implementierungsstatus.md`.

## Phase L – Delegationsmanagement
Umgesetzt: Cockpit (Empfänger, Auftrag, Frist, Fortschritt, Status, überfällig), Auswahl nach Themenblock oder Sprint, Abschließen, Widerruf (sperrt Rückgabe, schließt Reservierung), Teilrückgabe, Historie der Statuswechsel, Roundtrip über die Mastervorlage (`23-delegationsarchitektur.md`).
Offen: wiederverwendbare Delegationsprofile (Feldmodi speichern und anwenden), Teams als eigene Stammdaten, mehrere Empfänger je Objekt, Konflikt-Übersicht je Delegation im Cockpit, Oberfläche für Reservierungen (einsehen, schließen, verfallene Nummern freigeben), Rückläufer- und Konfliktbeispiele der Demos (D-04). Voraussetzung: keine; Grundlage (Baseline, Reservierung, Rückprüfung, Merge) steht.

## Phase M – Planung und Visualisierung
Offen: PSP-Grafik, Netzplan, Gantt, Baseline, Ist-Termine, Prognose, Neuplanung, Fristabgleich mit Prozessschritten. Voraussetzung: Zeichen-Komponente für SVG im Renderer (barrierefreie Alternative als Tabelle bleibt Pflicht).

## Phase N – Agile und hybride Methoden
Offen: Story Points, Burndown, Velocity, Backlog-Rangfolge, Sprint-Kapazität, mehrere Boards, Rollen (Product Owner, Scrum Master), Kanban-Kennzahlen (Durchlaufzeit, Cycle Time), Hybrid als eigene Logik.

## Phase O – Management
Offen: Ressourcen und Kapazitäten, Budget- und Kostenreporting, Risikomatrix, Programmebene, Vorlagenmanager. Voraussetzung für Budget: Währungsfelder und Formeln (vorhanden).

## Rest aus J, K, P
- Excel-Tabellen (ListObject) statt AutoFilter; Excel-Zellformeln; Import fremder Dropdowns und Datenüberprüfungen (K).
- Stammdaten global oder je Portfolio/Programm (heute je Projekt); Merge von Konfigurationsänderungen aus Excel (J).
- Excel-Praxistest, macOS, Store (externe Abnahme, `15-abnahmekriterien.md`).
- Screenreader-, Zoom- und Tastaturprüfung der V2-Ansichten (P).
- Messungen auf schwächerer Hardware; Anzeige sehr großer Tabellen (Renderer) bei mehr als 20 000 Objekten nicht gemessen (`26-performance.md`).
