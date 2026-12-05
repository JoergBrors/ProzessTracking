# Soll-Ist-Matrix zu Issue #3
Stand 05.12.2026 (RC2). ✅ umgesetzt und automatisiert geprüft · 🟡 teilweise (Lücke genannt) · ❌ offen

## Architektur und Daten
| Anforderung | Stand | Nachweis / Lücke |
|---|---|---|
| Electron + TypeScript + SQLite, ADR mit Alternativen | ✅ | ADR 0011, 0012 |
| Browser-Version als Regressionsreferenz | ✅ | `index.html` unverändert, `tests/regression` |
| Renderer ohne Node, contextIsolation, Sandbox, CSP, enge IPC | ✅ | e2e |
| Keine CDN, keine Telemetrie, Netzwerk gesperrt | ✅ | e2e: Netzzugriff, Inline-Skript und neue Fenster blockiert |
| Trennung UI / Logik / Import-Export / Repository / Backup | ✅ | `src/` |
| Lockfile, Lizenzprüfung | ✅ | `npm run licenses` |
| Reproduzierbare Builds | 🟡 | gepinnte Versionen; keine Bit-Reproduzierbarkeit geprüft |
| SQLite im App-Datenverzeichnis, Transaktionen, Fremdschlüssel | ✅ | `service.test.mjs`; Windows lokal statt Roaming, Übernahme in CI mit gepackter App |
| Versionierte Migrationen | ✅ | Mechanik mit Sicherheitskopie und Rollback getestet; es gibt bisher nur Schema 1 |
| Integritätsprüfung, kein Überschreiben defekter Daten | ✅ | Unit-Test |
| Single-Instance-Schutz | ✅ | e2e |
| Autosave, sichtbarer Speicherstatus, Fehler sichtbar | ✅ | Werte sofort; Regeln und Feldnamen mit Speichern-Knopf |
| Migration aus JSON-Backup ohne Überschreiben | ✅ | Unit und e2e |

## Funktionen
| Anforderung | Stand | Nachweis / Lücke |
|---|---|---|
| Projekte anlegen, öffnen, umbenennen, duplizieren, archivieren, löschen | ✅ | Unit und e2e |
| Übersicht: Fortschritt, offen/blockiert/überfällig, letzte Sicherung | ✅ | |
| UUIDs und Projektisolation | ✅ | zusammengesetzte Fremdschlüssel, Unit-Test |
| Excel: Blatt, Kopf-, Unterkopf-, Datenzeile, ID und Prozessspalten | 🟡 | e2e inkl. Unterkopfzeile; Blattwechsel nicht über die Oberfläche getestet |
| Werttypen, Pflicht, Vorgänger, Gates, Fristen, Zyklen | ✅ | gleiche Testdaten wie PoC |
| Regeleditor, Eingabelayout, Feldnamen, neue Spalten/Objekte, Filter | ✅ | e2e |
| Excel-Roundtrip mit Originalreihenfolge | ✅ | PoC-Leser; Export-Codec in Microsoft Excel für macOS geöffnet, Werte inkl. führender Nullen korrekt |
| Kein stiller Datenverlust beim Import | ✅ | Bericht mit Bestätigung; Befund B1 behoben |
| NE4-Demo, synthetische Tests | ✅ | |

## Sicherung und Austausch
| Anforderung | Stand | Nachweis / Lücke |
|---|---|---|
| `.xlsx` + `.ptdb` aus derselben Revision | ✅ | Unit-Test |
| Vollbackup mit Einstellungen | ✅ | Projekte und Einstellungen wiederherstellbar |
| Entprellt ≤ 60 s, Projektwechsel, Beenden, Tagesstand | ✅ | Timer (verkürzt), Beenden und Tagesstand getestet |
| Online-Backup-API, temporäre Dateien, Validierung, atomar, Manifest | ✅ | XLSX wird erneut gelesen und verglichen |
| Zielordner frei wählbar | ✅ | |
| Rotation heute + 4 Tage, nur eigene Dateien, letzte gültige behalten | ✅ | Test über 7 Tage inkl. Zeitumstellung |
| Fehler sichtbar melden | ✅ | bleibt über Neustart erhalten; Hinweis auf Dateisperre, Rechte, vollen Datenträger |
| OneDrive: stabile Namen, Zwischenablage, Wiederholung, keine Sync-Behauptung | 🟡 | Abbruch je Schritt, Sperren, Rechte, neuerer Stand getestet (`recovery.test.mjs`); **echtes OneDrive nicht** |
| Wiederherstellungsdialog mit Vorschau und Prüfung | ✅ | |
| Fremde `.ptdb` sicher prüfen; Kopie oder bestätigter Ersatz | ✅ | manipulierte Dateien im Unit-Test |
| Projekt teilen mit Datenschutzhinweis | ✅ | |

