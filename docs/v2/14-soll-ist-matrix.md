# V2: Soll-Ist-Matrix (Stand 07.12.2026, Branch feature/v2-completion)

> **Freigabe 2.0.0:** Der Eigentümer hat Merge und Release angeordnet. Die Einordnungen unten stammen aus dem zweiten Review und wurden nicht neu bewertet; spätere Korrekturen stehen in `34-code-review-3.md` und `18-testbericht.md`.

Grundlage: Release-Abnahmecheckliste, Abschnitt 62 des Auftrags (`14-chatgptprompt.md`). Jede Zeile ist eine Prüfbedingung, nicht eine Funktion; die Einordnung nennt, was **belegt** ist. Details je Funktion: `20-implementierungsstatus.md`.

| Nr | Kriterium | Einordnung | Nachweis / Grenze |
|---|---|---|---|
| 1 | Vollständige Umsetzung von Issue #5 geprüft | Teilweise implementiert | Phasen I, J, K, P weitgehend; L, M, N, O offen (`19-rest-roadmap.md`) |
| 2 | Alle offenen Punkte aus 13-offene-punkte.md bearbeitet | Teilweise implementiert | Teilweise; Stand in `13` und `20` |
| 3 | Review-Befunde F01 bis F07 behoben und getestet | Implementiert und getestet | `17-review-findings.md`, `delegation.test.mjs`, `v2-master.test.mjs` |
| 4 | Vollständige Wiederherstellung allein aus Excel möglich | Implementiert und getestet | `v2-roundtrip.test.mjs`; Master mit allen Modulen in echtem Excel gespeichert und identisch zurückgelesen (Stand 514da94, `18-testbericht.md`) |
| 5 | Kein Verlust von Gates, Regeln, IDs oder Konfigurationen | Implementiert und getestet | Roundtrip-Test; Blätter `Prozess-Gates`, `Projektkonfiguration`, `Historie`, `Listen`, `Delegationshistorie`; Roundtrip in echtem Excel (`18-testbericht.md`) |
| 6 | Nummernkreise vollständig wiederherstellbar | Implementiert und getestet | `Nummernkreis-Zustand`, Roundtrip-Test |
| 7 | Reservierte Nummernbereiche sicher verwaltet | Implementiert und getestet | F03/F07; Ansicht „Nummernreservierungen“ mit Schließen |
| 8 | Automatische Master-Excel-Aktualisierung implementiert | Implementiert und getestet | `master-export.test.mjs`, e2e |
| 9 | Native Excel-Datentypen implementiert | Implementiert, externe Prüfung offen | Zahl, Datum, Währung, Prozent, Text; fester Typvertrag der Fachblätter; manuelle Prüfung in Excel offen |
| 10 | Native Excel-Formeln implementiert | Teilweise implementiert | Formelfelder auf Zahlenfeldern sind Excel-Zellformeln in nativen Tabellen (`excel-formulas.test.mjs`, in echtem Excel geprüft). Offen: Summen/Aggregationen, Datums-, Text- und Bedingungsformeln, Regex-Funktionen, Formeln in Delegationsdateien |
| 11 | Regex-Regeln in unterstützten Excel-Versionen implementiert | Implementiert, externe Prüfung offen | Profil `excel365` (`REGEXTEST`), Datei nur strukturell getestet |
| 12 | Statische und dynamische Wertelisten implementiert | Implementiert, externe Prüfung offen | Benannte Bereiche + Blatt `Auswahllisten`; Bedienung in Excel nicht manuell geprüft |
| 13 | Abhängige Dropdowns implementiert | Implementiert, externe Prüfung offen | `INDIRECT`/`MATCH` über benannte Bereiche; Bedienung in Excel nicht manuell geprüft |
| 14 | Konfiguration direkt über Excel möglich | Teilweise implementiert | Werte, neue Objekte per Merge; Konfigurationsblätter werden beim Merge nicht übernommen, nur beim Import als neues Projekt |
| 15 | Vertrauenswürdige Delegationsbaseline implementiert | Implementiert und getestet | F01, `delegation.test.mjs`; unveränderter Ausgabestand, versionierte Rückgaben (`23-delegationsarchitektur.md`) |
| 16 | Delegation kompletter Themenblöcke möglich | Implementiert und getestet | Ansicht „Delegationen“: Themenblock oder Sprint wählen (`selectObjects`, Test `delegation-management.test.mjs`) |
| 17 | Delegationsprofile, Historie und Rückgabefristen vorhanden | Implementiert und getestet | Fristen, Status, Historie der Statuswechsel und Werte, wiederverwendbare Profile und Teams (`29-phasen-l-bis-o.md`) |
| 18 | Vollständige Validierung sämtlicher Bearbeitungswege vorhanden | Implementiert und getestet | Eingabe, Delegationsrückgabe, Master-Import, Merge: eine Prüfpipeline (`checkCell`) |
| 19 | Objektübergreifende Abhängigkeiten integriert | Implementiert und getestet | Phase E/F |
| 20 | Grafischer Projektstrukturplan vorhanden | Bewusst ausgeschlossen | bewusst aus dem aktuellen Umfang genommen (keine grafischen Erweiterungen) |
| 21 | Interaktives Gantt-Diagramm vorhanden | Bewusst ausgeschlossen | Vorhandenes Gantt (SVG mit Tabellenalternative) bleibt; interaktives Bearbeiten bewusst aus dem aktuellen Umfang genommen |
| 22 | Grafischer Netzplan vorhanden | Bewusst ausgeschlossen | Netzplan bleibt Tabelle; Grafik bewusst aus dem aktuellen Umfang genommen |
| 23 | Baseline, Ist-Termine und Prognosen integriert | Implementiert und getestet | Ursprungsplan, Baseline, Ist, Restdauer, Prognose, Gesamt- und freier Puffer, Zieltermine (`tracking.test.mjs`, E2E „Termine“). Projektübergreifende Abhängigkeiten offen |
| 24 | Meilensteinmanagement vollständig | Teilweise implementiert | Projekt-Meilensteine mit Verantwortung, Fälligkeit, Baseline, Ist, Prognose, Objekten/Blöcken/Schritten und Abnahmekriterium (`tracking.test.mjs`). Offen: projektübergreifend, Abhängigkeiten zwischen Meilensteinen |
| 25 | Scrum einschließlich Story Points und agiler Kennzahlen | Teilweise implementiert | Sprints, Zuordnung, Board, Story Points, Burndown (aktueller Stand), Kapazität; kein tagesgenauer Verlauf |
| 26 | Kanban einschließlich WIP-Regeln und Kennzahlen | Teilweise implementiert | Board, WIP-Limit, Durchlauf-, Bearbeitungs-, Blockadezeit, Durchsatz (`flow.test.mjs`, `review2.test.mjs`); nur ein Board |
| 27 | Hybride Projektplanung integriert | Teilweise implementiert | Sprints und klassische Planung im selben Projekt; keine eigene Hybridlogik |
| 28 | Ressourcen- und Kapazitätsmanagement vorhanden | Teilweise implementiert | Auslastung je Tag/Woche/Monat mit Teilzeit, Arbeitstagen, Abwesenheiten, Ist- und Reststunden (`capacity.test.mjs`). Offen: parallele Projekte (gemeinsame Ressourcen) |
| 29 | Budget- und Kostenmanagement vorhanden | Teilweise implementiert | Plan, Baseline, Ist, Obligo, Rest, erwartete Gesamtkosten, Kostenarten je Projekt, Themenblock, Objekt (`capacity.test.mjs`). Offen: Programmebene |
| 30 | Risikomanagement vorhanden | Teilweise implementiert | Risikoliste mit Stufen im Bericht; keine Matrix |
| 31 | Adressatenprofile und Reporting vorhanden | Implementiert und getestet | Phase H |
| 32 | Portfolio- und Programmmanagement vorhanden | Teilweise implementiert | Portfolio ohne Programmebene |
| 33 | Vorlagenmanager vorhanden | Nicht implementiert | Phase O |
| 34 | Integrierte Demoprojekte vorhanden | Implementiert und getestet | Katalog mit zwölf Demos, `demo-catalog.test.mjs` |
| 35 | Passende Excel-Beispieldateien vorhanden | Teilweise implementiert | Master, leere Vorlage, Delegation, Bericht je Demo; Rückläufer und Konfliktbeispiele fehlen |
| 36 | NE4-Rückwärtskompatibilität geprüft | Implementiert und getestet | Demos A, B, D, Fixtures, e2e |
| 37 | Datenmigration geprüft | Implementiert und getestet | Schema 2 mit Migration; echte Dateien aus v0.9.2 und e8af226 (`migration-files.test.mjs`) |
| 38 | Backup und Recovery geprüft | Implementiert und getestet | `recovery.test.mjs`, `retention.test.mjs` grün |
| 39 | Sicherheits- und Manipulationstests durchgeführt | Teilweise implementiert | Delegationsmanipulation, Zip-/XML-Grenzen, Ordnerprüfung; kein externer Penetrationstest |
| 40 | Performance geprüft | Implementiert und getestet | `26-performance.md`, `scripts/perf-v2.mjs`, `scale.test.mjs` (zwei quadratische Engpässe gefunden und behoben) |
| 41 | Accessibility geprüft | Teilweise implementiert | axe hell/dunkel für alle Ansichten mit Daten; Screenreader, Zoom, Tastaturreihenfolge ausstehend |
| 42 | Praktische Excel-Kompatibilität nachgewiesen oder als Blocker dokumentiert | Teilweise implementiert | Automatisiert in echtem Excel unter Windows geprüft; manueller Praxistest und Excel für Mac offen |
| 43 | Windows- und macOS-Prüfungen nachgewiesen oder als offen dokumentiert | Teilweise implementiert | Testpakete für Windows und macOS auf CI gebaut und getestet (`18-testbericht.md`); Installation und Bedienung auf macOS nicht manuell geprüft, Store offen |
| 44 | Vollständige Anwenderhilfe vorhanden | Teilweise implementiert | Für alle vorhandenen Ansichten; Hilfe für noch nicht gebaute Module entfällt |
| 45 | Vollständige technische Dokumentation vorhanden | Teilweise implementiert | Docs 13 bis 28 |
| 46 | Alle tatsächlich verfügbaren automatisierten Tests erfolgreich | Implementiert und getestet | `18-testbericht.md` |
| 47 | Draft-Pull-Request mit vollständigem Implementierungsbericht erstellt | Implementiert und getestet | PR #16 (Entwurf) |
| 48 | Keine unautorisierten Releases oder Veröffentlichungen durchgeführt | Implementiert und getestet | Keine Merges, Tags, Releases |

## Zählung (aus der Tabelle oben)

- Implementiert und getestet: **21** von 48
- Implementiert, externe Prüfung offen: **4** von 48
- Teilweise implementiert: **19** von 48
- Nicht implementiert: **1** von 48
- Bewusst ausgeschlossen: **3** von 48
- Durch externe Voraussetzungen blockiert: **0** von 48

Kennzahl: **21 von 48** Prüfbedingungen sind implementiert und getestet, **25 von 48** mit „externe Prüfung offen“. Alle Zeilen zählen gleich; die Zahl sagt nichts über den Aufwand und ersetzt keine Abnahme. Issue #5 bleibt offen.

## Hinweise zur Einordnung
- „Implementiert und getestet“ heißt: automatisierte Tests laufen grün. Es heißt nicht, dass Anwender es geprüft haben.
- „Bewusst ausgeschlossen“: grafischer Projektstrukturplan, interaktives Gantt, grafischer Netzplan.
