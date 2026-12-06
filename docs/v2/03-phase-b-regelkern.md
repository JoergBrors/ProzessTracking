# V2 Phase B, Teil 1: Regelkern (Domäne)

Reine Domänenlogik in `src/domain/v2/`, ohne Datenbank, ohne Oberfläche, ohne Excel. Tests: `tests/unit/v2-engines.test.mjs`. **Noch nicht an die App angeschlossen.** Datenbankschema 2, Speicherung der Definitionen und Designer folgen in Teil 2.

| Modul | Inhalt | Eckpunkte |
|---|---|---|
| `fieldtypes.ts` | Text, Langtext, Zahl, Währung, Prozent, Datum, Ja/Nein, URL, E-Mail: Eingabe → kanonischer Text → Anzeige | Deutsch und englisch („1.234,56“, „1234.56“); „1.234“ gilt als Tausender; echtes Kalenderdatum; URL nur http/https; Steuerzeichen und Längen geprüft; leer bleibt leer (Pflicht ist eine Regel) |
| `lists.ts` | Werteliste mit stabiler Eintrags-ID | Auflösen Anzeigewert → ID, abhängige Auswahl (Person → Team), inaktive und mehrdeutige Einträge, Mehrfachauswahl |
| `formula.ts` | Formelsprache | nur Zahlen, `[Feld]`, `+ − * /`, Klammern; kein Code; Reihenfolge und Zyklus unter Formelfeldern; Fehler je Feld; Division durch null |
| `numbering.ts` | Nummernkreise | Schema `{YYYY}`/`{SEQ:n}`, Start/Schritt, Jahresreset, Überlauf **ohne Zustandsänderung**, nie Wiederverwendung; Reservierung eines Blocks für eine Delegation, Prüfung der Rückgabe (Bereich, Jahr, Doppelte, schon vorhanden), erneute Übernahme abgewiesen |
| `contract.ts` | Excel-Vertrag (Phase A) | nutzt jetzt `formula.ts`; Feldtypen um URL/E-Mail ergänzt |

## Entscheidungen
- Der Zustand eines Nummernkreises wird als Wert übergeben und zurückgegeben. Der Aufrufer speichert ihn **in derselben Transaktion** wie das Objekt (Teil 2); sonst könnte eine Nummer doppelt vergeben werden.
- Eine Reservierung rückt den Zähler hinter den Block vor. Die Hauptvergabe überspringt reservierte Blöcke desselben Jahres.
- Die Zahlenform „1.234“ ist mehrdeutig; deutsche Eingabe wird angenommen. Das ist eine Festlegung, keine Erkennung.

## Nicht geprüft / offen
- Keine Anbindung an Datenbank, Import, Export oder Oberfläche; keine Leistungsmessung.
- Temporäre IDs mit Referenzauflösung (Epic) sind nicht umgesetzt; es gibt nur reservierte Blöcke.
- Aggregationen auf Projektebene (`Zielart Projekt`) fehlen in der Formelsprache.
- Regex: weiter nur die Heuristik aus Phase A; `REGEXTEST`-Kompatibilität in Excel ungetestet.
- Datumsrechnung in Formeln (Termine) ist Phase F.
