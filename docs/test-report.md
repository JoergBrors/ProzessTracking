# Testbericht 05.12.2026
Lokal: macOS (arm64), Node 22.23.5, Electron 45.6.1.

| Prüfung | Ergebnis |
|---|---|
| `npm run test:unit` (Domäne, Dienst; in Electron-Node) | 22 von 22 bestanden |
| `npm run test:e2e` (PoC-Regression + Desktop-End-to-End inkl. axe) | 15 von 15 bestanden |
| `npm run licenses` | bestanden |
| `npm audit --omit=dev` | 0 Meldungen |
| `npm audit` (Entwicklungswerkzeuge) | 12 Meldungen (11 mittel, 1 hoch) über `tar` in electron-builder; kein verfügbarer Fix ohne Bruch |
| `npm run doctor`, `npm run signing-check` | bestanden, Notarzugang akzeptiert |
| DMG arm64, Developer ID signiert, Starttest der gepackten App | bestanden |
| `verify.sh` | Signaturprüfungen bestanden; **Stapling und Gatekeeper nicht bestanden, da nicht notarisiert** |

## CI (PR #4, Commit f4bd0f0)
| Runner | Ergebnis |
|---|---|
| Windows x64 | Unit 21 bestanden, 1 übersprungen (gesperrter Ordner); Browser/End-to-End 15/15; NSIS-Installer gebaut (unsigniert); Starttest der gepackten App bestanden |
| macOS arm64 | Tests, DMG (unsigniert) und Starttest bestanden |
| macOS x64 | DMG gebaut; keine Tests, kein Starttest |

Der erste CI-Lauf scheiterte unter Windows, weil die Tests Verzeichnisse mit offener Datenbank löschten (Testfehler, behoben).

Nicht ausgeführt: siehe ❌/🟡 in [soll-ist.md](soll-ist.md).
