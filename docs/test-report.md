# Testbericht 05.12.2026
Lokal: macOS 27 (arm64), Node 22.23.5, Electron 45.6.1. CI: Lauf 47524494518, Commit feca879.

| Prüfung | Ergebnis |
|---|---|
| Unit (Domäne, Dienst, Robustheit) lokal | 29 von 29 bestanden |
| PoC-Regression und End-to-End lokal | 20 bestanden, 1 übersprungen (visueller Vergleich nur in CI) |
| CI Windows x64 | Tests inkl. visuellem Vergleich, Installer, Starttest, Installations- und Upgrade-Test bestanden |
| CI macOS arm64 | Tests inkl. visuellem Vergleich, Starttest, Installations- und Upgrade-Test bestanden |
| CI macOS x64 | nur Build |
| CI Windows ARM64 | Tests und Starttest bestanden; **stiller Installer kehrte nicht zurück** (Test dort ausgenommen) |
| CI Wiederherstellung über Betriebssysteme | bestanden (macOS ↔ Windows) |
| Notarisierung arm64 und x64 (lokal) | akzeptiert, gestapelt, `verify.sh` und Gatekeeper bestanden |
| Microsoft Excel für macOS | Datei des Export-Codecs geöffnet, Werte korrekt |
| `npm run licenses` / `npm audit --omit=dev` | bestanden / 0 Meldungen |
| `npm audit` (Werkzeuge) | 12 Meldungen (11 mittel, 1 hoch) über `tar` in electron-builder |

Nicht ausgeführt: VoiceOver, Narrator/NVDA, echtes OneDrive, Start auf Intel-Mac, Release-Workflow
(braucht Merge und Secrets). Stand je Anforderung: [soll-ist.md](soll-ist.md).
