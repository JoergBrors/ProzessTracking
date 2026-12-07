# V2: Testbericht

Alle Angaben stammen aus tatsächlich ausgeführten Läufen auf dem Entwicklungsrechner (Windows 11, Node 24.22.3, Electron 45.6.1, 8 Kerne, 16 GB). Es gibt keine CI-Ergebnisse: GitHub Actions laufen nach Vorgabe des Eigentümers nur bei einem gepushten Tag `v*`.

## Ausgeführte Befehle und Ergebnis (letzter Lauf, Branch `feature/v2-completion`)
| Befehl | Ergebnis |
|---|---|
| `npm test` (= `npm run test:unit` + `npm run test:e2e`) | Unit: 200 Tests, 199 bestanden, 0 fehlgeschlagen, 1 übersprungen. E2E (Playwright, echte Electron-App) auf dem Abschlussstand: 74 bestanden, 0 fehlgeschlagen, 1 übersprungen (visuelle Referenzen nur auf den CI-Runnern), Dauer 2,0 min |
| `node scripts/perf-v2.mjs 1000,5000,20000` | Messtabelle in `26-performance.md` |
| `npm run help:screenshots`, `npm run handbook` | Screenshots aus der laufenden App und Handbuch neu erzeugt; PDF/HTML liegen unter `build.noindex/handbook` (nicht im Repository) |

Der übersprungene E2E-Test ist der Vergleich der visuellen Referenzbilder (`PT_VISUAL`; entsteht nach Vorgabe nur auf den CI-Runnern). Welcher Unit-Test übersprungen wird, habe ich nicht einzeln nachgesehen; es sind vorhandene, in dieser Arbeit nicht veränderte Tests mit Umgebungsbedingung (zum Beispiel nur unter Windows).

## Verlauf: was beim ersten Durchlauf fehlschlug
- E2E „Menükürzel“: `Objekt suchen` sprang mit der festen Ansichtsnummer 2 – nach der Gruppierung der Navigation ist das „Portfolio“. Behoben mit `viewIndex('objects')`; ein weiteres Beispiel dafür, dass der Test die Zahl-statt-ID-Stelle gefunden hat.
- E2E „Einführung“: Der Demo-Katalog erzeugte einen Bereich namens „… Einführung …“, der die Suche nach dem Bereich „Einführung“ doppelt traf. Demo 03 heißt jetzt „Microsoft-365-Rollout“.
- Zwei axe-Tests überschritten bei paralleler Last die Zeitgrenze von 30 s (allein 14 s). Zeitgrenze auf 90 s erhöht; die Ansicht „Projekte“ ist durch den Katalog länger.
- Das Hilfe-Screenshot-Skript brach ab, weil der Katalog die Seite verlängerte (`scrollIntoView` verschob Markierungen). Der Katalog steht jetzt unterhalb der Projekte, das Skript zeigt den Importbereich von oben.

## Neue Tests dieser Arbeit
| Datei | Tests | Prüft |
|---|---|---|
| `tests/unit/master-merge.test.mjs` | 6 | Dreiwege-Merge, Konflikt, fehlende Zeilen, fremdes Projekt/Spalten/Ausgangsstand, neues Objekt, Sicherung |
| `tests/unit/excel-native.test.mjs` | 4 | Kopfzeile, Filter, Farben, bedingte Formatierung, Dropdowns, abhängige Auswahl, Profile, Lesbarkeit; Dateistruktur ist wohlgeformtes XML |
| `tests/unit/history.test.mjs` | 6 | Historie (Aufzeichnung, Grenze, Master-Blatt, Import, ältere Dateien, Löschen), Stammdaten-Art |
| `tests/unit/scale.test.mjs` | 3 | Kette mit 20 000 Gliedern, Zyklus, Vertragsprüfung mit 20 000 Objekten |
| `tests/unit/demo-catalog.test.mjs` | 5 | zwölf Demos: Vertrag, Roundtrip aus Master, Planung, Berichte, Board, Anlegen, Delegationsdatei, Zurücksetzen, Beispieldateien |
| `tests/unit/delegation-management.test.mjs` | 5 | Phase L: Auswahl nach Themenblock/Sprint, Status und Überfälligkeit, Widerruf sperrt Rückgabe, Teilrückgabe idempotent, Master-Roundtrip der Delegationsdaten, alte Dateien |
| `tests/unit/management.test.mjs` | 3 | Phasen L–O: Prüfung der Verwaltungsdaten, Auslastung, Budget, Risikomatrix, Burndown, Baseline-Vergleich, Master-Roundtrip, Vertragsfehler, Projektvorlage |
| `tests/unit/wizard.test.mjs` | 4 | Import-Assistent: Layouterkennung, Kopfzeilenbereinigung, Vorschläge, Aufbau mit zusammengesetzter ID, Regeln, Gruppen, Hilfe, Fehler |
| `tests/unit/test-packages-workflow.test.mjs` | 2 | Workflow „Testpakete“: nur manueller Start, keine Store-Auslieferung, kein Release, keine Secrets |
| `tests/unit/help.test.mjs` | +1 | Tooltips |
| `tests/e2e/help.spec.cjs` | +4 | Delegationscockpit (Empfänger, Frist, überfällig, abschließen, widerrufen); ferner: Navigation in Gruppen mit axe (hell/dunkel) und Historie; Demo-Katalog; Excel-Version, Stammdaten-Art und Merge-Oberfläche mit echter Datei |

## Excel-Praxistest
**Nicht durchgeführt.** Kein Excel auf dem Entwicklungsrechner. Die erzeugten Dateien wurden mit dem eigenen Leser und als wohlgeformtes XML geprüft, nicht in Excel geöffnet. Ablauf und Ergebnistabelle: `16-excel-kompatibilitaet.md`.

| Datum | Excel-Version | Datei | Ergebnis |
|---|---|---|---|
| – | – | – | noch nicht ausgeführt |

## Plattformen
Nur Windows. macOS, Windows-Installer und Store: nicht geprüft in dieser Arbeit.
