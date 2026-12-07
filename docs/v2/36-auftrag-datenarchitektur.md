# Auftrag Datenarchitektur (ADR 0023): Aufgabenliste und Fortsetzungsstand

Ausgangsstand 30d7a81, Branch `feature/v2-completion`, PR #16 (Entwurf). Verschobene Release-Punkte gehören nicht dazu.

## Befunde
| CR | Thema | Stand |
|---|---|---|
| 24 | Externe Master-Dateien | behoben |
| 25 | Eine Formelberechnung | behoben |
| 26 | Neue Objekte vollständig prüfen | behoben |
| 27 | Nummernkreise über den Jahreswechsel | behoben und getestet (Vertragsprüfung) |
| 28 | Arbeitstage-Regeln in Excel | Delegationsdatei erzwingt Arbeitstage-Regeln nicht mehr mit Kalendertagen; geprüft beim Einlesen |
| 29 | Aussagekraft Sprintverlauf | offen |
| 30 | Auswertungszeitpunkt | behoben (Zeitzonenregel offen) |
| 31 | Technische Identitäten im Roundtrip | offen |
| 32 | Wert, Formeln, Historie in einer Transaktion | behoben (Einzelwert) |
| 33 | Unicode in Langtexten | behoben |
| 34 | Alle Blätter gegen Lesergrenzen | behoben (Zeilen, Spalten, Zellen, Textmenge) |
| 35 | Delegationsrevisionen | behoben: Zeitstempel gilt nicht als Nachweis |
| 36 | Merge-Revision | in CR-16 umgesetzt; Neubewertung offen |
| 37 | Regex-Sicherheit | behoben: Musterprüfung und Längengrenze |
| 38 | Performance | offen |
| 39 | Zahlen je Herkunft | behoben |
| 40 | Prozent beim Lesen | Lesen behoben; Export noch im bisherigen Format |
| 41 | Datumsformate | behoben im Reader |
| 42 | Führende Nullen, lange Kennungen | behoben für Nullformate und über 15 Stellen |
| 43 | Kopfzeilenerkennung | offen |
| 44 | Import-Assistent und Felddefinitionen | offen |
| 45 | Spaltenzuordnung nach Identität | behoben für alle Blätter außer Arbeitspakete; keine historischen Überschriften |
| 46 | Doppelte Spalten | behoben |
| 47 | Unabhängige Reihenfolgen | behoben für Felddefinitionen |
| 48 | Verlustfreie Tabellenverarbeitung | teilweise: leere Blätter, defekte Textverweise |
| 49 | Pflichtfelder | teilweise (abhängige Werte, Neuanlage) |
| 50 | Mehrfachauswahl | behoben (abhängig, unbekannt, doppelt, inaktiv) |
| 51 | Abhängige Listen | behoben in Eingabe und Rückgabe; Merge bestehender Objekte über dieselbe Prüfung |
| 52 | Auswirkungsanalyse | teilweise: Warnung vor dem Speichern in der Oberfläche; Delegationen und Historie nicht geprüft |
| 53 | Standardwerte | behoben |
| 54 | Wertelisten-Identitäten | offen |
| 55 | Fehlerhafte Formeleingabe | behoben |
| 56 | Nicht ausgeführte Regeln | teilweise: Projektformeln werden als Warnung gemeldet, nicht erhalten |

## Phasen
1 ADR: erledigt. 2–5 Zentralisierung: teilweise. 6 Befunde: siehe oben. 7 Migration, 8 Referenzdateien, 9 Gesamttests, 10 Abnahmebericht: offen.

## Nächste Schritte
CR-44/43, 54, 31, 29, 36, 38, 40 (Export), Referenzdateien, Performance, Excel-Praxistest, CI.
