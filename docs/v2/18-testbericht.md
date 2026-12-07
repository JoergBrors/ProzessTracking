# V2: Testbericht

Alle Angaben stammen aus tatsächlich ausgeführten Läufen auf dem Entwicklungsrechner (Windows 11, Node 24.22.3, Electron 45.6.1, 8 Kerne, 16 GB). Ergebnisse aus GitHub Actions stammen nur aus dem manuell gestarteten Workflow „Test packages“ (Abschnitt Plattformen).

## Ausgeführte Befehle und Ergebnis (letzter Lauf, Branch `feature/v2-completion`)
| Befehl | Ergebnis |
|---|---|
| `npm test` (= `npm run test:unit` + `npm run test:e2e`) | Unit: 207 Tests, 206 bestanden, 0 fehlgeschlagen, 1 übersprungen. E2E (Playwright, echte Electron-App) auf dem Abschlussstand: 77 bestanden, 0 fehlgeschlagen, 1 übersprungen (visuelle Referenzen nur auf den CI-Runnern), Dauer 2,3 min |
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
Workflow „Test packages“, Lauf 47830433744, Commit 029eab5, `target=all`, `arch=both`, Tests an, ohne Veröffentlichung:

| Job | Ergebnis |
|---|---|
| macOS Intel (x64), macOS Apple Silicon (arm64) | bestanden (Tests und Paketbau) |
| Windows x64 und ARM64 (je EXE, MSI, MSIX) | `npm test` fehlgeschlagen, keine Pakete; Unit-Tests 206 bestanden, E2E 75 bis 76 von 77 |

Fehlschläge unter Windows:
- „Prozessverlauf bleibt sichtbar“ (alle sechs Jobs): Testfehler bei niedrigem Fenster, lokal nachgestellt, auch auf dem Stand davor (2f24392). Test korrigiert.
- „Eingabelayout … Tabellenspalten“ (ein Job): Der Test klickte, bevor die Tabelle neu gezeichnet war (aus dem Code geschlossen, nicht nachgestellt). Test korrigiert.
- „Mastervorlage exportieren und importieren“ (drei Jobs): hängt bis zur Zeitgrenze, sonst rund 2 s. Ursache (aus den Traces eines zweiten Laufs, 47833894021): Der Test klickte „Sicherungen“, bevor das Demoprojekt offen war; die Ansicht hat dann keinen Export-Knopf. Lokal mit künstlicher Verzögerung nachgestellt; Test wartet jetzt. Kein Fehler der Anwendung bei normaler Bedienung.
Nur Windows. macOS, Windows-Installer und Store: nicht geprüft in dieser Arbeit.

## Zeitüberschreitungen am 07.12.2026
- Ein Lauf dauerte 10,8 statt rund 2 Minuten; „Struktur“ und „Termine“ überschritten die Zeitgrenze (ein Test „lief“ 7,7 Minuten).
- Ursache laut Windows-Systemprotokoll: Der Rechner war während des Laufs im Modern Standby (Ereignisse 506/507, 12:30:00 bis 12:41:18, mit kurzem Aufwachen um 12:33:37). Beide Tests liefen danach je zehnmal in 2,7 bis 3,9 s durch.
- Nicht erklärt: Der unmittelbar folgende Lauf dauerte 5,7 Minuten (grün, kein Standby protokolliert). Ein früherer einzelner Fehlschlag desselben Tages und ein Timeout im Test „Mastervorlage“ wurden nicht untersucht, weil keine Protokolle vorliegen.
- Für lange Testläufe: Standby verhindern.

## Echtes Microsoft Excel (Windows)
- Master-Datei (22 Blätter, zwei Delegationen, eine mit 3 000 Objekten) in Excel geöffnet, gespeichert, geschlossen und über die Oberfläche neu importiert: Objektwerte, Ausgabestand, Vergleichsstand und Historie identisch.
- Delegationsdatei: Auswahlprüfung für Vorgänger, „größer 0“, „gleich“ und „ausgefüllt“ verhält sich wie in der App.
- Nicht geprüft: Darstellung und Bedienung von Hand, Excel für Mac, Excel im Web, Bearbeiten der Master-Datei in Excel mit anschließendem Merge.

## Plattformen

**Abschluss:** Lauf 47835843081 (Commit 350e771): alle sechs Windows-Jobs (x64 und ARM64, je EXE, MSI, MSIX) mit Tests bestanden, ohne Veröffentlichung. Die macOS-Ergebnisse stammen von 029eab5; seither wurden nur Tests, Workflow und Dokumente geändert, kein Anwendungscode. Geprüft ist damit: automatische Tests und Paketbau. Nicht geprüft: Installation und Bedienung der Pakete auf echten Geräten.

## Funktionale Fertigstellung, erster Teil (07.12.2026, lokal unter Windows)
- `npm test`: Unit 221 (220 bestanden, 1 übersprungen), E2E 77 bestanden, 1 übersprungen.
- In echtem Excel geprüft: Zellformeln und deren Übernahme in neue Tabellenzeilen; Datums- und Fristregel der Delegationsdatei.
- Nicht ausgeführt: Workflow „Test packages“ (Windows-/macOS-Pakete) für diesen Stand; kein eigener E2E-Test für Auslastung, Kosten, Durchfluss und Überschneidungshinweis (nur Unit-Tests der Rechenlogik).

## Nach dem Code-Review (07.12.2026, lokal unter Windows, Commit 514da94)
- `npm test`: Unit 244 (243 bestanden, 1 übersprungen), E2E 78 bestanden, 1 übersprungen (visuelle Referenzen nur auf CI).
- Echtes Excel: Master mit allen Modulen (41 Blätter, 35 Tabellen) geöffnet, gespeichert und über die Oberfläche identisch zurückgelesen; Datumsregeln mit unmöglichen Daten, Schaltjahr und Leerzeichen.
- Nicht vorhanden: Migrationstests mit echten Dateien früherer Versionen.

## Nach dem zweiten Review (07.12.2026)
- Lokal unter Windows: Unit 256 bestanden, 1 übersprungen; E2E 78 bestanden, 1 übersprungen.
- Echtes Excel: Master mit allen Modulen (43 Blätter, 37 Tabellen) gespeichert und ohne Abweichung zurückgelesen.
- CI-Testpakete, Lauf 47858700391 auf 944415a, ohne Veröffentlichung: alle acht Ziele erfolgreich. `win-msix-x64` erst in der Wiederholung; im ersten Versuch lief ein Oberflächentest (`help.spec.cjs:96`) in die 5-Sekunden-Zeitgrenze.
- CI-Testpakete, Lauf 47878228063 auf 2214d6f, ohne Veröffentlichung: fehlgeschlagen. `win-msi-x64` (`help.spec.cjs:96`, 5-Sekunden-Zeitgrenze) lief in der Wiederholung durch; `mac-dmg-x64` scheiterte in der Wiederholung an `reference.spec.cjs`, weil die verzögerte Startprüfung die Fehlermeldung löschte (behoben in 440602e).
- CI-Testpakete, Lauf 47884525767 auf 440602e, ohne Veröffentlichung: alle acht Ziele erfolgreich. Die Ursache der Zeitüberschreitung in `help.spec.cjs:96` ist nicht untersucht.
- Feldtypen (57c492e): CI-Testpakete, Lauf 47892146549, alle acht Ziele erfolgreich (`mac-dmg-arm64` in der Wiederholung, im ersten Versuch kein Runner).
