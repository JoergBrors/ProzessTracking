# V2: Soll-Ist-Matrix (Stand nach Phasen I, J, K, P)

Grundlage: Release-Abnahmecheckliste, Abschnitt 62 des Auftrags (`14-chatgptprompt.md`). Jede Zeile ist eine Prüfbedingung, nicht eine Funktion; die Einordnung nennt, was **belegt** ist. Details je Funktion: `20-implementierungsstatus.md`.

| Nr | Kriterium | Einordnung | Nachweis / Grenze |
|---|---|---|---|
| 1 | Vollständige Umsetzung von Issue #5 geprüft | Teilweise implementiert | Phasen I, J, K, P weitgehend; L, M, N, O offen (`19-rest-roadmap.md`) |
| 2 | Alle offenen Punkte aus 13-offene-punkte.md bearbeitet | Teilweise implementiert | Teilweise; Stand in `13` und `20` |
| 3 | Review-Befunde F01 bis F07 behoben und getestet | Implementiert und getestet | `17-review-findings.md`, `delegation.test.mjs`, `v2-master.test.mjs` |
| 4 | Vollständige Wiederherstellung allein aus Excel möglich | Implementiert und getestet | `v2-roundtrip.test.mjs` (Datei wird nicht von echtem Excel gelesen) |
| 5 | Kein Verlust von Gates, Regeln, IDs oder Konfigurationen | Implementiert und getestet | Roundtrip-Test; Blätter `Prozess-Gates`, `Projektkonfiguration`, `Historie`, `Listen`, `Delegationshistorie`; Roundtrip in echtem Excel (`18-testbericht.md`) |
| 6 | Nummernkreise vollständig wiederherstellbar | Implementiert und getestet | `Nummernkreis-Zustand`, Roundtrip-Test |
| 7 | Reservierte Nummernbereiche sicher verwaltet | Implementiert und getestet | F03/F07; keine Oberfläche zum Einsehen/Schließen (L) |
| 8 | Automatische Master-Excel-Aktualisierung implementiert | Implementiert und getestet | `master-export.test.mjs`, e2e |
| 9 | Native Excel-Datentypen implementiert | Implementiert, externe Prüfung offen | Zahl, Datum, Währung, Prozent, Text; `excel-native.test.mjs`; echtes Excel nicht geprüft |
| 10 | Native Excel-Formeln implementiert | Teilweise implementiert | Berechnungsformeln werden als Text/Beispiel geführt und von der App gerechnet; keine Excel-Zellformeln |
| 11 | Regex-Regeln in unterstützten Excel-Versionen implementiert | Implementiert, externe Prüfung offen | Profil `excel365` (`REGEXTEST`), Datei nur strukturell getestet |
| 12 | Statische und dynamische Wertelisten implementiert | Implementiert, externe Prüfung offen | Benannte Bereiche + Blatt `Auswahllisten`; echtes Excel nicht geprüft |
| 13 | Abhängige Dropdowns implementiert | Implementiert, externe Prüfung offen | `INDIRECT`/`MATCH` über benannte Bereiche; echtes Excel nicht geprüft |
| 14 | Konfiguration direkt über Excel möglich | Teilweise implementiert | Werte, neue Objekte per Merge; Konfigurationsblätter werden beim Merge nicht übernommen, nur beim Import als neues Projekt |
| 15 | Vertrauenswürdige Delegationsbaseline implementiert | Implementiert und getestet | F01, `delegation.test.mjs`; unveränderter Ausgabestand, versionierte Rückgaben (`23-delegationsarchitektur.md`) |
| 16 | Delegation kompletter Themenblöcke möglich | Umgesetzt | Ansicht „Delegationen“: Themenblock oder Sprint wählen (`selectObjects`, Test `delegation-management.test.mjs`) |
| 17 | Delegationsprofile, Historie und Rückgabefristen vorhanden | Umgesetzt | Fristen, Status, Historie der Statuswechsel und Werte, wiederverwendbare Profile und Teams (`29-phasen-l-bis-o.md`) |
| 18 | Vollständige Validierung sämtlicher Bearbeitungswege vorhanden | Implementiert und getestet | Eingabe, Delegationsrückgabe, Master-Import, Merge: eine Prüfpipeline (`checkCell`) |
| 19 | Objektübergreifende Abhängigkeiten integriert | Implementiert und getestet | Phase E/F |
| 20 | Grafischer Projektstrukturplan vorhanden | Nicht implementiert | Nur Tabellen (Phase M) |
| 21 | Interaktives Gantt-Diagramm vorhanden | Teilweise | Gantt als SVG mit Tabellenalternative; nicht interaktiv (kein Verschieben) |
| 22 | Grafischer Netzplan vorhanden | Teilweise | Netzplan als Tabelle (Vorgänger, Nachfolger, Puffer); keine Grafik |
| 23 | Baseline, Ist-Termine und Prognosen integriert | Teilweise | Baseline mit Vergleich; Ist-Termine und Neuplanung offen |
| 24 | Meilensteinmanagement vollständig | Teilweise implementiert | Meilensteine aus Aufwand 0; keine Baseline/Ist |
| 25 | Scrum einschließlich Story Points und agiler Kennzahlen | Teilweise implementiert | Sprints, Zuordnung, Board, Story Points, Burndown (aktueller Stand), Kapazität; kein tagesgenauer Verlauf |
| 26 | Kanban einschließlich WIP-Regeln und Kennzahlen | Teilweise implementiert | Board, WIP-Limit-Anzeige und Sperre beim Verschieben; keine Kennzahlen |
| 27 | Hybride Projektplanung integriert | Teilweise implementiert | Sprints und klassische Planung im selben Projekt; keine eigene Hybridlogik |
| 28 | Ressourcen- und Kapazitätsmanagement vorhanden | Teilweise | Ressourcen, Zuordnung, Auslastung (Gesamtstunden, nicht zeitabhängig) |
| 29 | Budget- und Kostenmanagement vorhanden | Teilweise implementiert | Kosten je Objekt per Formel; Budget mit Abweichung und Prognose in „Ressourcen“ |
| 30 | Risikomanagement vorhanden | Teilweise implementiert | Risikoliste mit Stufen im Bericht; keine Matrix |
| 31 | Adressatenprofile und Reporting vorhanden | Implementiert und getestet | Phase H |
| 32 | Portfolio- und Programmmanagement vorhanden | Teilweise implementiert | Portfolio ohne Programmebene |
| 33 | Vorlagenmanager vorhanden | Nicht implementiert | Phase O |
| 34 | Integrierte Demoprojekte vorhanden | Implementiert und getestet | Katalog mit zwölf Demos, `demo-catalog.test.mjs` |
| 35 | Passende Excel-Beispieldateien vorhanden | Teilweise implementiert | Master, leere Vorlage, Delegation, Bericht je Demo; Rückläufer und Konfliktbeispiele fehlen |
| 36 | NE4-Rückwärtskompatibilität geprüft | Implementiert und getestet | Demos A, B, D, Fixtures, e2e |
| 37 | Datenmigration geprüft | Implementiert und getestet | `migration-smoke.mjs`, `v2-persistence.test.mjs`; V2-Daten ohne Schemaänderung |
| 38 | Backup und Recovery geprüft | Implementiert und getestet | `recovery.test.mjs`, `retention.test.mjs` grün |
| 39 | Sicherheits- und Manipulationstests durchgeführt | Teilweise implementiert | Delegationsmanipulation, Zip-/XML-Grenzen, Ordnerprüfung; kein externer Penetrationstest |
| 40 | Performance geprüft | Implementiert und getestet | `26-performance.md`, `scripts/perf-v2.mjs`, `scale.test.mjs` (zwei quadratische Engpässe gefunden und behoben) |
| 41 | Accessibility geprüft | Teilweise implementiert | axe hell/dunkel für alle Ansichten mit Daten; Screenreader, Zoom, Tastaturreihenfolge ausstehend |
| 42 | Praktische Excel-Kompatibilität nachgewiesen oder als Blocker dokumentiert | Durch externe Voraussetzungen blockiert | Abnahmeblocker: kein echtes Excel verfügbar (`16-excel-kompatibilitaet.md`) |
| 43 | Windows- und macOS-Prüfungen nachgewiesen oder als offen dokumentiert | Durch externe Voraussetzungen blockiert | Nur Windows-Entwicklungsrechner; macOS und Store offen |
| 44 | Vollständige Anwenderhilfe vorhanden | Teilweise implementiert | Für alle vorhandenen Ansichten; Hilfe für noch nicht gebaute Module entfällt |
| 45 | Vollständige technische Dokumentation vorhanden | Teilweise implementiert | Docs 13 bis 28 |
| 46 | Alle tatsächlich verfügbaren automatisierten Tests erfolgreich | Implementiert und getestet | `18-testbericht.md` |
| 47 | Draft-Pull-Request mit vollständigem Implementierungsbericht erstellt | Nicht implementiert | Für `feature/v2-completion` nicht bestätigt |
| 48 | Keine unautorisierten Releases oder Veröffentlichungen durchgeführt | Implementiert und getestet | Keine Merges, Tags, Releases |