## Bedienung und Barrierefreiheit
| Anforderung | Stand | Nachweis / Lücke |
|---|---|---|
| Navigation mit sieben Bereichen, Suche, Dark/Light, Schriftgröße | ✅ | |
| Gleiche Gestaltung auf beiden OS inkl. Icons | ✅ | Navigations- und App-Icon, Referenzbilder je Plattform |
| Tastenkürzel, Tastaturbedienung, Umordnen, Fokus | 🟡 | Menübefehle und Umordnen getestet; keine vollständige Tastaturprüfung von Hand |
| Labels, Ansagen, Fehler an Feldern | ✅ | Objektwerte, Namen, Spalten, Objekt-ID, Regeln; Ansagen nicht mit Screenreader geprüft |
| axe-Tests | ✅ | alle Ansichten hell und dunkel, unter macOS und Windows (CI) |
| 200 % Zoom | ✅ | kein horizontales Scrollen in allen sieben Ansichten |
| VoiceOver, Narrator/NVDA | ❌ | nur von Hand möglich; **keine WCAG-Konformität behauptet** |
| Visuelle Vergleichstests | ✅ | macOS und Windows x64 in der CI, vier Ansichten hell/dunkel |

## mac-snip, Build, Release
| Anforderung | Stand | Nachweis / Lücke |
|---|---|---|
| mac-snip-Konzepte: doctor, signing-check, Fingerprint, Hardened Runtime | ✅ | lokal ausgeführt; gleiches Team, eigene Bundle-ID, nur `allow-jit` |
| Getrennte Debug-Identität | ✅ | `electron-builder.debug.yml`, eigene Bundle-ID und Datenordner |
| Notarisierung, Stapling, Verifikation | ✅ | arm64 und x64 lokal am 05.12.2026 akzeptiert, `verify.sh` vollständig bestanden |
| Geschützte Umgebung `release-signing` | 🟡 | angelegt mit Pflicht-Freigabe; **Secrets muss der Eigentümer setzen** |
| Tag-basierte Releases | 🟡 | Workflow erzeugt nur Entwürfe; läuft erst nach Merge und gesetzten Secrets, noch nie ausgeführt |
| macOS arm64 und x64 DMG | 🟡 | RC1 notarisiert; **für RC2 noch nicht gebaut und notarisiert**; x64 nicht auf Intel-Hardware gestartet |
| Windows x64 Installer, SHA256, native Runner | ✅ | CI: Tests, Datenübernahme, Installation, Upgrade |
| Windows ARM64 | 🟡 | Tests, Start und Datenübernahme in der CI bestanden; **stiller Installer läuft ins Zeitlimit, nichts installiert, nicht ausgeliefert** |
| Windows-Signierung | ❌ | kein Zertifikat; Installer unsigniert |

## Abnahmepunkte
| Punkt | Stand |
|---|---|
| Zwei Projekte, Neustart, Isolation | ✅ |
| JSON-Migration und Excel-Roundtrip mit freier Kopf-/Datenzeile, Umbenennen, Layout | ✅ |
| Regeln identisch zum PoC | ✅ für die Testfälle in `tests/fixtures` |
| Absturz, voller Datenträger, gesperrter Ordner, Offline, Rotation, defekte Sicherung | 🟡 voller Datenträger nur simuliert; Sperren per PowerShell; echtes Offline-OneDrive offen |
| Wiederherstellung auf anderem OS | ✅ CI tauscht `.ptdb` zwischen macOS und Windows |
| Tastatur, Kontrast, Zoom, Screenreader, visuell | 🟡 Screenreader offen, sonst automatisiert |
| Installations-, Start-, Upgrade-Tests | ✅ macOS arm64 und Windows x64 (CI, unsigniert) |
| Dokumentation | ✅ |
