# Excel und Felder: Referenzdateien, Datentypen, Fehlercodes, Sicherheit

## Referenzdateien
`node scripts/reference-files.mjs [Ordner]`: leere und minimale Vorlage, alle einfachen Feldtypen, zwölf Demos; fehlerhaft: fehlendes Blatt, doppelte Spalte, defekter Langtext, kein ZIP, abgeschnitten. Test: `tests/e2e/reference.spec.cjs`.
Nicht enthalten: Delegationsrückläufer, Konfliktbeispiele, historische Master-Dateien, 1904-Datei.

## Datentypen
| Typ | Intern | Excel |
|---|---|---|
| Text, Langtext, URL, E-Mail | Text | Text |
| Zahl | `1234.5` | Zahl |
| Währung | `1234.50` | Zahl mit € |
| Prozent | `25` | `0.25` im Prozentformat |
| Datum | `JJJJ-MM-TT` | Datum |
| Ja/Nein, Auswahl, Status, Referenz | Anzeigewert | Text mit Auswahlliste |
| Mehrfachauswahl | `a; b` | Text |
| Formel | 2 Nachkommastellen | Formel, sonst fester Wert |
| Auto-ID | Text | Text |
Uhrzeit, Datum mit Uhrzeit und Dauer sind keine Feldtypen; solche Zellen bleiben als Text sichtbar und werden von Datumsfeldern abgewiesen.

