# Phase C: Excel-Mastervorlage (Ausgabe)

`masterSheets` (`src/domain/v2/master.ts`) baut aus einem Projekt alle Blätter des Vertrags (`02-excel-vertrag.md`); `exportProject(..., 'master')` prüft sie mit `checkMaster` und schreibt eine .xlsx (Schaltfläche „Mastervorlage exportieren …“ unter Sicherungen). Bei Vertragsverletzung wird nicht geschrieben.

**Demo B** bringt jetzt V2-Felddefinitionen mit (Auto-ID `NE4-{SEQ:3}`, Zahl, Datum, zwei Listen). Nutzerdaten wurden nicht angefasst; bestehende Demo-Projekte behalten ihren Stand, bis sie über „Zurücksetzen“ neu angelegt werden.

## Nicht umgesetzt / nicht geprüft
- Kein Import der Mastervorlage, keine Datenvalidierung und kein REGEXTEST als echte Excel-Funktionen (Text), keine Prüfung in echtem Excel.
- Abhängigkeiten, Meilensteine, Delegationen, Historie bleiben leer (die App führt sie noch nicht als Objektbeziehungen); Gates der Prozessschritte sind im Regelblatt nicht abgebildet, nur Vorgänger („Voraussetzung“).
- Demos A und D haben keine Felddefinitionen.
