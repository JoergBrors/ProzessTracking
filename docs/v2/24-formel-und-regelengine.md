# V2: Formel-, Regel- und Nummernkreis-Engine

Code in `src/domain` (rein, ohne Zugriff auf Dateien oder Oberfläche).

| Baustein | Datei | Kern |
|---|---|---|
| Feldtypen | `v2/fieldtypes.ts` | `parseValue` je Typ (Text, Zahl, Währung, Prozent, Datum, Ja/Nein, URL, E-Mail); kanonische Speicherform |
| Listen | `v2/lists.ts` | stabile Eintrags-IDs, `resolve`, abhängige Auswahl über Obergruppe, inaktive Einträge werden für neue Eingaben abgelehnt |
| Definitionen, Prüfpipeline | `v2/definitions.ts` | `checkCell` (Typ, Liste, Regex, Pflicht, Nummernkreis), `withDefaults`, `recomputeRow` |
| Formeln | `v2/formula.ts` | Zahlen, `[Feld]` bzw. intern `[#n]`, `+ − * /`, Klammern; kein Code; Abhängigkeitsreihenfolge, Zyklenprüfung |
| Regex | `v2/contract.ts` `regexProblem` | gemeinsame Teilmenge von JavaScript und Excel: höchstens 200 Zeichen, keine verschachtelten Quantoren, keine Alternative unter Quantor, keine Rückverweise/Lookaround (Schutz vor katastrophalem Backtracking) |
| Nummernkreise | `v2/numbering.ts` | Schema `{YYYY}`, `{SEQ:n}`; Schritt, Reset jährlich, Reservierungen, `nextNumber`, `parseId` |
| Prozessregeln | `rules.ts` | Schritte, Vorgänger, Gates (Operatoren `filled`, `equals`, `done`, `positive`, `dateOrder`), Fristen |
| Planung | `v2/schedule.ts`, `v2/planning.ts` | Vorwärts-/Rückwärtsrechnung über Arbeitstage, Kalender, Feiertage, kritischer Pfad |

Prüfpfade: Eingabe in der Tabelle, Delegationsrückgabe, Master-Import, Merge. Alle nutzen `checkCell`. Bestehende Werte werden bei neuen Definitionen nicht nachträglich geprüft (bekannte Grenze). Projekt-Aggregationen als Formelzielart `Projekt` sind spezifiziert, aber nicht berechnet.

In Excel: Regex-Regeln werden als Eingabehinweis oder (Excel 365) als `REGEXTEST` geschrieben, Formeln nicht als Zellformeln; siehe `16-excel-kompatibilitaet.md`.