## Fehlercodes (aus `diagnostics.ts`, höchstens 500 Meldungen je Prüfung)
| Code | Art | Abhilfe |
|---|---|---|
| text | Technischer Fehler | Die Datei neu aus der App erzeugen oder die Hilfsblätter nicht bearbeiten. |
| sheet-missing | Schemaverletzung | Blatt und Kopfzeile wie in der leeren Vorlage herstellen. |
| header | Schemaverletzung | Blatt und Kopfzeile wie in der leeren Vorlage herstellen. |
| project-missing | Schemaverletzung | Blatt und Kopfzeile wie in der leeren Vorlage herstellen. |
| no-id-field | Schemaverletzung | Blatt und Kopfzeile wie in der leeren Vorlage herstellen. |
| field-no-column | Schemaverletzung | Blatt und Kopfzeile wie in der leeren Vorlage herstellen. |
| column-no-field | Schemaverletzung | Blatt und Kopfzeile wie in der leeren Vorlage herstellen. |
| duplicate-id | Schemaverletzung | Blatt und Kopfzeile wie in der leeren Vorlage herstellen. |
| layout-missing | Schemaverletzung | Blatt und Kopfzeile wie in der leeren Vorlage herstellen. |
| config-json | Schemaverletzung | Blatt und Kopfzeile wie in der leeren Vorlage herstellen. |
| baseline-json | Schemaverletzung | Blatt und Kopfzeile wie in der leeren Vorlage herstellen. |
| format-version | Veralteter Stand | Mit einer passenden App-Version öffnen. |
| delegation-revision | Veralteter Stand | Mit einer passenden App-Version öffnen. |
| type-value | Ungültiger Wert | Den Wert in der genannten Zelle nach dem Feldtyp korrigieren. |
| list-value | Ungültiger Wert | Den Wert in der genannten Zelle nach dem Feldtyp korrigieren. |
| dependent-value | Ungültiger Wert | Den Wert in der genannten Zelle nach dem Feldtyp korrigieren. |
| regex-value | Ungültiger Wert | Den Wert in der genannten Zelle nach dem Feldtyp korrigieren. |
| formula-value | Ungültiger Wert | Den Wert in der genannten Zelle nach dem Feldtyp korrigieren. |
| schedule | Ungültiger Wert | Den Wert in der genannten Zelle nach dem Feldtyp korrigieren. |
| plan-start | Ungültiger Wert | Den Wert in der genannten Zelle nach dem Feldtyp korrigieren. |
| plan-default | Ungültiger Wert | Den Wert in der genannten Zelle nach dem Feldtyp korrigieren. |
| plan-workdays | Ungültiger Wert | Den Wert in der genannten Zelle nach dem Feldtyp korrigieren. |
| holiday-date | Ungültiger Wert | Den Wert in der genannten Zelle nach dem Feldtyp korrigieren. |
| sprint-date | Ungültiger Wert | Den Wert in der genannten Zelle nach dem Feldtyp korrigieren. |
| risk-level | Ungültiger Wert | Den Wert in der genannten Zelle nach dem Feldtyp korrigieren. |
| link-offset | Ungültiger Wert | Den Wert in der genannten Zelle nach dem Feldtyp korrigieren. |
| schema | Ungültiger Wert | Den Wert in der genannten Zelle nach dem Feldtyp korrigieren. |
| regex | Ungültiger Wert | Den Wert in der genannten Zelle nach dem Feldtyp korrigieren. |
| field-type | Schemaverletzung | Den Verweis auf eine vorhandene Kennung setzen. |
| list-missing | Schemaverletzung | Den Verweis auf eine vorhandene Kennung setzen. |
| list-unknown | Schemaverletzung | Den Verweis auf eine vorhandene Kennung setzen. |
| dependent-field | Schemaverletzung | Den Verweis auf eine vorhandene Kennung setzen. |
| regex-ref | Schemaverletzung | Den Verweis auf eine vorhandene Kennung setzen. |
| rule-ref | Schemaverletzung | Den Verweis auf eine vorhandene Kennung setzen. |
| rule-type | Schemaverletzung | Den Verweis auf eine vorhandene Kennung setzen. |
| formula-target | Schemaverletzung | Den Verweis auf eine vorhandene Kennung setzen. |
| formula-eval | Schemaverletzung | Den Verweis auf eine vorhandene Kennung setzen. |
| gate-field | Schemaverletzung | Den Verweis auf eine vorhandene Kennung setzen. |
| gate-op | Schemaverletzung | Den Verweis auf eine vorhandene Kennung setzen. |
| layout-ref | Schemaverletzung | Den Verweis auf eine vorhandene Kennung setzen. |
| layout-width | Schemaverletzung | Den Verweis auf eine vorhandene Kennung setzen. |
| help-field | Schemaverletzung | Den Verweis auf eine vorhandene Kennung setzen. |
| config-field | Schemaverletzung | Den Verweis auf eine vorhandene Kennung setzen. |
| link-ref | Schemaverletzung | Den Verweis auf eine vorhandene Kennung setzen. |
| link-type | Schemaverletzung | Den Verweis auf eine vorhandene Kennung setzen. |
| link-missing | Schemaverletzung | Den Verweis auf eine vorhandene Kennung setzen. |
| cycle | Schemaverletzung | Den Verweis auf eine vorhandene Kennung setzen. |
| block-object | Schemaverletzung | Den Verweis auf eine vorhandene Kennung setzen. |
| block-object-twice | Schemaverletzung | Den Verweis auf eine vorhandene Kennung setzen. |
| block-parent | Schemaverletzung | Den Verweis auf eine vorhandene Kennung setzen. |
| block-cycle | Schemaverletzung | Den Verweis auf eine vorhandene Kennung setzen. |
| board-field | Schemaverletzung | Den Verweis auf eine vorhandene Kennung setzen. |
| board-done | Schemaverletzung | Den Verweis auf eine vorhandene Kennung setzen. |
| milestone-ref | Schemaverletzung | Den Verweis auf eine vorhandene Kennung setzen. |
| plan-field | Schemaverletzung | Den Verweis auf eine vorhandene Kennung setzen. |
| sprint-ref | Schemaverletzung | Den Verweis auf eine vorhandene Kennung setzen. |
| sprint-object | Schemaverletzung | Den Verweis auf eine vorhandene Kennung setzen. |
| sprint-twice | Schemaverletzung | Den Verweis auf eine vorhandene Kennung setzen. |
| sprint-order | Schemaverletzung | Den Verweis auf eine vorhandene Kennung setzen. |
| audience-id | Schemaverletzung | Den Verweis auf eine vorhandene Kennung setzen. |
| audience-scope | Schemaverletzung | Den Verweis auf eine vorhandene Kennung setzen. |
| audience-block | Schemaverletzung | Den Verweis auf eine vorhandene Kennung setzen. |
| audience-field | Schemaverletzung | Den Verweis auf eine vorhandene Kennung setzen. |
| baseline-state | Schemaverletzung | Den Verweis auf eine vorhandene Kennung setzen. |
| baseline-status | Schemaverletzung | Den Verweis auf eine vorhandene Kennung setzen. |
| baseline-due | Schemaverletzung | Den Verweis auf eine vorhandene Kennung setzen. |
| delegation-ref | Schemaverletzung | Den Verweis auf eine vorhandene Kennung setzen. |
| delegation-field | Schemaverletzung | Den Verweis auf eine vorhandene Kennung setzen. |
| delegation-baseline | Schemaverletzung | Den Verweis auf eine vorhandene Kennung setzen. |
| delegation-overlap | Schemaverletzung | Den Verweis auf eine vorhandene Kennung setzen. |
| reservation | Schemaverletzung | Den Verweis auf eine vorhandene Kennung setzen. |
| reservation-overlap | Schemaverletzung | Den Verweis auf eine vorhandene Kennung setzen. |
| state-counter | Schemaverletzung | Den Verweis auf eine vorhandene Kennung setzen. |
| state-year | Schemaverletzung | Den Verweis auf eine vorhandene Kennung setzen. |
| state-closed | Schemaverletzung | Den Verweis auf eine vorhandene Kennung setzen. |
| state-reservation | Schemaverletzung | Den Verweis auf eine vorhandene Kennung setzen. |
| state-used | Schemaverletzung | Den Verweis auf eine vorhandene Kennung setzen. |
| required-empty | Offene Anforderung | In der App ausfüllen; die Datei bleibt verwendbar. |
| counter-behind | Warnung | Prüfen; die Übernahme ist möglich. |
| range-unused | Warnung | Prüfen; die Übernahme ist möglich. |
| list-inactive | Warnung | Prüfen; die Übernahme ist möglich. |
| sprint-overlap | Warnung | Prüfen; die Übernahme ist möglich. |
| wip-limit | Warnung | Prüfen; die Übernahme ist möglich. |
| holiday-no-plan | Warnung | Prüfen; die Übernahme ist möglich. |
| delegation-unassigned | Warnung | Prüfen; die Übernahme ist möglich. |
| formula-unsupported | Nicht unterstützt | Wird nicht ausgeführt oder nicht übernommen. |
| sheet-unknown | Nicht unterstützt | Wird nicht ausgeführt oder nicht übernommen. |

## Sicherheit
| Risiko | Schutz | Nachweis |
|---|---|---|
| ZIP-Bombe, falsche Größenangaben | Budget für entpacktes XML, Abbruch beim Überschreiten, höchstens 3000 Einträge | Codeprüfung; kein eigener Bombentest |
| Beschädigte Datei | Abweisung, nichts wird angelegt | reference.spec |
| Externe Verweise, DTD | externe Blattziele und Doctype abgewiesen | Codeprüfung |
| Makros | nur .xml/.rels werden gelesen, nichts ausgeführt | Codeprüfung |
| Formel-Injektion beim Export | Text mit =+-@ erhält Präfix | v2-master |
| Manipulierte Langtexte und Kennungen | Prüfsumme je Text; UUIDs nur in gültiger, freier Form | review2, review3 |
| Regex-Erschöpfung | siehe CR-37 | review3 |
| Delegationsmanipulation | Prüfung gegen den gespeicherten Ausgangsstand | delegation |
Kein externer Penetrationstest, kein Fuzzing, keine Speichermessung mit feindlichen Dateien.