## Zählung (aus der Tabelle oben)

- Implementiert und getestet: **17** von 48
- Implementiert, externe Prüfung offen: **4** von 48
- Teilweise implementiert: **16** von 48
- Nicht implementiert: **9** von 48
- Bewusst ausgeschlossen: **0** von 48
- Durch externe Voraussetzungen blockiert: **2** von 48

Nachvollziehbare Kennzahl: **17 von 48** Prüfbedingungen sind implementiert und getestet; zählt man „externe Prüfung offen“ hinzu, sind es **21 von 48**. Die Kennzahl gewichtet alle Zeilen gleich und sagt nichts über den Aufwand; sie ersetzt keine Abnahme. Issue #5 bleibt offen.

## Hinweise zur Einordnung
- „Implementiert und getestet“ heißt: automatisierte Tests laufen grün (`18-testbericht.md`). Es heißt nicht, dass es in echtem Excel, auf macOS oder durch Anwender geprüft wurde.
- „Durch externe Voraussetzungen blockiert“ benennt die Abnahmeblocker (echtes Excel, macOS), die der Eigentümer oder eine Testperson auflösen muss.
- „Bewusst ausgeschlossen“ ist heute leer: Mehrbenutzerbetrieb, Benutzerverwaltung und Verschlüsselung sind in `13-offene-punkte.md` als bewusst nicht Teil dieser Arbeit genannt, aber nicht Teil der Checkliste.
