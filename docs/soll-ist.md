# Soll-Ist-Matrix zu Issue #3
Stand 05.12.2026. ✅ umgesetzt und automatisiert geprüft · 🟡 teilweise (Lücke genannt) · ❌ offen

## Architektur und Daten
| Anforderung | Stand | Nachweis / Lücke |
|---|---|---|
| Electron + TypeScript + SQLite, ADR mit Alternativen | ✅ | ADR 0011, 0012 |
| Browser-Version als Regressionsreferenz | ✅ | `index.html` unverändert, `tests/regression` |
| Renderer ohne Node, contextIsolation, Sandbox, CSP, enge IPC | ✅ | e2e prüft Isolation; CSP und IPC ohne eigene Angriffstests |
| Keine CDN, keine Telemetrie, Netzwerk gesperrt | 🟡 | im Code umgesetzt, nicht automatisiert geprüft |
| Trennung UI / Logik / Import-Export / Repository / Backup | ✅ | `src/` |
| Lockfile, Lizenzprüfung | ✅ | `npm run licenses` |
| Reproduzierbare Builds | 🟡 | gepinnte Versionen; keine Bit-Reproduzierbarkeit geprüft |
| SQLite im App-Datenverzeichnis, Transaktionen, Fremdschlüssel | ✅ | `service.test.mjs` |
| Versionierte Migrationen | 🟡 | Schemaversion und Ablehnung neuerer Stände; es gibt nur Version 1, also noch keinen Migrationsschritt |
| Integritätsprüfung, kein Überschreiben defekter Daten | ✅ | Unit-Test |
| Single-Instance-Schutz | 🟡 | implementiert, nicht getestet |
| Autosave, sichtbarer Speicherstatus, Fehler sichtbar | ✅ | Werte sofort; Regeln und Feldnamen mit Speichern-Knopf |
| Migration aus JSON-Backup ohne Überschreiben | ✅ | Unit und e2e |

## Funktionen
| Anforderung | Stand | Nachweis / Lücke |
|---|---|---|
| Projekte anlegen, öffnen, umbenennen, duplizieren, archivieren, löschen | ✅ | Dienst getestet; Löschen/Archivieren nicht über die Oberfläche |
| Übersicht: Fortschritt, offen/blockiert/überfällig, letzte Sicherung | ✅ | |
| UUIDs und Projektisolation | ✅ | zusammengesetzte Fremdschlüssel, Unit-Test |
| Excel: Blatt, Kopf-, Unterkopf-, Datenzeile, ID und Prozessspalten | ✅ | e2e; Unterkopfzeile und Blattwechsel nicht über die Oberfläche getestet |
| Werttypen, Pflicht, Vorgänger, Gates, Fristen, Zyklen | ✅ | gleiche Testdaten wie PoC |
| Regeleditor, Eingabelayout, Feldnamen, neue Spalten/Objekte, Filter | 🟡 | implementiert; Regeleditor-Bedienung und Filter ohne Oberflächentest |
| Excel-Roundtrip mit Originalreihenfolge | 🟡 | mit PoC-Leser geprüft; **nicht in Microsoft Excel geöffnet** |
| Kein stiller Datenverlust beim Import | ✅ | Bericht mit Bestätigung; Befund B1 behoben |
| NE4-Demo, synthetische Tests | ✅ | |

## Sicherung und Austausch
| Anforderung | Stand | Nachweis / Lücke |
|---|---|---|
| `.xlsx` + `.ptdb` aus derselben Revision | ✅ | Unit-Test |
| Vollbackup mit Einstellungen | 🟡 | erstellt und prüfbar; Wiederherstellung holt fehlende Projekte, **nicht die Einstellungen** |
| Entprellt ≤ 60 s, Projektwechsel, Beenden, Tagesstand | 🟡 | implementiert (45 s); Zeitgeber und Beenden nicht gezielt getestet |
| Online-Backup-API, temporäre Dateien, Validierung, atomar, Manifest | ✅ | XLSX wird byteweise verglichen, nicht neu geparst |
| Zielordner frei wählbar | ✅ | |
| Rotation heute + 4 Tage, nur eigene Dateien, letzte gültige behalten | ✅ | Test über 7 Tage inkl. Zeitumstellung |
| Fehler sichtbar melden | 🟡 | Fehlertext bleibt nicht über einen Neustart erhalten |
| OneDrive: stabile Namen, Zwischenablage, Wiederholung, keine Sync-Behauptung | 🟡 | mit lokalem Ordner getestet; **echtes OneDrive, Dateisperren und Offline nicht** |
| Wiederherstellungsdialog mit Vorschau und Prüfung | ✅ | |
| Fremde `.ptdb` sicher prüfen; Kopie oder bestätigter Ersatz | ✅ | manipulierte Dateien im Unit-Test |
| Projekt teilen mit Datenschutzhinweis | ✅ | |

