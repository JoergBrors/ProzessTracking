# V2 Phase A: Ist-Analyse und Review des Konzeptbranches

Epic [#5](https://github.com/JoergBrors/ProzessTracking/issues/5). Stand: Beginn von Phase A (06.12.2026), Basis `main` mit Version 0.9.2. Phase A liefert **keine neue Funktion in der App**: nur Analyse, ADRs, Datenmodell, Excel-Vertrag und dessen ausführbare Prüfung (`src/domain/v2/contract.ts`).

## Startbedingungen des Epics
| Bedingung | Stand |
|---|---|
| #1 gemergt | ja |
| #4 gemergt | ja (Merge-Commit `6296963`) |
| #3 fachlich abgenommen | von Ihnen geschlossen; die offenen Punkte (Apple-Signierung, Store-Veröffentlichung) bleiben bei #3 genannt |
| Ausdrückliche V2-Freigabe | Ihre Anweisung vom 06.12.2026, „mit der Entwicklung V2 anzufangen“ |
| Neuer Branch von aktuellem `main` | `feature/v2-phase-a` |

## Ist-Stand der Desktop-Basis (v1)
| Bereich | Ist |
|---|---|
| Datenmodell | `ProjectData` v1: Spalten (`headers`), Zeilen als `string[][]`, Prozessschritte `Step` mit Abhängigkeiten und Bedingungen (`Gate`), Eingabelayout, Hilfe. **Ein Projekt = eine Tabelle.** Alle Zellwerte sind Text. |
| SQLite (Schema 1) | `project`, `field`, `step`, `dependency`, `gate`, `object`, `cell`, `meta`. Stabile UUIDs für Projekt, Feld und Objekt; fachliche ID (`external_id`) getrennt. Migrationsgerüst vorhanden (`MIGRATIONS` leer, Sicherungskopie vor dem ersten Schritt, je Schritt eine Transaktion). |
| Excel | Export: ein Blatt, gespeicherte ZIP-Datei, Textzellen. Import: Blatt, Kopfzeile und Spaltenzuordnung frei. Delegation: Deckblatt und Eingabeblatt, Blattschutz ohne Passwort, Marker-Blatt für den Rückimport. |
| Regeln | Fünf Operatoren (`filled`, `equals`, `done`, `positive`, `dateOrder`) als Bedingungen für Schritte. Keine Formeln, keine Regex, keine Nummernkreise, keine Wertelisten. |
| Planung | Abhängigkeitsgraph über Schritte **innerhalb** eines Objekts (Zeile). Keine Termine, keine Beziehungen zwischen Objekten. |
| Sicherung | `.ptdb` mit Prüfsumme, Sicherungsordner, Wiederherstellung. Darf nicht geschwächt werden (`recovery`/`retention`-Tests). |

## Lücke zum Epic
| Anforderung (Epic) | Ist | Phase |
|---|---|---|
| Typisierte Felder, Wertelisten, abhängige Auswahl | nur Text; Schrittarten `status/text/number/date/yesno/approval` | B |
| Regex, Formeln, Nummernkreise | fehlen | B |
| Vollständiger Master-Excel-Roundtrip (Metadaten) | Export nur Daten | C |
| Delegation mit Feldscope, Dreiwege-Merge, reservierte IDs | Vorstufe (Zeilen/Spalten, Marker) | D |
| Hierarchien (PSP), Beziehungen zwischen Objekten | fehlen | E |
| Terminplanung, kritischer Pfad, Kalender | fehlen | F |
| Scrum/Kanban/Hybrid | fehlen | G |
| Adressaten, Reporting, Portfolio | fehlen | H |

## Review des Konzeptbranches `concept/architecture-v2`
Gelesen: `architecture.md`, `README.md`, Fixture `demo-data.json` (= Blätter von `demo-master.xlsx`). Die UI-Skizze (`ui-concept.html`) habe ich nicht geöffnet; sie ist nicht Teil von Phase A.

**Architektur (`architecture.md`)** ist stimmig mit dem Epic und mit v1: SQLite autoritativ, XLSX als vollständiges Abbild einer Revision, Delegationsmanifest lokal vertrauenswürdig. Zwei Punkte fehlen dort und werden hier entschieden: (1) die Form der Zellwerte bei Listen (Anzeigewert oder ID), (2) die Migration von v1.

**Fixture: Widersprüche.** Ich habe einen ausführbaren Vertrag geschrieben (`checkMaster`) und die Konzeptdaten dagegen geprüft (`tests/unit/v2-contract.test.mjs`, Fixture unverändert in `tests/fixtures/v2/concept-demo-data.json`). Gefunden, nach Ersetzen der Kopfzeilen `Formatstatus` und der fehlenden Spalte `Zielart`:

| Befund | Folge |
|---|---|
| Nur 7 Felddefinitionen für 15 Spalten; Feld „Restbudget“ und „Fortschritt“ gibt es als Spalte nicht | Entscheidung: **jede Spalte hat genau eine Felddefinition und umgekehrt**; Projektaggregationen sind eine eigene Zielart |
| Zellen nennen bei Team und Person die **ID** (`PMO`, `P01`), beim Status den **Anzeigewert** | Entscheidung: Zellen enthalten **Anzeigewerte**, die IDs stehen in `Wertelisten` (siehe ADR 0019) |
| Spalte „Vorgänger“ und Blatt „Abhängigkeiten“ sagen dasselbe, aber das Blatt nennt nur 4 von 11 Beziehungen | **Eine Quelle:** das Blatt `Abhängigkeiten`; die Spalte ist abgeleitet und wird beim Import abgeglichen |
| Regeln: Typ „Freigabe“ nennt konkrete Objekte (`AP-2027-0008 → AP-2027-0009`); Quellen/Ziele wie „Team“ statt Feld-ID | Regeln beziehen sich auf Felder, nicht auf Zeilen; feste Typenliste |
| Eingabelayout: Breite `halb`/`breit`, nur 4 von 7 Feldern | Werte `half`/`wide` wie in v1, alle Felder |
| Delegation nennt Felder, die es nicht gibt (`Ist-Ende`, `Budget EUR`) und lässt Felder unbenannt | Jedes Feld steht in genau einer Gruppe (bearbeiten, lesen, weglassen); sonst Warnung |
| Datumsangaben als Text (`2027-01-12`) | bleibt im Vertrag so (ISO 8601 als Text), bis Phase C native Excel-Daten prüft; keine Zusage |

Die korrigierte Fassung (`tests/fixtures/v2/demo-master.json`) besteht die Prüfung ohne Fehler und ohne Warnungen. Sie ist eine Strukturfixture, **keine** XLSX-Datei und nicht in Excel geöffnet.

## Nicht geprüft / offen
- Das `demo-master.xlsx` des Konzeptbranches habe ich nicht geöffnet; geprüft sind die Blätter aus der JSON-Fixture. Native Excel-Prüfung (REGEXTEST, Datenvalidierung) steht aus (Phase B/C).
- Die Regex-Prüfung (`regexProblem`) ist eine Heuristik gegen ReDoS, kein Beweis. Die „gemeinsame PCRE2-kompatible Teilmenge“ des Epics ist hier nur grob als „JavaScript-RegExp ohne Rückverweise und Lookaround“ umgesetzt.
- Leistung bei großen Projekten (Demo D hat rund 300 Objekte) ist für V2 noch nicht gemessen.

## Folgeschritte
Phase B beginnt nach Ihrer Abnahme von Phase A (ADRs 0018–0020, Datenmodell, Excel-Vertrag). Versionsnummern legen wir erst nach der Basisabnahme fest; diese Arbeit ändert die App-Version nicht.
