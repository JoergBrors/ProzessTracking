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

## Phasen J bis P (Auftrag Teil D bis Q)
| Phase | Inhalt | Status |
|---|---|---|
| J | Vollständiger Excel-Roundtrip, automatischer Master-Export, Merge, Full-Roundtrip-Test (Abschnitt 19) | ◐ Full-Roundtrip-Test geschrieben und grün (`tests/unit/v2-roundtrip.test.mjs`): vollständiger Vergleich aller Projekteigenschaften, Regeln, Nummernkreis, offene Delegation, Planung, Board, Berichte, leere/inaktive Listen, mehrjährige Nummernkreise, führende Nullen, Sonderzeichen, von Excel veränderte Werte. **Automatischer Master-Export umgesetzt** (`src/service/master-export.ts`, `AppService.exportMaster`): Ordner in den Einstellungen, verzögert nach bestätigten Änderungen, Revision und Daten in einem Schritt gelesen, Vertragsprüfung vor dem Schreiben, temporäre Datei im Zielordner, Integritätsprüfung der geschriebenen Datei, Ersetzen mit Wiederholung bei Sperre (Excel), letzte gültige Datei bleibt bei jedem Fehler, Fehler und „Excel-Stand nicht aktuell“ sichtbar (Projektübersicht), Wiederholung bei `flush`, manuelle Sofortaktualisierung, stabiler Dateiname je Projekt, Datenverzeichnis als Ziel abgewiesen, lokal geschrieben wird nie als Cloud-Synchronisierung ausgegeben. Tests: `master-export.test.mjs` (6) und e2e. **Merge externer Excel-Änderungen umgesetzt** (`src/domain/v2/merge.ts`, `AppService.previewMasterMerge/applyMasterMerge`, Projektübersicht „Externe Änderungen aus Master-Excel prüfen …“): Dreiwege-Vergleich gegen den beim letzten Export gespeicherten Ausgangsstand (Meta `master_base:`), Vorschau ohne Schreiben, Konflikte nicht vorausgewählt, dieselben Prozess- und Typprüfungen wie bei der Delegationsrückgabe, neue Objekte nur mit gültiger ID außerhalb von Reservierungen (Hauptzähler wird nachgezogen), fehlende Zeilen nie gelöscht, Sicherung vor dem Übernehmen, Projektidentität, Spaltengleichheit und Vertrag werden geprüft. Nicht gemerged: Spalten-, Feld-, Regel- und Konfigurationsänderungen (nur gemeldet). Tests: `master-merge.test.mjs` (6). **Offen:** Änderungshistorie (gibt es als Daten noch nicht), Stammdaten als eigene Entität, e2e-Test der Merge-Oberfläche, echtes Excel, Roundtrip über eine echte XLSX-Datei im Test (der Leser läuft nur im Renderer; abgedeckt nur durch den e2e-Test der Mastervorlage). |
| K | Native Excel-Funktionen (Dropdowns, Regex-Formeln, Kompatibilitätsprofile) | ○ |
| L | Delegationsmanagement (Profile, Cockpit, Fristen, Widerruf) | ○ |
| M | PSP-Grafik, Netzplan, Gantt, Baseline, Ist-Termine, Neuplanung | ○ |
| N | Scrum-Vollausbau (Story Points, Burndown), Kanban-Kennzahlen, mehrere Boards, Hybrid | ○ |
| O | Ressourcen, Budget/Kosten, Risikomatrix, Programme, Vorlagenmanager | ○ |
| P | UI-Konsolidierung (gruppierte Navigation), Performance, Plattform- und Excel-Praxistests, Abnahmebericht | ◐ (View-IDs zentral, axe für V2-Ansichten) |

## Erweiterung D: Demo-Katalog (neu, nicht begonnen)
| ID | Aufgabe | Status |
|---|---|---|
| D-01 | Zentraler Katalog in der App (Filter nach Branche/Methode, Vorschau, Kopie, leere Vorlage, Master-Export, Zurücksetzen, getrennt von Produktivdaten) | ○ |
| D-02 | Zwölf Demos: Kundenportal (Scrum), SAP-Migration (Wasserfall), M365 (Hybrid), Cloud-Migration, ITSM/ITIL (Kanban), Cybersecurity (Stage-Gates), Rechenzentrum (kritischer Pfad), Release-Management (Scrumban), Digitalisierungsprogramm, IT-Portfolio, NE4-Glasfaser, Bauprojekt | ○ |
| D-03 | Je Demo 30–150 synthetische Arbeitspakete, Felder, Listen, Regex, Nummernkreise, Formeln, Abhängigkeiten, Meilensteine, Risiken, Profile | ○ |
| D-04 | Je Demo Master-Excel, leere Vorlage, Delegations- und Rückläuferdateien, Konfliktbeispiele, Berichte | ○ |
| D-05 | Geführte Anleitung je Demo | ○ |
| D-06 | Alle Demos als automatisierte Regression (Wiederherstellung aus Excel, Regeln, Delegation, Ansichten) | ○ |

Viele dieser Punkte setzen Funktionen voraus, die selbst noch offen sind (Baseline-/Ist-Termine, Ressourcen, Budget, Story Points, Delegationsprofile). Die Demos sollten deshalb **nach** den jeweiligen Fachfunktionen entstehen; vorher wären sie Datenhüllen ohne die geforderten Inhalte.

## Nächste Schritte (Reihenfolge)
1. Phase I ist abgeschlossen (F01–F07).
2. Phase J (Full-Roundtrip-Test zuerst schreiben, Lücken daraus schließen).
3. K, L, M, N, O in dieser Reihenfolge.
4. D-Punkte, dann P.
