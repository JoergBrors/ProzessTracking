# V2-Abschluss: Implementierungsstatus und persistente Aufgabenliste

Quelle: `docs/v2/14-chatgptprompt.md` (Master-Auftrag) plus Erweiterung „IT-Management-Demoprojekte“ (Nachtrag vom 07.12.2026, unten als D-Punkte). Branch: `feature/v2-completion` (auf `feature/v2-phase-h`). Diese Liste wird mit jedem Arbeitspaket fortgeschrieben; **nichts darin gilt als erledigt, was nicht in der Spalte Nachweis belegt ist.**

Status: ✔ umgesetzt und getestet · ◐ teilweise · ○ offen

## Phase I – Datenintegrität
| ID | Aufgabe | Status | Nachweis |
|---|---|---|---|
| I-F01 | Vertrauenswürdige Delegationsbaseline | ✔ | `17-review-findings.md` |
| I-F02 | Zentrale Validierungspipeline | ✔ | Eingabe, Rückimport, Master-Import (siehe Befunde) |
| I-F03 | Reservierungsprüfung | ✔ | |
| I-F04 | Nummernkreis-Roundtrip | ✔ | |
| I-F05 | Typisierte Excel-Zellen | ✔ (Mastervorlage; Excel-Praxistest offen) | |
| I-F06 | Exakte Feldzuordnung (Anzeigename, Layout, Hilfetexte, Tabellenansicht, Gates) im Master | ✔ | |
| I-F07 | Atomare Reservierung/Dateierstellung, Fehlerinjektionstests | ✔ | |

## Nachtrag: Einfache Ansicht
Siehe `31-einfache-ansicht.md` (✔ e2e-getestet).

## Nachtrag: Beispiele & Vorlagen, Import-Assistent
Siehe `30-beispiele-und-import-assistent.md` (✔ umgesetzt und getestet; mit einer realen Ausbauliste von Hand geprüft, die Datei selbst liegt nicht im Repository).

## Phasen J bis P (Auftrag Teil D bis Q)
| Phase | Inhalt | Status |
|---|---|---|
| J | Vollständiger Excel-Roundtrip, automatischer Master-Export, Merge, Full-Roundtrip-Test (Abschnitt 19) | ✔ (Excel-Praxistest offen) Full-Roundtrip-Test geschrieben und grün (`tests/unit/v2-roundtrip.test.mjs`): vollständiger Vergleich aller Projekteigenschaften, Regeln, Nummernkreis, offene Delegation, Planung, Board, Berichte, leere/inaktive Listen, mehrjährige Nummernkreise, führende Nullen, Sonderzeichen, von Excel veränderte Werte. **Automatischer Master-Export umgesetzt** (`src/service/master-export.ts`, `AppService.exportMaster`): Ordner in den Einstellungen, verzögert nach bestätigten Änderungen, Revision und Daten in einem Schritt gelesen, Vertragsprüfung vor dem Schreiben, temporäre Datei im Zielordner, Integritätsprüfung der geschriebenen Datei, Ersetzen mit Wiederholung bei Sperre (Excel), letzte gültige Datei bleibt bei jedem Fehler, Fehler und „Excel-Stand nicht aktuell“ sichtbar (Projektübersicht), Wiederholung bei `flush`, manuelle Sofortaktualisierung, stabiler Dateiname je Projekt, Datenverzeichnis als Ziel abgewiesen, lokal geschrieben wird nie als Cloud-Synchronisierung ausgegeben. Tests: `master-export.test.mjs` (6) und e2e. **Merge externer Excel-Änderungen umgesetzt** (`src/domain/v2/merge.ts`, `AppService.previewMasterMerge/applyMasterMerge`, Projektübersicht „Externe Änderungen aus Master-Excel prüfen …“): Dreiwege-Vergleich gegen den beim letzten Export gespeicherten Ausgangsstand (Meta `master_base:`), Vorschau ohne Schreiben, Konflikte nicht vorausgewählt, dieselben Prozess- und Typprüfungen wie bei der Delegationsrückgabe, neue Objekte nur mit gültiger ID außerhalb von Reservierungen (Hauptzähler wird nachgezogen), fehlende Zeilen nie gelöscht, Sicherung vor dem Übernehmen, Projektidentität, Spaltengleichheit und Vertrag werden geprüft. Nicht gemerged: Spalten-, Feld-, Regel- und Konfigurationsänderungen (nur gemeldet). Tests: `master-merge.test.mjs` (6). **Historie** (`src/domain/v2/history.ts`, Blatt `Historie`, Ansicht „Sicherungen“, `history.test.mjs`) und **Stammdaten** (Art je Liste, Blatt `Listen` Spalte `Art`) umgesetzt. **Offen:** Stammdaten über das Projekt hinaus (global, Portfolio, Programm), Merge von Konfigurationsänderungen, Roundtrip über eine von echtem Excel gespeicherte Datei. |
| K | Native Excel-Funktionen (Dropdowns, Regex-Formeln, Kompatibilitätsprofile) | ✔ Dateistruktur getestet (`excel-native.test.mjs`), **Excel-Praxistest offen**: fixierte Kopfzeile, Filter, Spaltenbreiten, farbige Köpfe (bearbeitbar/gesperrt), Pflichtfeld-Hervorhebung, statische/dynamische/abhängige Dropdowns über benannte Bereiche und Blatt `Auswahllisten`, Datenüberprüfung Zahl/Datum/Ja-Nein, Eingabehilfen, Profil „Alle Excel-Versionen“/„Microsoft 365“ (`REGEXTEST`). **Offen:** Excel-Tabellen, Excel-Zellformeln, Import fremder Dropdowns und Datenüberprüfungen. Siehe `16-excel-kompatibilitaet.md`. |
| L | Delegationsmanagement (Profile, Cockpit, Fristen, Widerruf) | ◐ Cockpit, Empfänger, Frist, Status, Auswahl, Widerruf, Teilrückgabe, Teams, Profile; **offen:** mehrere Empfänger je Objekt, Konfliktübersicht |
| M | PSP-Grafik, Netzplan, Gantt, Baseline, Ist-Termine, Neuplanung | ◐ Gantt, Netzplan (Tabelle), Baseline mit Vergleich; **offen:** PSP-Grafik, Netzplan-Grafik, Ist-Termine, Neuplanung |
| N | Scrum-Vollausbau (Story Points, Burndown), Kanban-Kennzahlen, mehrere Boards, Hybrid | ◐ Story Points, Burndown (aktueller Stand), Kapazität, Rollen; **offen:** Verlauf je Tag, mehrere Boards, Kanban-Kennzahlen, Hybrid-Logik |
| O | Ressourcen, Budget/Kosten, Risikomatrix, Programme, Vorlagenmanager | ◐ Ressourcen, Auslastung, Budget, Risikomatrix, Projektvorlage; **offen:** Programme, Vorlagenkatalog (`29-phasen-l-bis-o.md`) |
| P | UI-Konsolidierung (gruppierte Navigation), Performance, Plattform- und Excel-Praxistests, Demo-Katalog, Abnahmebericht | ◐ Umgesetzt: Navigation in fünf Gruppen (`views.ts`), Demo-Katalog mit zwölf Demos, Performancemessung und Behebung zweier quadratischer Engpässe (`26-performance.md`), Tooltip-Prüfung (`help.test.mjs`), Dokumente 14 bis 28. **Offen:** sichtbare Bereiche je Projekt/Profil konfigurierbar, Excel-Praxistest und macOS (extern), Screenreader/Zoom/Tastatur, Messung des Renderers bei sehr großen Tabellen. |

