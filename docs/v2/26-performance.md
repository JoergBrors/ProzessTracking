# V2: Performance

Messung: `npm run perf:v2` (`scripts/perf-v2.mjs`), ein Durchlauf je Größe in **einem** Prozess nacheinander (1 000, 5 000, 20 000 Objekte). Die Daten sind synthetisch: 7 Spalten, Felddefinitionen mit Liste, Auto-ID und Datum, eine **Kette von Abhängigkeiten über alle Objekte** (längster Fall für Zyklenprüfung und Planung), Terminberechnung aktiv. Zeiten in Millisekunden, ein Lauf, keine Wiederholung und keine Streuung: sie zeigen Größenordnungen, keine genauen Werte. Gemessen wird der Dienst ohne Oberfläche; das Zeichnen großer Tabellen im Renderer ist **nicht** gemessen.

Umgebung: Node v24.22.3, win32 x64, 8 × 11th Gen Intel(R) Core(TM) i7-1160G7 @ 1.20GHz, 16 GB RAM

| Szenario | 1000 Objekte | 5000 Objekte | 20000 Objekte |
|---|---:|---:|---:|
| Import (Daten) (ms) | 65 | 375 | 2315 |
| Projekt öffnen (ms) | 16 | 94 | 363 |
| Termine berechnen (ms) | 18 | 27 | 80 |
| Regelprüfung (alle) (ms) | 2 | 4 | 9 |
| Bericht (ms) | 20 | 46 | 95 |
| Master: Blätter (ms) | 36 | 104 | 460 |
| Master: Vertragsprüfung (ms) | 19 | 33 | 152 |
| Master: XLSX schreiben (ms) | 15 | 44 | 194 |
| XLSX lesen (1. Blatt) (ms) | 3 | 3 | 15 |
| Wert ändern (ms) | 27 | 86 | 401 |
| Master-Import (ms) | 68 | 603 | 2714 |
| Automatischer Master-Export (1 Projekt) (ms) | 181 | 657 | 2769 |
| Merge-Vorschau (ms) | 55 | 179 | 849 |
| Sicherung (ms) | 157 | 698 | 3114 |
| Spitze RSS MB | 110 | 305 | 647 |

## Gefundene und behobene Engpässe
Beim ersten Lauf zeigte sich bei 5 000 Objekten Öffnen mit 3,9 s, Master-Blätter 5,1 s, Wert ändern 3,6 s, Master-Import 10 s, Sicherung 11,7 s; bei 20 000 Objekten Vertragsprüfung 14 bis 19 s, automatischer Export bis 72 s. Ursachen:
1. `validateRelations` baute für **jede** Abhängigkeit den Graphen neu auf und suchte darin (quadratisch). Jetzt ein linearer Durchlauf (`hasCycle`, Kahn); nur im Fehlerfall wird per Halbierung die schließende Verbindung gesucht (gleiche Meldung wie vorher).
2. Die Zyklenprüfung der Mastervorlage war rekursiv: bei langen Ketten Stapelüberlauf (`RangeError`). Jetzt iterativ.
3. Die Eindeutigkeitsprüfung (`unique`) nutzte `indexOf` je Wert (quadratisch, bei 20 000 IDs mehrere Sekunden und viel Speicherbereinigung). Jetzt mit `Set`.
4. Der Merge suchte fehlende Objekte mit `some` je Objekt (quadratisch). Jetzt `Set`.
Regression: `tests/unit/scale.test.mjs` (Kette mit 20 000 Gliedern, Zyklus mit benannter Verbindung, Vertragsprüfung mit 20 000 Objekten und doppelter ID).

## Bekannte Engpässe und empfohlene Grenzen
- Jede Operation liest das ganze Projekt aus SQLite (Zellen als Zeilen): linear, bei 20 000 Objekten rund 0,4 s je Lesen. `Repository.replace` schreibt das ganze Projekt neu (Einzelwert: `setCell`, gezielt).
- Sicherung, Master-Export und Master-Import schreiben bzw. lesen alles: bei 20 000 Objekten einige Sekunden.
- Spitzenspeicher bei 20 000 Objekten rund 650 MB (Prozess insgesamt, einschließlich Messdaten).
- **Empfehlung:** bis 5 000 Objekte je Projekt ohne spürbare Wartezeit (alle Dienstoperationen unter einer Sekunde); bis 20 000 Objekte nutzbar mit Wartezeiten von einigen Sekunden bei Sicherung und Export. Darüber nicht gemessen und nicht empfohlen. Für die Oberfläche (Tabelle, Karten) gilt die Seitenaufteilung „Weitere 100 anzeigen“; ihr Verhalten bei 20 000 Zeilen wurde nicht gemessen.
- Nicht gemessen: Gantt und Netzplan (nicht vorhanden), Portfolio mit vielen Projekten, Wiederherstellung aus Vollbackup, schwächere Hardware.

## Messung 07.12.2026 (nach ADR 0023, ms; i7-1160G7, 16 GB, Node 24)
| Szenario | 1000 | 5000 | 10000 | 20000 |
|---|---:|---:|---:|---:|
| Import (Daten) | 47 | 388 | 689 | 1484 |
| Projekt öffnen | 12 | 56 | 118 | 253 |
| Wert ändern | 11 | 81 | 127 | 289 |
| Master-Import | 56 | 388 | 952 | 1921 |
| Automatischer Master-Export | 415 | 596 | 1046 | 2158 |
| Merge-Vorschau | 98 | 186 | 271 | 593 |
| Sicherung | 122 | 441 | 1044 | 2196 |
| Spitze RSS (MB) | 117 | 216 | 273 | 490 |

Nicht gemessen: viele Zusatzfelder, große Ereignishistorien, parallele Delegationen, lange Formelketten, Anzeige im Fenster.
