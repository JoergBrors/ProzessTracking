# V2: Datenmodell und Migration (Entwurf, Phase A)

> **Teilweise ersetzt** durch `21-datenmodell.md und 27-migration-und-recovery.md` (Stand nach Phasen I, J, K, P). Dieses Dokument bleibt als Entwurfsstand der Phase A erhalten; bei Widerspruch gilt das neuere.

> **Überholt für die Definitionen:** [ADR 0021](../adr/0021-v2-definitions-storage.md) speichert sie ohne Schema 2 im `meta`-JSON. Der Tabellenvorschlag unten gilt erst wieder, wenn relationale Abfragen nötig werden (Phase E/F).

Nichts davon ist in der App umgesetzt. Umsetzung ab Phase B in kleinen PRs; jede Tabelle hier ist ein Vorschlag, den die ADRs 0018 und 0020 begründen.

## Entitäten und stabile IDs
Jede Entität hat eine **technische ID** (UUID, unveränderlich, nie wiederverwendet), getrennt von der **fachlichen Nummer** (Nummernkreis) und vom **Anzeigenamen** (frei änderbar).

| Entität | Bezug | Neu gegenüber v1 |
|---|---|---|
| Projekt | enthält Themenblöcke, Objekte, Felder | Methode, Formatversion |
| Themenblock (PSP) | verschachtelbar (`parent`) | ja |
| Objekt / Arbeitspaket | gehört zu Projekt und Block | Typ (Aufgabe, Meilenstein, Story …) |
| Feld | Typ, Pflicht, Standardwert, Liste, Regex, Nummernkreis | Typ und Regeln (v1: nur Name, Position, Layout) |
| Feldwert | Objekt × Feld, **typisiert gespeichert** (Text, Zahl, Datum) plus Textform | v1: nur Text |
| Liste, Listeneintrag | Eintrags-ID stabil, Anzeigewert änderbar, `parent`, aktiv | ja |
| Regex, Formel, Regel | Definitionen mit ID | ja |
| Nummernkreis, Reservierung | Zähler, Bereich je Delegation | ja |
| Beziehung | Vorgänger, Nachfolger, Typ (EA/AA/EE/AE), Versatz | v1: nur Schritt-Abhängigkeiten |
| Meilenstein, Sprint, Kanban-Spalte, Risiko, Adressat | Fachobjekte | ja |
| Delegation | Empfänger, Block, Ausgangsrevision, Feldgruppen, Reservierung | v1: Marker im Arbeitsblatt |
| Revision, Historie | je bestätigter Änderung | v1: eine Zahl `revision` |

## Schema 2 (Vorschlag)
`PRAGMA user_version = 2`. Neue Tabellen, bestehende bleiben und erhalten Spalten (`ALTER TABLE ADD COLUMN` mit Standardwerten). `cell.value` bleibt Text (Kompatibilität mit v1 und NE4); typisierte Auswertung geschieht in der Domäne, nicht in der Datenbank.

Neu: `list`, `list_entry(uuid, list_uuid, display, parent_uuid, active)`, `regex`, `formula`, `rule`, `counter`, `reservation`, `link`, `block`, `milestone`, `delegation`, `delegation_baseline`, `revision`, `event`. `field` erhält `type`, `required`, `default_value`, `list_uuid`, `regex_uuid`, `counter_uuid`.

## Migration v1 → v2
1. Sicherungskopie vor dem ersten Schritt (vorhandener Mechanismus `migrate(…, beforeFirst)`), je Schritt eine Transaktion, Abbruch rollt zurück.
2. Feldtyp aus der Schrittart ableiten (`status`, `number`, `date`, `yesno`, `approval`, sonst `text`); Felder ohne Schritt werden `text`.
3. Kein Wert wird verändert. Nichts wird gelöscht. Neue Spalten haben Standardwerte, die v1-Verhalten ergeben.
4. `checkDatabase` prüft danach das **exakte** Schema 2 (wie heute für 1).
5. Rückweg: nur über die Sicherungskopie. Eine neuere Datenbank wird von älteren Versionen abgelehnt (vorhandene Prüfung).
6. `.ptdb` trägt weiter Schema- und App-Version. Dateien mit Schema 1 bleiben lesbar und werden beim Öffnen migriert.

**Pflichttests der Umsetzung:** Migration aller v1-Demos und der Fixtures; `recovery.test.mjs`, `retention.test.mjs` und NE4-Regression bleiben grün; v1-JSON-Backup lässt sich weiter importieren.

## Kompatibilität
- Der Browser-PoC `index.html` bleibt unverändert (Regressionsreferenz).
- v1-Projekte laufen ohne Änderung weiter; V2-Funktionen sind Zusätze, die ein Projekt ausdrücklich einschaltet.
