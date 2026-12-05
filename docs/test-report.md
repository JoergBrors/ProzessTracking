# Testbericht 0.9.0-rc.3 (06.12.2026)
Grundlage: CI-Lauf 47580637735, Commit cd33730. Spätere Commits ändern nur Dokumentation; der Lauf zum
Release-Commit steht in den Notizen des Release-Entwurfs. Zusätzlich lokal unter Windows 11 Pro x64.

## Automatisiert in der CI
| Prüfung | Windows x64 | Windows ARM64 | macOS arm64 | macOS x64 |
|---|---|---|---|---|
| Unit (bestanden / übersprungen) | 50 / 1 | 50 / 1 | 44 / 7 | – |
| Regression, End-to-End, axe, Tastatur, Kontrast, Skalierung | 26 / 0 | 25 / 1 | 26 / 0 | – |
| Visueller Vergleich | bestanden | – | bestanden | – |
| Paket bauen | bestanden | bestanden | bestanden | bestanden |
| Starttest der gepackten App | bestanden | bestanden | bestanden | – |
| Datenübernahme aus dem Roaming-Profil, echter Pfad | bestanden | bestanden | – | – |
| Installation, Upgrade, echter Datenpfad | bestanden | bestanden | bestanden | – |
| Deinstallation und Neuinstallation | bestanden | bestanden | – | – |

`.ptdb` aus drei Plattformen unter macOS und Windows wiederhergestellt: bestanden. Übersprungen: Windows der
POSIX-Test „gesperrter Ordner“, macOS die sieben Windows-Tests, ARM64 der visuelle Vergleich.

## Seit RC2 gefunden und behoben (jeweils mit Test)
| Fehler | Test |
|---|---|
| Wiederholtes Wiederherstellen aus dem Vollbackup legte Duplikate mit neuer ID an | `retention.test.mjs` |
| Umbenennen erzeugte neue Dateinamen im Zielordner | `retention.test.mjs` |
| Rotation konnte nach einer Sperre inzwischen veränderte Dateien löschen | `retention.test.mjs` |
| Export entfernte eine vorhandene gleichnamige `.tmp`-Datei | `retention.test.mjs` |
| App-Version fehlte in `.ptdb` | `retention.test.mjs` |
| ARM64-Installer hing in der PowerShell-Prüfung | Installationstest ARM64 |
| Release-Workflow hätte aus `0.9.0-rc.3` den Tag `v0.9.0` gebildet | Ausdruck lokal geprüft; Workflow nie ausgeführt |

## Instabile Tests
Seit RC2: zwei Playwright-Testläufer (Ursache: langsamer Prozessabbau unter Last). In den CI-Läufen danach trat
kein Test instabil auf. Warum der Abbau unter Playwright länger dauert als ohne, ist nicht geklärt.

## Abhängigkeiten
`npm audit --omit=dev`: 0. Werkzeuge: **11 mittlere, keine hohe**. Die hohe Meldung (`tar`) ist durch
`overrides.tar = 8.1.3` behoben; Paketbau auf allen vier Zielen bestanden. Die 11 verbleibenden stammen aus
`glob`/`minimatch` über `@electron/asar` 3 in electron-builder (Muster-Verarbeitung beim Bauen mit eigenen
Dateinamen, nicht Teil der App). Die Korrektur braucht `@electron/asar` 4 in electron-builder.

## Nicht ausgeführt
Siehe [Checkliste](abnahme-checkliste.md): OneDrive, Screenreader, echtes Kontrastdesign, mehrere Monitore,
Abmelden, Intune/FSLogix/AVD, Intel-Mac, Signierung/Notarisierung, Release-Workflow. Voller Datenträger nur simuliert.
Dateisperren nur mit PowerShell nachgebildet.