## Bedienung und Barrierefreiheit
| Anforderung | Stand | Nachweis / Lücke |
|---|---|---|
| Navigation mit sieben Bereichen, Suche, Dark/Light, Schriftgröße | ✅ | |
| Gleiche Gestaltung auf beiden OS inkl. Icons | 🟡 | gemeinsames CSS; **keine Icons, Standard-App-Icon** |
| Tastenkürzel, Tastaturbedienung, Umordnen, Fokus | 🟡 | Umordnen getestet; Menükürzel nicht |
| Labels, Ansagen, Fehler an Feldern | 🟡 | Feldfehler bei Objektwerten; sonst zentrale Meldung |
| axe-Tests | ✅ | alle Ansichten hell und dunkel, unter macOS und Windows (CI) |
| 200 % Zoom | 🟡 | nur Objektansicht auf horizontales Scrollen geprüft |
| VoiceOver, Narrator/NVDA, visuelle Vergleichstests | ❌ | **keine WCAG-Konformität behauptet** |

## mac-snip, Build, Release
| Anforderung | Stand | Nachweis / Lücke |
|---|---|---|
| mac-snip-Konzepte: doctor, signing-check, Fingerprint, Hardened Runtime | ✅ | lokal ausgeführt; gleiches Team, eigene Bundle-ID, nur `allow-jit` |
| Getrennte Debug-Identität | 🟡 | ungepackte Läufe haben eigenen Namen und Datenordner; kein gepackter Debug-Build |
| Notarisierung, Stapling, Verifikation | 🟡 | Skripte vorhanden, Zugang geprüft, **nicht ausgeführt** |
| Geschützte Umgebung `release-signing` | ❌ | im Repository noch nicht angelegt |
| Tag-basierte Releases | ❌ | bewusst nur manueller Signier-Workflow ohne Veröffentlichung; ungetestet |
| macOS arm64 DMG | ✅ | lokal gebaut, Developer ID signiert, Starttest |
| macOS x64, Windows x64 Installer, SHA256, native Runner | 🟡 | CI baut alle drei; Windows getestet und gestartet; x64-DMG nicht gestartet; Installation nicht getestet |
| Windows ARM64 | ❌ | nicht gebaut |
| Windows-Signierung | ❌ | kein Zertifikat; Installer unsigniert |

## Abnahmepunkte
| Punkt | Stand |
|---|---|
| Zwei Projekte, Neustart, Isolation | ✅ |
| JSON-Migration und Excel-Roundtrip mit freier Kopf-/Datenzeile, Umbenennen, Layout | ✅ (ohne Microsoft Excel) |
| Regeln identisch zum PoC | ✅ für die Testfälle in `tests/fixtures` |
| Absturz, voller Datenträger, gesperrter Ordner, Offline, Rotation, defekte Sicherung | 🟡 voller Datenträger nur als `SQLITE_FULL`; Absturz nur als Dateireste simuliert, kein Prozessabbruch; gesperrter Ordner nur unter macOS |
| Wiederherstellung auf anderem OS | ❌ nur zweite Installation auf demselben OS |
| Tastatur, Kontrast, Zoom, Screenreader, visuell | 🟡 / ❌ siehe oben |
| Installations-, Start-, Upgrade-Tests | 🟡 Starttest; **keine Installations- und Upgrade-Tests** |
| Dokumentation | ✅ |
