# Testbericht 0.9.0 RC2 (05.12.2026)
Grundlage: CI-Lauf 47576719027, Commit ebb33d4. Spätere Commits ändern nur Dokumentation; der Lauf zum
Release-Commit steht in den Notizen des Release-Entwurfs. Lokal zusätzlich: Windows 11 Pro x64.

## Ausgeführt (automatisiert, CI)
| Prüfung | Windows x64 | Windows ARM64 | macOS arm64 | macOS x64 |
|---|---|---|---|---|
| Unit (bestanden / übersprungen) | 44 / 1 | 44 / 1 | 38 / 7 | – |
| Regression PoC, End-to-End inkl. axe (bestanden / übersprungen) | 22 / 0 | 21 / 1 (visuell) | 22 / 0 | – |
| Visueller Vergleich | bestanden | – | bestanden | – |
| Paket bauen | bestanden | bestanden | bestanden | bestanden |
| Starttest der gepackten App | bestanden | bestanden | bestanden | – |
| Datenübernahme aus dem Roaming-Profil | bestanden | bestanden | – | – |
| Installation, Start, Upgrade | bestanden | **fehlgeschlagen** | bestanden | – |

Wiederherstellung der `.ptdb`-Dateien aus drei Plattformen unter macOS und Windows: bestanden.

Übersprungen: unter Windows der POSIX-Test „gesperrter Ordner“; unter macOS die sieben Windows-Tests
(Dateisperren, `icacls`-Schreibverbot, geöffnete alte Sicherung).

## Fehlerfälle der Sicherung
| Fall | Nachweis |
|---|---|
| Abbruch vor jedem Schritt beim Ersetzen im Zielordner | Kindprozess beendet sich hart; alter oder neuer Satz vollständig |
| Erneuter Abbruch während der Wiederherstellung | ebenso, je Schritt |
| Datei beim Ersetzen oder Wiederherstellen gesperrt | nur Windows; `.bak` bleibt, später erfolgreich |
| Datei nicht lesbar (exklusiv gesperrt) | nur Windows; nichts verändert |
| Voller Datenträger | **simuliert** (`ENOSPC` je Schritt), kein volles Dateisystem; Datenbank: `SQLITE_FULL` |
| Fehlende Schreibrechte | Windows `icacls`, macOS `chmod` (lokaler Ordner) |
| Halb synchronisierter oder beschädigter Satz | nachgestellt durch veränderte Dateien |
| Neuerer Stand im Zielordner | wird nicht überschrieben |

Dateisperren wurden mit PowerShell nachgebildet, nicht mit Excel oder OneDrive.

## Instabiler End-to-End-Test
Unter 8 parallelen Testläufern reproduziert (5 von 172). Ursache: `app.close()` dauerte bis zu 25 s, während die
App ihr eigenes Ende nach rund 0,2 s erreichte; auch ohne Playwright wächst der Prozessabbau unter Last
(30 parallel: bis 5,8 s). Mit 120 s Limit schlug nichts fehl. Maßnahme: 2 Testläufer, Timeout unverändert; vier
Wiederholungen lokal ohne Fehler. Warum der Abbau unter Playwright länger dauert als ohne, ist nicht geklärt.

## Abhängigkeiten
`npm run licenses` bestanden, `npm audit --omit=dev`: 0. Werkzeuge: 12 Meldungen (11 mittel, 1 hoch, `tar`/`glob`
unter electron-builder). `npm audit fix` ändert nichts; die Korrektur braucht `tar` 8 (Major). Nicht erzwungen.

## Nicht ausgeführt – von Hand zu prüfen
- Echtes OneDrive inkl. Versionshistorie, Konflikt zweier Geräte, in Excel geöffnete Datei
- VoiceOver, Narrator, NVDA; vollständige Tastaturbedienung
- Installation des RC2 auf einem Anwender-PC, Upgrade von RC1 mit vorhandenen Daten
- Abmelden/Herunterfahren unter Windows bei offener App
- Start auf Intel-Mac; Release-Workflow (braucht Merge nach `main` und Secrets)
- macOS-Signierung und Notarisierung für RC2
