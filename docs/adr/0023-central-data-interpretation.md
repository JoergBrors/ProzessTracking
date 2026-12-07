# ADR 0023: Zentrale schema- und metadatengesteuerte Dateninterpretation, Validierung und Excel-Integration

Status: angenommen (07.12.2026). Umsetzung **teilweise**; Stand je Punkt in `docs/v2/36-auftrag-datenarchitektur.md`.

## Kontext
Die Reviews zeigen eine gemeinsame Ursache: Programmteile deuten dieselben Daten verschieden. Belegt waren: deutsche Zahlenregeln auf technische Werte angewendet (1.234 → 1234); die Vertragsprüfung rechnete Formeln anders als die App; neue Objekte wurden je Weg verschieden geprüft; abhängige Mehrfachauswahl ungeprüft; Zellformate (Prozent, 1904, Uhrzeit) im Reader verloren. Weitere Unterschiede betreffen Spaltenzuordnung, Grenzen, Identitäten und Rundung.

## Entscheidung
- Fachliche Deutung nur in `src/domain`. Die Bedeutung eines Wertes folgt aus Felddefinition **und** Herkunft.
- Kein Neubau und keine neue Bibliothek: Die vorhandenen Module werden zur einzigen Quelle.

| Verantwortung | Modul |
|---|---|
| Excel-Zelle (Rohwert, Format, Datumssystem) → kanonischer Text | `v2/cells.ts` |
| Wertinterpretation je Typ und Herkunft (`eingabe`, `datei`), Formatierung | `v2/fieldtypes.ts` |
| Feld- und Zeilenprüfung, Standardwerte, Abhängigkeiten | `v2/definitions.ts` (`checkCell`, `checkRow`, `dependencyProblems`) |
| Referenzen und Wertelisten | `v2/lists.ts` |
| Berechnung und Rundung | `v2/formula.ts` |
| Prozessregeln | `rules.ts` |
| Schemavertrag der Master-Datei | `v2/contract.ts` (`SHEETS`, `TAIL`), Grenzen `v2/limits.ts` |
| Merge und Rückgaben | `v2/merge.ts`, `delegation.ts` |
| Transaktionen | `service/repository.ts` |

- Kanonische Formen: Zahl `1234.5`, Währung `1234.50`, Prozent `25` (= 25 %), Datum `JJJJ-MM-TT`, Ja/Nein. Ein unveränderter gespeicherter Wert wird nie erneut gedeutet.
- Verarbeitung: lesen → Schema und Spalten zuordnen → Zelle deuten → normalisieren → Standardwerte (nur Neuanlage) → Referenzen und Abhängigkeiten → Formeln → Prozessregeln → Vorschau → Transaktion → Historie und Revision → Master-Datei.
- Strukturelle Integrität (Import wird abgewiesen) ist von offener fachlicher Fertigstellung (bleibt speicherbar) zu unterscheiden.
- SQLite bleibt der Datenspeicher, die Master-Excel das vollständige portable Format; keine Cloud.

## Formatversion
Version 2 bleibt: Die bisherigen Änderungen deuten vorhandene App-Dateien unverändert (das alte Prozentformat ist ein Zahlenformat, kein Excel-Prozent). Eine neue Version ist erst nötig, wenn sich geschriebene Werte oder Pflichtspalten ändern.

## Alternativen
- Dezentral weiterkorrigieren: verworfen, erzeugt dieselben Fehler erneut.
- Neubau der Datenschicht: verworfen, hohes Risiko ohne Nutzen für vorhandene Dateien.
- Externe Excel-Bibliothek: derzeit verworfen; Reader und Writer sind klein, geprüft und ohne Abhängigkeit.

## Fehlermodell
`Finding` mit Schweregrad, Code, Blatt, Zeile, Spalte, Feld, Wert, Art, Abhilfe und „blockiert“; Beschreibung je Code in `v2/diagnostics.ts`. Architekturtests: `tests/unit/architecture.test.mjs`.

## Formatwirkung
Prozentwerte werden jetzt als Anteil mit Excel-Prozentformat geschrieben. Ältere App-Dateien bleiben richtig lesbar; **ältere App-Versionen würden neue Dateien um den Faktor 100 falsch lesen** (sie kennen das Prozentformat nicht). Die Formatversion ist weiter 2; V2 ist noch nicht veröffentlicht. Früher gebaute V2-Testpakete lesen neue Prozentwerte jedoch falsch und dürfen nicht mehr verwendet werden.

## Noch nicht erreicht
Zeile und Spalte nicht bei allen Meldungen; Prozessschritt-Werte (`values.ts`) mit eigener, kompatibler Zahlenregel; Wertelisten-Zellen speichern den Anzeigenamen (Umbenennung wird nachgezogen).
