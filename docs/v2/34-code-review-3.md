# V2: Dritter Review (CR-24 bis CR-56)

Stand 07.12.2026. Architektur: ADR 0023. Tests liegen in `tests/unit` und `tests/e2e`.

| CR | Einordnung | Ursache | Code | Korrektur | Test | Commit | Grenze |
|---|---|---|---|---|---|---|---|
| 24 | bestätigt | Ohne Prüfsumme wurde nach Kopie überschrieben | app-service | Unbekannte Datei bleibt, Nutzer entscheidet | review2 (CR-16) | 5916553 | eigener Fall ohne Prüfsumme ungetestet |
| 25 | bestätigt | Vertrag rechnete ohne die Rundung der App | contract, formula | Eine Berechnung | v2-master, review2 | 5916553 | – |
| 26 | bestätigt | Je Weg andere Prüfung, Standardwerte zu spät | definitions, delegation, merge | checkRow | review3.test.mjs, e2e help | 5916553, d2f9f47 | – |
| 27 | bestätigt | Vorjahresnummern zählten gegen den Zähler | contract | Nur das laufende Jahr | review3.test.mjs | efe56c2 | – |
| 28 | bestätigt | Delegationsdatei zählte Kalendertage | delegate | Regel dort nicht erzwungen, beim Einlesen geprüft | keiner | efe56c2 | keine NETWORKDAYS-Abbildung |
| 29 | Grenze | Sprintumfang nicht aufgezeichnet | agile | Anzeige und Hilfe nennen die Grenze | review2 | – | Umfang und Punkte nicht historisiert |
| 30 | bestätigt | Stichzeit 00:00 Uhr | flow | Ganzer Tag, spätere Ereignisse zählen nicht | review3.test.mjs | 5916553 | Stichtag lokal, Ereignisse UTC |
| 31 | bestätigt | UUIDs nur in der Datenbank | master, repository | Blatt Identitäten | review3.test.mjs | e0b4dae | Listen- und Projekt-UUID unverändert wie bisher |
| 32 | bestätigt | Mehrere Einzelschreibvorgänge | repository.setCells | Eine Transaktion, eine Revision | keiner eigener | 5916553 | – |
| 33 | bestätigt | Teilung mitten im Zeichen | limits | Teilung an Zeichengrenzen | review3.test.mjs | 5916553 | – |
| 34 | bestätigt | Nur Zeilen geprüft | master-book | Auch Spalten, Zellen, Textmenge | review2 (CR-14) | efe56c2 | keine Datei an der Produktgrenze |
| 35 | bestätigt | Zeitstempel galt als Nachweis | delegations | Zurückgemeldetes Feld nie vorausgewählt | review2 (CR-23) | efe56c2 | mehr Handarbeit bei Zwischenständen |
| 36 | bestätigt | Token optional und ohne Inhalt | app-service | Pflicht, an Inhalt gebunden, erneut vor dem Schreiben | review2 (CR-16), master-merge | e0b4dae | – |
| 37 | bestätigt | Verschachtelte Gruppen unerkannt | contract, definitions | Gruppenprüfung, höchstens 3 offene Wiederholungen, 500 Zeichen | review3.test.mjs | efe56c2 | Heuristik, keine Laufzeitgrenze |
| 38 | Prüfung | – | perf-v2 | gemessen | 26-performance.md | – | Sonderlasten nicht gemessen |
| 39 | bestätigt | Deutsche Zahlenregel auf Dateiwerte | fieldtypes | Herkunft eingabe/datei | review3.test.mjs | 5916553 | „1.234“ als Text in Excel gilt als 1,234 |
| 40 | bestätigt | Eigenes Prozentformat | cells, xlsx, excelview | Native Prozentzellen, Formeln mit *100 | review3.test.mjs, reference.spec | 5916553, e0b4dae | Delegationsdateien unverändert |
| 41 | bestätigt | 1904 und Uhrzeit ignoriert | cells | Berücksichtigt, nichts abgeschnitten | review3.test.mjs | 5916553 | keine Zeit- oder Dauertypen |
| 42 | bestätigt | Format ging verloren | cells | Nullformate und lange Kennungen | review3.test.mjs | 5916553 | andere Zahlenformate nicht |
| 43 | bestätigt | Datenzeile als Kopf, Summenzeilen | wizard | Erkennung und Summenzeilen | review3.test.mjs | 2d9e3c6, e0b4dae | verbundene und mehrzeilige Köpfe nicht neu behandelt |
| 44 | bestätigt | Zahlen wurden Text | wizard | Felddefinitionen, Hinweis auf nicht übernommene Prüfungen | review3.test.mjs | 2d9e3c6, e0b4dae | Dropdown-Import: späteres Release |
| 45 | bestätigt | Zuordnung nach Position | contract.normalizeSheets | Nach Name | review3.test.mjs | efe56c2 | Arbeitspakete bestimmen die Spalten; keine alten Überschriften |
| 46 | bestätigt | Doppelte Spalten ungeprüft | contract | Fehler | reference.spec | 5916553 | – |
| 47 | bestätigt | Reihenfolge der Definitionen bestimmte Spalten | contract.normalizeSheets | Nach Spaltennamen | review3.test.mjs | efe56c2 | – |
| 48 | bestätigt | Leere Blätter brachen ab, Verluste still | xlsx-read, contract | Leere erlaubt, unbekannte gemeldet, defekte Verweise und Formeln ohne Ergebnis abgewiesen | keiner eigener | efe56c2, e0b4dae | Warnungen zeigt die Oberfläche nicht an |
| 49 | bestätigt | Offenes Pflichtfeld verhinderte den Export | contract, definitions | Warnung statt Fehler | e2e help | d2f9f47, e0b4dae | keine bedingte Pflicht |
| 50 | bestätigt | Mehrfachauswahl ohne Obergruppe | definitions, lists | geprüft | review3.test.mjs | 5916553 | – |
| 51 | bestätigt | Obergruppe änderbar ohne Prüfung | app-service, delegation | Abweisen mit Hinweis | review3.test.mjs | 5916553 | ein Elternfeld je Feld |
| 52 | Erweiterung | keine Auswirkungsprüfung | view-fields | Warnung mit Werten und offenen Delegationen | keiner | efe56c2, e0b4dae | Historie und Nummernkreise nicht |
| 53 | bestätigt | Standardwerte ungeprüft | definitions | beim Speichern geprüft | review3.test.mjs | 5916553 | abhängige Standardwerte erst bei Neuanlage |
| 54 | bestätigt | Werte hielten den alten Namen | definitions.renameEntries | Werte ziehen mit | review3.test.mjs | 2f17467 | offene Delegationsstände nicht |
| 55 | bestätigt | Alte Formel vor Prüfung gelöscht | view-fields | erst nach Prüfung ersetzt | keiner | 5916553 | – |
| 56 | bestätigt | Projektformeln gingen verloren | master, definitions | aufbewahrt, als nicht ausgeführt gemeldet | review3.test.mjs | e0b4dae | andere nicht ausgeführte Regeln nicht neu geprüft |

## Ergebnis
Lokal unter Windows: Unit 271 bestanden, 1 übersprungen; E2E 79 bestanden, 1 übersprungen. Echtes Excel: Master mit allen Modulen (44 Blätter, 38 Tabellen) gespeichert und gleich zurückgelesen; 15 Referenzdateien öffnen ohne Fehler.
Geänderte Erwartungen: `v2-master.test.mjs` (Prozent als Anteil), `master-merge`/`history` (Stand-Token Pflicht), `review2` (CR-35).
