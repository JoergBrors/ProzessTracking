# ADR 0012 – Datenhaltung in SQLite mit `node:sqlite`
Status: angenommen · 05.12.2026

## Treiber
Geprüft am 05.12.2026 auf macOS arm64 in Electron 45.6.1 (Node 24.23.0, mit `ELECTRON_RUN_AS_NODE`):

| | `node:sqlite` | `better-sqlite3` 13.2.0 |
|---|---|---|
| Geladen, SQLite | ja, 3.54.1 | ja, 3.54.1 |
| Natives Zusatzmodul | nein | ja (Node-API, Prebuilds für macOS/Windows x64 und arm64) |
| Online-Backup | `backup()` ausgeführt | vorhanden, hier nicht ausgeführt |
| Härtung | `enableDefensive`, `setAuthorizer` vorhanden | nicht geprüft |
| Reife | Node-Doku: „1.2 Release candidate“ | etabliert |

## Entscheidung
`node:sqlite`, gekapselt hinter der Repository-Schnittstelle. Keine native Abhängigkeit in Build, Signierung und ARM64.
Rückfall auf `better-sqlite3`, falls die API sich ändert oder auf Windows Probleme zeigt.
Die API ist synchron: Datenbankarbeit läuft in einem Utility-Prozess, nicht im UI-nahen Main-Thread.

## Speicherort und Betrieb
Eine Datenbank `prozesstracking.db` im lokalen App-Datenverzeichnis: Windows `%LOCALAPPDATA%ProzessTracking`
(nie im servergespeicherten Roaming-Profil), macOS `~/Library/Application Support/ProzessTracking`.
Daten aus dem früheren Verzeichnis `%APPDATA%prozesstracking` werden beim ersten Start einmalig **kopiert**
(Datenbank per `VACUUM INTO`, Standard-Sicherungen als Dateien); die Quelle bleibt unverändert. Eine ältere
Programmversion arbeitet danach weiter auf der alten Kopie, beide Stände werden nicht zusammengeführt. WAL, `foreign_keys=ON`, `synchronous=FULL`,
jede bestätigte Änderung eine Transaktion, `quick_check` beim Start, Single-Instance-Lock.
Migrationen vorwärts über `user_version`, davor eine Sicherung; neuere Schemaversionen werden abgelehnt.
Bei Fehlern nie neu anlegen oder überschreiben (Befund B3).

## Datenmodell (Entwurf)
```mermaid
erDiagram
  project ||--o{ column : hat
  project ||--o{ object : hat
  column ||--o| step : ist
  step ||--o{ dependency : braucht
  step ||--o{ gate : prueft
  object ||--o{ cell : hat
  column ||--o{ cell : hat
```
`project(uuid, name, archived_at, revision, created_at, updated_at, origin_uuid)`;
`column(uuid, project_uuid, position, name, role, excel_index, excel_header, layout_position, layout_group, layout_width)`;
`object(uuid, project_uuid, position, external_id)` mit eindeutigem `(project_uuid, external_id)`;
`cell(object_uuid, column_uuid, value TEXT)`.
Jede schreibende Transaktion erhöht `project.revision`. Zusammengesetzte Fremdschlüssel mit `project_uuid`
verhindern Bezüge zwischen Projekten. Werte bleiben Text wie in der PoC.

## Alternativen
JSON-Blob je Projekt (einfach, aber keine referenzielle Prüfung); eine Datei je Projekt (leichter teilbar, aber
Übersicht und Migration über viele Dateien). Geteilt wird stattdessen per `.ptdb`-Export (ADR 0013).