## Erweiterung D: Demo-Katalog (neu, nicht begonnen)
| ID | Aufgabe | Status |
|---|---|---|
| D-01 | Zentraler Katalog in der App (Filter nach Branche/Methode, Anleitung, Anlegen als Demo, Zurücksetzen, Beispieldateien, getrennt von Produktivdaten) | ✔ Ansicht „Projekte“ (`#catalog`), `demo-catalog.test.mjs`, e2e. Nicht umgesetzt: „Vorschau“ ohne Anlegen, „leere Vorlage“ als Projekt (nur als Datei) |
| D-02 | Zwölf Demos: Kundenportal (Scrum), SAP-Migration (Wasserfall), M365 (Hybrid), Cloud-Migration, ITSM/ITIL (Kanban), Cybersecurity (Stage-Gates), Rechenzentrum (kritischer Pfad), Release-Management (Scrumban), Digitalisierungsprogramm, IT-Portfolio, NE4-Glasfaser, Bauprojekt | ✔ zwölf Demos `it01` bis `it12` (`src/domain/v2/catalog.ts`); Methoden mit Fachfunktionen, die es noch nicht gibt (Story Points, Ressourcen, Budgetreporting), sind mit den vorhandenen Mitteln abgebildet |
| D-03 | Je Demo 30–150 synthetische Arbeitspakete, Felder, Listen, Regex, Nummernkreise, Formeln, Abhängigkeiten, Meilensteine, Risiken, Profile | ◐ 40 bis 150 erfundene Objekte je Demo (deterministisch erzeugt), Felder, drei Listen (eine abhängig), Regex, Nummernkreis, Formel, Themenblöcke, Abhängigkeiten, Meilensteine, Planungskalender, Risiken, zwei Profile, Sprints und Board bei agilen Methoden. Keine Ressourcen/Budgets (Phase O), keine Story Points (N) |
| D-04 | Je Demo Master-Excel, leere Vorlage, Delegations- und Rückläuferdateien, Konfliktbeispiele, Berichte | ◐ je Demo Master-Excel, leere Vorlage, Delegationsdatei, Bericht. Fehlen: Rückläuferdateien und Konfliktbeispiele |
| D-05 | Geführte Anleitung je Demo | ◐ kurze Anleitung je Demo im Katalog (ein bis drei Schritte), keine ausführliche geführte Tour |
| D-06 | Alle Demos als automatisierte Regression (Wiederherstellung aus Excel, Regeln, Delegation, Ansichten) | ◐ `demo-catalog.test.mjs`: Vertragsprüfung, Roundtrip aus Master, Planung, Berichte, Board, Anlegen, Delegationsdatei, Zurücksetzen, Beispieldateien für alle zwölf. Nicht je Demo: Merge und Delegationsrückgabe |

Der Demo-Katalog ist umgesetzt (siehe Zeilen oben). Einige Punkte setzen Funktionen voraus, die selbst noch offen sind (Baseline-/Ist-Termine, Ressourcen, Budget, Story Points, Delegationsprofile). Die Demos bilden diese Teile mit den heute vorhandenen Mitteln ab; mit den Phasen L bis O sind sie zu erweitern.

## Nächste Schritte (Reihenfolge)
1. Phase I ist abgeschlossen (F01–F07).
2. Phase J (Full-Roundtrip-Test zuerst schreiben, Lücken daraus schließen).
3. K, L, M, N, O in dieser Reihenfolge.
4. D-Punkte, dann P.

## Aktualisierung 07.12.2026 (zweiter Review)
Maßgeblich, wo ältere Abschnitte abweichen: `33-code-review-2.md` und `14-soll-ist-matrix.md` (Kennzahl dort: 21 von 48, mit externer Prüfung offen 25).
