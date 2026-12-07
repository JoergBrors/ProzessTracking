# Code-Review der Commits af64e34 bis d3ab9f8

Geprüfter Stand: `d3ab9f8`. Zeilenangaben beziehen sich auf diesen Stand. Review durch denselben Assistenten, der die Commits geschrieben hat; eine Prüfung durch eine zweite Person fehlt.

Korrekturcommits: [8d9cbbf](https://github.com/JoergBrors/ProzessTracking/commit/8d9cbbf) (P0), [5d8911a](https://github.com/JoergBrors/ProzessTracking/commit/5d8911a) (P1).
Jeder bestätigte Fehler wurde vor der Korrektur mit einem fehlschlagenden Test nachgestellt (`review-p0.test.mjs`, `review-p1.test.mjs`).

| Nr. | Ergebnis | Quelle | Nachstellung | Korrektur und Testnachweis |
|---|---|---|---|---|
| CR-01 Excel-Tabellen | **widerlegt** | `src/service/xlsx.ts` | Master mit allen Modulen in Microsoft Excel geöffnet, gespeichert, über die Oberfläche importiert: ohne Fehler, Daten gleich | keine; kein unabhängiger OOXML-Validator eingesetzt |
| CR-02 Importgrenzen | bestätigt | `app-service.ts:644`, `xlsx-read.ts:134` | Vertrag mit mehr als 40 Blättern; Leser bricht über 10 050 Zeilen ab; Themenblock mit 4 000 Objekten überschreitet eine Zelle | 8d9cbbf, `limits.ts`, Blatt `Zelltext`; `review-p0` |
| CR-03 externe Änderungen | bestätigt | `master-export.ts:38`, `app-service.ts:708` | Fremder Inhalt wurde überschrieben, beim Umbenennen die alte Datei gelöscht | 8d9cbbf, Prüfsumme, `resolveMaster`, fester Name; `review-p0`, `master-export` |
| CR-04 Rundung | bestätigt | `excelview.ts:41`, `definitions.ts:133` | 1/3×3: App 1, Excel 0,99 | 8d9cbbf: Formelbezüge werden eingesetzt, kaufmännische Rundung; `review-p0` |
| CR-05 Zahlenimport | bestätigt | `management.ts:64, 215` | „12 EUR“ wurde 0 | 8d9cbbf; `review-p0` |
| CR-06 früheste Termine | bestätigt | `tracking.ts:124` | Termin eines Objekts mit Vorgänger ging verloren | 5d8911a; `review-p1` |
| CR-07 Abhängigkeiten bei Ist | teilweise bestätigt: EA und AA wurden gemeldet, EE und AE nicht | `tracking.ts:119` | je Typ ein Test | 5d8911a; `review-p1` |
| CR-08 Meilensteine | bestätigt | `tracking.ts:32` | Datenfeld als „Prozessschritt“, Text als Bestätigung, Ist nach Stichtag, Baseline überschreibbar | 5d8911a, Baseline-Verlauf; `review-p1` |
| CR-09 zwei Kostenrechnungen | bestätigt | `management.ts:92, 119` | Übersicht und Ebenen lieferten verschiedene Summen | 5d8911a; `review-p1`, E2E |
| CR-10 Tagesüberlast | bestätigt | `capacity.ts:57` | Überlast eines Tages verschwand in der Woche; Restaufwand abgeschlossener Objekte unerwähnt | 5d8911a; `review-p1`, `review.spec` |
| CR-11 Kanban-Historie | bestätigt | `flow.ts:23` | Bedeutung aus Spaltennamen geraten; Stapelbearbeitung und Excel-Aktualisierung ohne Protokoll; Historie auf 2 000 begrenzt | 5d8911a, `statusLog` im Repository; `review-p1`, `review-service` |
| CR-12 Excel-Datumsregeln | bestätigt | `delegate.ts:59` | 31.02. wurde zu März | 5d8911a; in Excel geprüft (31.02., 29.02., 31.04., Leerzeichen) |
| CR-13 Delegation | bestätigt (Überfälligkeit); Erweiterung (Konflikt, Reservierungen) | `delegations.ts:56` | Teilbearbeitete Rückgabe beendete die Frist | 5d8911a; `review-p1`, `review-service` |

## Gewollte Verhaltensänderungen
- Der Master-Dateiname bleibt beim Umbenennen gleich.
- Budgetübersicht: erwartete Kosten enthalten jetzt den Rest der Budgetpositionen.
- Ein auf einen früher ersetzten Wert zurückgesetzter Rückläufer ist ein Konflikt (vorher vorausgewählt).
- Eine Delegation bleibt überfällig, bis sie geschlossen ist oder alles zurück und fertig ist.

## Verbleibende Grenzen
- Eine nie eingelesene alte Kopie, die nur neue Werte enthält, ist nicht erkennbar.
- Kanban-Spalten haben keine eigene Kennung: Wird eine Spalte umbenannt, passen frühere Ereignisse nicht mehr zu ihr.
- Vor `statusLog` gespeicherte Wechsel stammen aus der begrenzten Änderungshistorie; nicht Aufgezeichnetes wird nicht ergänzt.
- `statusLog` wächst unbegrenzt und wird bei jeder Änderung des Statusfelds neu geschrieben.
- Nicht gesondert geprüft (Abschnitt 6 des Auftrags): gemeinsame Validierungspipeline, vollständige Projektrewrites, Performance großer Projekte mit den neuen Berechnungen, Sicherheit fremder Excel-Dateien bei der auf 100 MB angehobenen Grenze für Master-Dateien.
