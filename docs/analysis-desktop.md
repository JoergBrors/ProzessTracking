# Bestandsanalyse für die Desktop-App (Issue #3)
Stand 05.12.2026 · Grundlage: `index.html` v0.8, ADR 0001–0010, `main` (41130fc)

## Aufbau der PoC
Eine Datei mit CSS, Markup und einem Skriptblock ohne Module. Ein globaler Zustand `state`, gespeichert in `localStorage`.

| Zielmodul | Funktionen in `index.html` |
|---|---|
| Domäne (rein) | `dateKey`, `numberValue`, `canonical`, `validValue`, `stepStatus`, `norm`, `validate`, `gateActive`, `gatePass`, `violations`, `canChange`, `metrics`, `addTemplateColumn`, `renameProject`, `layoutFields`, `defaultGroup` |
| Import (rein) | `uniqueHeaders`, `prepareSheet`, `suggestRoles`, `initialRoles`, `roleFromSelection`, `projectFromMapping` |
| XLSX-Codec | `unzip`, `openWorkbook`, `readSheet`, `zip`, `xlsx`, `excelRows` (benötigt `DOMParser`, `DecompressionStream`) |
| UI | `render*`, Dialoge, Ereignisbehandlung |
| Repository / Backup | `save`, `localStorage`, JSON-Download und -Restore |

Domäne und Import lassen sich nach TypeScript übertragen. UI und Speicherung werden neu gebaut.

## Datenmodell v1 (Migrationsquelle)
```
{ version: 1,
  headers: string[],            // eindeutig; Spaltenindex ist die Identität
  id: number, label: number,    // Spaltenindizes
  steps: [{ col, required, deps: col[], kind?, gates?: [{ source, op, expected?, compare?, whenDate, days }] }],
  rows: string[][],
  excelColumns?: [{ index, header }],
  layout?: [{ col, group, width: "half"|"wide" }] }
```
Das Backup enthält keinen Projektnamen, keine IDs, keine Zeitstempel. Diese vergibt die Migration neu.
`gates` ohne `whenDate` kommt vor (ältere Stände) und bedeutet „immer“.

## Regelsemantik, die erhalten bleibt
- `deps` und Gates wirken als UND. Geprüft wird beim Beginnen oder Eintragen eines Werts.
- Eine Änderung wird nur abgewiesen, wenn sie **neue** Verletzungen erzeugt.
- Fristen: lokale Kalendertage; überfällig zählt; ohne Bedingungsdatum inaktiv.
- **Blockiert** laut Code: eine Regelverletzung liegt vor, oder **alle** offenen Pflichtschritte sind gesperrt.
  `docs/architecture.md` beschreibt „mindestens ein offenes Gate“. Die Tests halten das Verhalten des Codes fest.

## Befunde
Durch Tests in `tests/regression/known-limits.spec.js` belegt:

| Nr. | Befund | Vorschlag für Desktop |
|---|---|---|
| B1 | Zellen ohne Attribut `r` werden beim Import still verworfen (in OOXML ist es optional). | Position fortzählen. |
| B2 | Bedingte `done`-Gates werden nicht auf Zyklen geprüft; gegenseitige Sperren sind speicherbar. | Parität beim Laden, Warnung beim Speichern der Regeln. |
| B3 | Ein unlesbarer Speicherstand wird durch die Demo ersetzt; die nächste Eingabe überschreibt ihn. | Nie überschreiben; Quarantäne und Wiederherstellungsdialog. |
| B4 | JSON-Restore endet bei 10 MB, XLSX-Import erlaubt 20 MB. Große Projekte können ein nicht mehr ladbares Backup erzeugen. | Migration mit höherem, begründetem Limit. |

Aus dem Code gelesen, noch ohne Test:
- „Überfällige Schritte“ (verlangt für die Projektübersicht) gibt es in der PoC nicht. Definition nötig.
- Objekte und Spalten lassen sich nicht löschen.
- Export schreibt alle Werte als Text. Formeln werden beim Import durch ihren zwischengespeicherten Wert ersetzt; Formate, weitere Blätter, Kopfbereich und ignorierte Spalten gehen nicht in den Export ein.
- Datumszellen kommen als Seriennummer an; das 1904-Datumssystem wird nicht erkannt.
- Regelprüfung nur beim Rendern; ein über Nacht offenes Fenster zeigt alte Fristen.

## Teststand
`npm test` führt die unveränderte PoC in Chromium aus: integrierte Selbsttests, datengetriebene Fälle
(`tests/fixtures/`), ein durchgehender UI-Ablauf (Import, Umbenennen, Layout, Neustart, Backup, Excel-Roundtrip)
und die Befunde B1–B4. Die Fälle in `tests/fixtures/` gelten unverändert für den TypeScript-Port.

Nicht abgedeckt: Safari/Firefox, Öffnen des Exports in Microsoft Excel, echte Arbeitsmappen aus Excel,
Shared Strings, mehrere Blätter über die Oberfläche, mobile Darstellung, Barrierefreiheit.

## Entscheidungen (angenommen am 05.12.2026)
1. Bedeutung von „überfällig“. eine fristgebundene Regel ist aktiv, nicht erfüllt, und das Bezugsdatum liegt vor heute.
2. „Kein stiller Datenverlust“ beim Excel-Import. Importbericht mit Bestätigung, was nicht übernommen wird; die Originaldatei wird nicht gespeichert.
3. Der Export schreibt wie bisher nur Textzellen: ja (Parität), typisierte Zellen später.
