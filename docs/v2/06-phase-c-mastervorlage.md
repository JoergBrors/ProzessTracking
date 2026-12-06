# Phase C: Excel-Mastervorlage (Ausgabe)

`masterSheets` (`src/domain/v2/master.ts`) baut aus einem Projekt alle Blätter des Vertrags (`02-excel-vertrag.md`); `exportProject(..., 'master')` prüft sie mit `checkMaster` und schreibt eine .xlsx (Schaltfläche „Mastervorlage exportieren …“ unter Sicherungen). Bei Vertragsverletzung wird nicht geschrieben.

**Demo B** bringt jetzt V2-Felddefinitionen mit (Auto-ID `NE4-{SEQ:3}`, Zahl, Datum, zwei Listen). Nutzerdaten wurden nicht angefasst; bestehende Demo-Projekte behalten ihren Stand, bis sie über „Zurücksetzen“ neu angelegt werden.

## Nicht umgesetzt / nicht geprüft
- Keine Datenvalidierung und kein REGEXTEST als echte Excel-Funktionen (Text), keine Prüfung in echtem Excel.
- Abhängigkeiten, Meilensteine, Delegationen, Historie bleiben leer (die App führt sie noch nicht als Objektbeziehungen); Gates der Prozessschritte sind im Regelblatt nicht abgebildet, nur Vorgänger („Voraussetzung“).
- Demos A und D haben keine Felddefinitionen.

## Import
„Mastervorlage importieren …“ (Projekte) liest alle Blätter mit dem vorhandenen Excel-Leser, `importMaster` prüft Form und Grenzen, dann `checkMaster`; bei Fehlern entsteht **kein** Projekt. `projectFromMaster` ist die Umkehrung von `masterSheets` und läuft danach durch `validate`. Prozessschritte stehen als Regel „Pflicht“ (Bedingung `Schritt:<Art>:<muss|kann>`) plus „Voraussetzung“ je Vorgänger.
Verlust beim Round-Trip: Gates der Schritte, Namen der Nummernkreise (Anzeige = ID), Listen-IDs (Listen heißen im Blatt nach ihrem Namen), Hilfetexte, Tabellenansicht. Geprüft: Unit-Test (Werte, Definitionen, Schritte, Layout) und e2e über die echte Oberfläche mit der exportierten Datei. Nicht geprüft: Dateien, die in Excel bearbeitet und neu gespeichert wurden.
