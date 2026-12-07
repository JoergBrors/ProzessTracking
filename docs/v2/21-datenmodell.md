# V2: Datenmodell

Ersetzt `01-datenmodell-und-migration.md` für die Speicherung der Definitionen (ADR 0021). Quelle der Wahrheit: `src/domain/model.ts`, `src/service/repository.ts`, `src/service/schema.ts`.

## Grundsatz
Das Schema (SQLite, `SCHEMA_VERSION` 1) bleibt unverändert; V2-Daten liegen als JSON in der Tabelle `meta`, je Projekt unter einem Schlüssel mit Projekt-UUID. Ältere Projekte ohne diese Schlüssel verhalten sich wie vorher. `ProjectData` (Version 1) trägt die Teile als optionale Felder; sie gehen mit Sicherung, `.ptdb`, JSON-Export, Duplizieren und Master-Excel mit.

| Meta-Schlüssel | Feld in `ProjectData` | Inhalt |
|---|---|---|
| `defs:<uuid>` | `defs` | Felder (Typ, Pflicht, Standard, Liste, Obergruppe, Regex, Nummernkreis), Listen (mit `kind` = Stammdatenart), Einträge (stabile ID, Anzeigewert, Obergruppe, aktiv), Regex, Formeln, Nummernkreise (mit Reservierungen) |
| `rel:<uuid>` | `rel` | Themenblöcke, Zuordnung, Abhängigkeiten, Planung (Kalender), Agil (Sprints, Board), Berichtsprofile, Risiken |
| `iss:<uuid>` | `issued` | vertrauenswürdige Ausgangsstände ausgegebener Delegationen; `replace` löscht sie nie, wenn die Liste fehlt |
| `help:`, `entry:` | `help`, `entry` | Hilfetexte, Tabellen-/Eingabelayout |
| `hist:<uuid>` | – (Dienst) | Änderungshistorie, höchstens 2000 Einträge, neueste zuletzt |
| `master_base:<uuid>` | – (Dienst) | Werte beim letzten Master-Export (Vorfahr für den Merge) |
| `master_origin:<uuid>` | – (Dienst) | Projekt-ID der Master-Datei, aus der das Projekt importiert wurde |
| `master_file:`, `master_rev:` | – (Dienst) | Dateiname und Revision des automatischen Exports |
| `demo:<uuid>` | – (Dienst) | Schlüssel des Demos (Zurücksetzen) |
| globale `excel_profile`, `master_root`, … | – | Einstellungen |

`Repository.replace` erhält die Objekt-UUIDs bei eindeutiger Zuordnung; `remove` räumt die projektbezogenen Schlüssel ab (`defs`, `rel`, `iss`, `help`, `entry`, `hist`, `master_base`, `master_origin`).

## Stabile IDs
Objekte: UUID plus fachliche Objekt-ID. Felder: Spaltenindex (Spalten werden nur angehängt) und im Master die Feld-ID (`F1`, …). Listeneinträge: stabile ID, Umbenennen ändert den Anzeigewert, nie die ID. Nummernkreise, Regex, Formeln, Themenblöcke, Sprints, Profile, Risiken: eigene IDs.

## Historie
`HistoryEntry { revision, at, event, object, field, before, after }` (`src/domain/v2/history.ts`). Aufgezeichnet bei Einzelwertänderung, neuem Objekt, Delegationsübernahme und Master-Merge. Es gibt keine Benutzer (Einzelplatz). Werte sind auf 500 Zeichen gekürzt.

## Stammdaten
Eine Liste mit `kind` (Team, Mitarbeiter, Verantwortlicher, Standort, Abteilung, Dienstleister, Lieferant, Gewerk, Priorität, Statuswert, Ressource, Kostenstelle, Risikokategorie) ist ein Stammdatenbestand: stabile Eintrags-IDs, Deaktivieren statt Löschen, Obergruppe für abhängige Auswahl. **Offen:** Geltungsbereiche über das Projekt hinaus (global, Portfolio, Programm).
