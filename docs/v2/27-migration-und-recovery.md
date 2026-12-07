# V2: Migration und Wiederherstellung

## Migration
- **Datenbank:** `SCHEMA_VERSION` 1 unverändert. V2 verwendet ausschließlich zusätzliche `meta`-Schlüssel (`21-datenmodell.md`); Projekte aus V1/NE4 öffnen unverändert, ohne Umbau und ohne Migrationslauf. Migrationsschritte laufen weiter über `migrate()` mit Sicherung vor dem ersten Schritt (`schema.ts`).
- **Master-Excel:** Formatversion 2. Neue Spalten sind optionale Endspalten (`TAIL`), neue Blätter optional; ältere Master-Dateien (ohne `Historie`-Spalten, `Listen`-Art, `Delegation-Baseline`, …) bleiben importierbar (Tests: `history.test.mjs`, `v2-master.test.mjs`). Eine Datei mit neuerer Formatversion wird beim Merge abgewiesen.
- **`.ptdb` und JSON:** tragen `defs`, `rel`, `issued`; die App-Version steht in `package.json` und in jeder `.ptdb` (`app_version`).
- **Browser-PoC** (`index.html`): unverändert; JSON-Backups aus dem PoC werden weiter übernommen.

## Wiederherstellung
| Quelle | Weg | Prüfung |
|---|---|---|
| Vollbackup / Tagesstand | „Sicherungen“ → Vorschau → als Kopie importieren oder Projekt ersetzen | Integrität und Schema vor dem Import; `recovery.test.mjs`, `retention.test.mjs` |
| `.ptdb` | „Sicherungen“ → importieren | `ptdb.ts` prüft Datei und Schema |
| Master-Excel allein | „Projekte“ → „Mastervorlage importieren …“ | Vertragsprüfung; `v2-roundtrip.test.mjs` vergleicht Projekt A mit dem aus Excel wiederhergestellten Projekt B vollständig |
| Beschädigte Master-Datei | wird nie veröffentlicht; die letzte gültige bleibt (`publishMaster`) | `master-export.test.mjs` |
| Unterbrochene Delegationsausgabe | Zustand `prepared` wird beim Start bereinigt | `delegation.test.mjs` (Fehlerinjektion) |

Sicherung wird nie geschwächt: `recovery.test.mjs` und `retention.test.mjs` müssen grün bleiben. Vor Delegationsübernahme, Merge, Löschen und Zurücksetzen entsteht eine Sicherung.

## Nicht wiederherstellbar aus Excel allein
Delegationshistorie (Blatt `Delegationen` ist ein Gerüst), Kennungen von Listen ohne Blatt `Listen` (ältere Dateien), Profile mit unbekanntem Scope (werden benannt und übersprungen). Alle Werte, Regeln, Gates, Nummernkreise samt Reservierungen, Planung, Board, Berichtsprofile, Risiken, Hilfetexte, Layout und Historie sind im Roundtrip-Test abgedeckt, **nicht** durch eine von echtem Excel gespeicherte Datei.
