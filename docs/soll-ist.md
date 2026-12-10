# Soll-Ist-Matrix zu Issue #3
Stand 06.12.2026, Version 0.9.0-rc.6. Nachweise: [Testbericht](test-report.md).

**T** implementiert und getestet · **U** implementiert, noch nicht (vollständig) getestet ·
**X** in der vorhandenen Umgebung technisch nicht möglich · **F** braucht Freigabe oder Aktion des Eigentümers ·
**N** nicht implementiert

## Architektur und Daten
| Anforderung | Stand | Nachweis / Lücke |
|---|---|---|
| Browser-Version unverändert als Referenz; eigener Branch, PR, kein Merge | T | `index.html`, `tests/regression`, PR #4 |
| Electron, TypeScript, SQLite, ADR mit Alternativen | T | ADR 0011, 0012 |
| Renderer ohne Node, contextIsolation, Sandbox, CSP, enge IPC, keine CDN/Telemetrie | T | End-to-End |
| Trennung UI, Logik, Import/Export, Repository, Sicherung | T | `src/` |
| Lockfile, Lizenzprüfung | T | `npm run licenses` in der CI |
| Reproduzierbare Builds | U | entpackte App zweimal identisch (74 Dateien, ein Rechner); Installer nicht verglichen |
| SQLite im lokalen App-Datenverzeichnis, Transaktionen, Fremdschlüssel, Single-Instance | T | Windows: `%LOCALAPPDATA%`, Installationstest mit echtem Pfad |
| Migrationen und Integritätsprüfung | T | Mechanik getestet; es gibt nur Schema 1 |
| Übernahme früherer Datenverzeichnisse | T | gepackte App auf Windows x64 und ARM64 (CI) |
| Autosave, Speicherstatus, Fehler sichtbar | T | |
| Migration aus JSON-Backup ohne Überschreiben | T | |

## Funktionalität
| Anforderung | Stand | Nachweis / Lücke |
|---|---|---|
| Projekte anlegen bis löschen, Übersicht, UUIDs, Isolation | T | |
| Freie Spalten, Blatt/Kopf/Unterkopf/Datenzeile, ID und Prozessspalten | T | synthetische Arbeitsmappen |
| Werttypen, Pflicht, Vorgänger, Gates, Fristen, Zyklen, Filter | T | Testdaten wie PoC |
| Eingabelayout und Anzeigenamen unabhängig von Excel | T | |
| Excel-Roundtrip, Grenzen dokumentiert, kein stiller Verlust | T | in Microsoft Excel für macOS geöffnet (RC1) |
| Komplexe reale Arbeitsmappen | F | anonymisierte Datei nötig |
| NE4-Demo, synthetische Tests | T | |

## Sicherung und Austausch
| Anforderung | Stand | Nachweis / Lücke |
|---|---|---|
| `.xlsx` und `.ptdb` aus derselben Revision, Vollbackup | T | |
| `.ptdb` mit Schema, Projekt-ID, Herkunft, Revision, App-Version; ältere Dateien lesbar | T | |
| Entprellt ≤ 60 s, Projektwechsel, Beenden, Tagesstand | T | |
| Abschlussicherung beim Windows-Abmelden | U | Handler getestet; echtes Abmelden nicht |
| Online-Backup, temporäre Dateien, Prüfung, atomar, Manifest | T | |
| Vorherigen Satz bei Fehler behalten (auch Zielordner) | T | Abbruch je Schritt, auch während der Wiederherstellung |
| Rotation heute + 4 Tage, nur eigene unveränderte Dateien, letzte gültige bleibt | T | |
| Aufbewahrung archivierter und gelöschter Projekte, Reserve, endgültiges Löschen | T | ADR 0013, `rc4.test.mjs` |
| Frühere Sicherungsordner wiederherstellbar, nur lesend | T | |
| Voller Datenträger | T | echtes volles virtuelles Laufwerk (Windows x64, macOS arm64) |
| Gesperrte Dateien und Ordner, fehlende Rechte | T | nachgestellt (PowerShell, `icacls`, `chmod`), nicht mit Excel |
| OneDrive: Ordner, stabile Namen auch nach Umbenennen, Wiederholung, keine Sync-Behauptung | U | ohne OneDrive-Client getestet |
| OneDrive-Versionshistorie, Offline, Konflikte | F | OneDrive-Konto nötig |
| Wiederherstellung: Vorschau, Prüfung, Kopie oder Ersatz; wiederholbar | T | |
| Fremde `.ptdb` sicher prüfen | T | |
| Projekt teilen mit Datenschutzhinweis | T | |

## Bedienung und Barrierefreiheit
| Anforderung | Stand | Nachweis / Lücke |
|---|---|---|
| Sieben Bereiche, Suche, Filter, Dark/Light, Schriftgröße | T | |
| Gleiche Gestaltung, visuelle Vergleichstests | T | macOS arm64 und Windows x64 |
| Tastatur: Erreichbarkeit, Fokus, Umordnen, Kürzel | T | Tab durch alle Ansichten; vollständige Bedienabläufe nicht |
| Labels, Ansagen, Fehler an Feldern | U | Ansagen nie mit Screenreader gehört |
| axe, 200 % Zoom, Anzeigeskalierung 150/200 % | T | |
| Windows-Kontrastdesign | U | nur Chromium-Emulation |
| Mehrere Monitore | X | kein Testsystem; Fensterposition wird nicht gespeichert |
| VoiceOver, Narrator/NVDA, WCAG 2.2 AA | F | manuelle Prüfung; **keine Konformität behauptet** |

## Hilfe, Demos, Delegation (Erweiterung von Issue #3)
| Anforderung | Stand | Nachweis / Lücke |
|---|---|---|
| Bereich „Hilfe & Anleitung“, offline, durchsuchbar, F1 und Menü, hell/dunkel | T | |
| Kapitel mit Zweck, Voraussetzungen, Schritten, Bildern, Beispiel, Ergebnis, Fehlern | T | Vollständigkeit der Struktur; fachliche Prüfung durch Anwender F |
| Bilder aus der laufenden App, nummeriert, mit Alternativtext, reproduzierbar | T | `npm run help:screenshots` |
| Erklärzeichen mit Maus und Tastatur, „Mehr erfahren“ | T | |
| Geführte Einführung in neun Schritten, überspringbar, verändert nichts Produktives | T | |
| Demoprojekte A, B, C, D (Praxisprojekt, ca. 300 WE), zurücksetzbar, Excel-Dateien | T | D nach der Prozessvorlage des Eigentümers, Daten erfunden |
| Abhängigkeiten sichtbar (Diagramm, Tabelle, Verlauf je Objekt) | T | `graph.test.mjs`, End-to-End |
| Schritt im Verlauf anklicken: Fehlendes sehen, zum Feld springen, Schritt beginnen | T | End-to-End, auch per Tastatur |
| Sichtbare Zeilen der Objektliste frei einstellbar, passt sich Schriftgröße und Zoom an | T | End-to-End; bleibt nach Neustart erhalten |
| Objektliste filtern (Felder, Schrittstände) und Spalten wählen | T | `filter.test.mjs`, End-to-End |
| Kartenansicht für kleine Bildschirme mit Schnellaktion für den nächsten Schritt, Felder im Eingabelayout, automatische Umschaltung | T | End-to-End, `entry.test.mjs` |
| Details getrennt von der Objektliste (Gruppen / Feldliste, Standard im Eingabelayout); Prozessverlauf bleibt sichtbar und klappt zur Kurzleiste ein | T | End-to-End (inkl. axe), `entry.test.mjs` |
| Store-Fassung (MSIX): Sicherung standardmäßig außerhalb des App-Pakets, Hinweis auf Datenverlust bei Deinstallation, bis ein Ordner außerhalb gewählt ist | T | `store.test.mjs`, End-to-End (nur simuliert mit `PT_STORE=1`, echte MSIX nicht geprüft) |
| Store-Preflight per REST: Zustand proceed/blocked/decide/failed, Version höher, Manual, Warnungen vs. Fehler; erneutes Deployment mit Commit- und SHA-256-Prüfung | T | `store-state.test.mjs` (Regeln und Workflow-Struktur; echter Store-Lauf steht aus) |
| Tabelleneingabe wie in Excel (Zellen, Tastatur, Einfügen von Blöcken, Regelprüfung je Zelle) | T | End-to-End, `entry.test.mjs` |
| Wert für mehrere Objekte setzen, je Objekt geprüft | T | End-to-End |
| Standardansicht und Tabellenspalten im Eingabelayout festlegen | T | End-to-End; bleibt bei Sicherung, Kopie, Weitergabe |
| Objektliste per Spaltenüberschrift sortieren | T | `filter.test.mjs`, End-to-End, auch per Tastatur (`aria-sort`) |
| Lange Objektlisten: ID in einer Zeile, Nachladen, Suche mit Sprung | T | 250 Objekte im End-to-End-Test |
| Handbuch PDF, HTML, Schnellstart, FAQ aus einer Quelle | U | erzeugt; PDF-Layout nicht angesehen |
| Eigene Erklärungen je Projekt | T | |
| Delegation als geschützte Excel-Datei mit Deckblatt und Beispiel | T | mit Excel 16 unter Windows geprüft |
| Rückimport mit Vorschau, Konflikten und Regelprüfung | T | |

## mac-snip, Build, Release
| Anforderung | Stand | Nachweis / Lücke |
|---|---|---|
| doctor, signing-check, Fingerprint, Hardened Runtime, Debug-Identität, build.noindex | T | auf dem Entwicklungs-Mac (RC1) |
| Notarisierung, Stapling, Verifikation | F | für RC1 erfolgt; **für RC3 braucht es den Mac** |
| Geschützte Umgebung `release-signing` | F | vorhanden; Secrets fehlen |
| Tag-basierte Releases | F | geprüft und korrigiert, nie ausgeführt (Merge, Secrets) |
| Homebrew-Konzept | U | `generate-cask.sh` vorhanden; keine Änderung am Tap ohne Freigabe |
| macOS arm64/x64 App und DMG | T | unsigniert in der CI; x64 nicht gestartet |
| Windows x64 und ARM64 Installer | T | Installation, Upgrade, Deinstallation, Neuinstallation (CI) |
| Windows-Signierung prüfen und melden | T | Installer sind unsigniert und so gekennzeichnet |
| Windows-Signierschritt und Zertifikat | N | zurückgestellt |
| Native Runner, Tests, Artefakte, SHA256, Release-Dokumentation | T | |
| Intune, FSLogix, AVD, Roaming | X | keine Testumgebung; [Hinweise](windows-deployment.md) |

## Abnahmepunkte des Issues
| Punkt | Stand |
|---|---|
| Zwei Projekte, Neustart, Isolation | T |
| JSON-Migration und Excel-Roundtrip | T |
| Regeln wie im PoC | T (Testfälle in `tests/fixtures`) |
| Sicherung unter Fehlerbedingungen | T bis auf Offline-OneDrive (F) |
| `.ptdb` auf anderem Betriebssystem; defekt/neuer abgelehnt | T |
| Tastatur, Kontrast, Zoom, Screenreader, visuell | Screenreader F, sonst T |
| Installations-, Start-, Upgrade-Tests, Signaturstatus | T (unsigniert) |
| Dokumentation | T |

## V2 (Epic #5), Phase A
| Punkt | Stand |
|---|---|
| Ist-Analyse, Review des Konzeptbranches | geschrieben: `docs/v2/00-ist-analyse-und-review.md` |
| Datenmodell und Migration | Entwurf: `docs/v2/01-datenmodell-und-migration.md`, ADR 0018 und 0020; **nicht umgesetzt** |
| Excel-Vertrag | Entwurf mit ausführbarer Prüfung (`checkMaster`), T auf der Strukturfixture; keine XLSX-Datei geprüft (F) |
| Phase B, Teil 1: Regelkern (Feldtypen, Listen, Formeln, Nummernkreise) | T, nur Domäne: `docs/v2/03-phase-b-regelkern.md`; nicht an die App angeschlossen |
| Phase B, Teil 2: Speicherung der Definitionen (ohne Schemaänderung, ADR 0021) | T: `docs/v2/04-phase-b-speicherung.md`; nicht an Oberfläche angeschlossen |
| Phase B, Teil 3: Designer-Oberfläche, Eingabeprüfung, Hilfe | T: Unit- und e2e-Tests lokal grün (`docs/v2/05-phase-b-designer.md`); Oberfläche nur per Test und Screenshot geprüft, keine visuelle Referenz (nur CI-Runner) |
| Phase C: Excel-Mastervorlage (Ausgabe und Import, Demo B mit Felddefinitionen) | T: `docs/v2/06-phase-c-mastervorlage.md`; echtes Excel nicht geprüft, Round-Trip verlustbehaftet (siehe Doku) |
| Phase D, Teil 1: stabile UUIDs bei Strukturänderungen (Voraussetzung für reservierte IDs) | T: `docs/v2/07-phase-d1-stabile-ids.md`; Rest von Phase D (reservierte IDs in der Delegation, neue Objekte in der Rückgabe) offen |
| Phase D, Teil 2: reservierte Nummern in der Delegation, neue Objekte aus der Rückgabe | T: `docs/v2/08-phase-d2-reservierte-nummern.md`; Schrittregeln für neue Objekte, Historie und Oberfläche zum Schließen offen |
| Phase E: Themenblöcke (PSP) und Abhängigkeiten zwischen Objekten | T: `docs/v2/09-phase-e-struktur.md`; keine Terminberechnung (Phase F), keine Grafik |
| Phase F: Terminplanung (Arbeitskalender, EA/AA/EE/AE, Puffer, kritischer Pfad, feste Meilensteine) | T: `docs/v2/10-phase-f-termine.md`; keine Grafik; Kalender in der Mastervorlage (Blätter Planung, Feiertage) |
| Phase G: Kanban (WIP-Limit im Dienst), Scrum-Sprints, Backlog, Methode Hybrid | T: `docs/v2/11-phase-g-agil.md`; keine Story Points, kein Burndown, kein Ziehen und Ablegen |
| Phase H: Adressatenprofile, Excel-Berichte, Risikoliste, Portfolio | T: `docs/v2/12-phase-h-berichte-portfolio.md`; keine Berechtigungen, keine Diagramme, keine Ressourcen/Budgets |
| Phasen C bis H | offen (nicht begonnen) |

## V3 (Epic #19): Abgleich mit der Definition of Done
Stand 08.12.2026, Branch `feature/v3-ai-assistant`. Zeichen wie oben, zusätzlich **TL** teilweise. Anbieter sind in den Tests simuliert.

| Punkt der Definition of Done | Stand | Nachweis / Lücke |
|---|---|---|
| Funktionsinventar, jede Funktion zugeordnet oder ausgeschlossen, Abdeckungsprüfung | TL | `inventory.ts`, `ai-mcp.test.mjs`; viele Schreib- und Leseoperationen stehen noch auf „geplant“; CI läuft nur bei Versions-Tags |
| Dock/Undock, gespeicherte Chats, Projektkontext, Rückfragen | TL | Ansicht und eigenes Fenster, Verläufe, offene Entwürfe bleiben beim Gespräch; kein andockbares Seitenfeld, Entwürfe ohne Versionen |
| Foundry-Standardendpunkt, OpenAI, Google; Prüfung, Modellwahl, Fähigkeitstests | TL | Endpunkt wird eingegeben (kein Vorgabewert); Test prüft Chat und Werkzeuge, nicht Vision oder strukturierte Ausgaben; keine Modellwahl je Aufgabe; Entra-ID-Registrierung auf Vorgabe des Eigentümers nicht; kein Vertex AI |
| Typisierte MCP-Verträge, dynamische Auswahl, Fehler, Capability Discovery | TL | typisiert und getestet; alle Werkzeuge bei jeder Anfrage, keine dynamische Auswahl |
| Bestehende Rechen- und Prüflogik, keine zweite Excel-Interpretation | TL | Regelkern wird verwendet; die Rücklese-Prüfung hat einen eigenen Leser für das eigene Format (`master-check.ts`) |
| Änderungen nur nach Freigabe, Revision, Transaktion, Audit | T | Werte, Ergänzungen, neue Projekte |
| AI-E2E-001 Gartenhausboden bis ZIP, mit Folgeprompts und Neustart | TL | `ai-acceptance.test.mjs` mit vorgegebenem Entwurf, ohne Modell; Entwurf ohne Kanban, Nummernkreise, Regex, Materialplanung; mit echtem Modell nicht abgenommen |
| Master-Roundtrips; beide historischen Importfehler als Regression | T | alle Beispielprojekte werden zurückgelesen; ein Paket wird in der Oberfläche mit dem echten Importer eingelesen; Regression in `ai-acceptance.test.mjs` |
| Auswertungen als PDF und Excel; Delegations-Export und Rückimport | TL | Excel-Berichte und Erfassungsdatei; kein PDF, kein Rückimport über den Assistenten |
| Vision-Screenshot zu geprüftem Feld-/Prozessentwurf | U | Bild-Anhang vorhanden, nicht mit einem echten Modell getestet |
| Security-, Privacy-, Prompt-Injection-, Secret-Leak-, Offline- und Fehlertests | TL | Eigenprüfung ohne Befund; Test, dass befolgte Anweisungen aus Projektdaten nichts schreiben; kein Test mit echtem Modell |
| Tests in CI mit simulierten Anbietern; echte Anbieter separat | TL | Tests vorhanden, lokal gelaufen; CI nur bei Tag; Foundry vom Eigentümer manuell genutzt |
| Handbuch, ADRs, Grenzen, Prüfberichte | TL | Hilfe, ADR 0024/0025, diese Tabelle |

Außerhalb der Definition of Done fehlen unter anderem: Internetrecherche mit Quellen, Anforderungs- und Annahmenmodell, Einfügen aus der Zwischenablage und Ziehen von Dateien, PDF im Paket.

### V3-Nachtrag (nach Issue 19)
Gebaut: Internetrecherche über Microsoft Foundry, Auswertung als PDF, Delegations-Rücklauf im Assistenten, Vorschläge für Feldtypen/Wertelisten/Muster/Formeln/Nummernkreise/Eingabegruppen/Board/Sprints, Seitenfeld, Modell je Aufgabe, Dateien ziehen oder einfügen, Google Vertex AI (Zugriffstoken).
Nicht mit echtem Anbieter geprüft: Internetrecherche, Modell je Aufgabe und Vertex AI.

### V3-Nachtrag 2
Ergänzt (Annahme des Umsetzers zur Priorität): externe MCP-Server mit `@` und Bestätigung; Verwaltungsaktionen mit Bestätigung; PDF-Bericht im Projektpaket; Fähigkeitsprüfung für Bilder und strukturierte Ausgaben; Token-Einsparung.
Weiterhin offen: Anforderungs- und Annahmenmodell mit versionierten Entwürfen; Rechercheergebnisse als Quellen im Projekt; Prüfstatus und Hash je Export; Import-, Merge-, Wert-, Layout- und Delegationsoperationen als eigene Werkzeuge (siehe `inventory.ts`, Status „geplant“); Abnahme AI-E2E-001 und Bilderkennung mit echtem Modell; CI läuft nur bei Versions-Tags.

### V3-Nachtrag 3
Generischer Entwurf (Prozess, hybrid, agil, Vorlage), Fristregeln, Anforderungsdialog, modularer Prompt, Prozessdokumentation. Stand je Anforderung und offene Teile: `docs/v3/nachweis.md`.

### V3-Nachtrag 4: Chat, offene Punkte, CI und Übernahme (08.12.2026)
Gebaut: runder Chat-Knopf; Seitenfeld ohne Einstellungen, in der Breite verstellbar, ab- und andockbar; Projekt als wählbarer Kontext; aufklappbare Statuszeile; Auswertung der Blockaden; Delegationsstatus; Exportnachweis mit Prüfsumme; Quellen im Projekt; Anforderungsdialog in der `.ptdb`; neue Felder und Bedingungen im Entwurf. Damit sind ältere Angaben oben überholt, die ein andockbares Seitenfeld, dynamische Werkzeugauswahl, Rechercheergebnisse als Quellen oder Prüfsummen je Export als fehlend nennen. Die Tabelle selbst wurde nicht neu bewertet.

CI-Prüfung: Workflow „Test packages“, [Lauf 48069613335](https://github.com/JoergBrors/ProzessTracking/actions/runs/48069613335), Commit `c84461e`, ohne Veröffentlichung.

| Runner | Unit-Tests | Oberflächentests | Paket |
|---|---|---|---|
| Windows x64 und arm64 (EXE, MSI, MSIX) | 342 bestanden, 1 übersprungen | 82 bestanden, 1 übersprungen | gebaut |
| macOS x64 und arm64 (DMG) | 336 bestanden, 7 übersprungen | 81 bestanden, 2 übersprungen | gebaut |

Nicht geprüft: Developer-ID-Signatur und Notarisierung, Upload in den Microsoft Store, visuelle Referenzvergleiche und der Test mit vollem Datenträger (beides nur im Tag-Workflow), Installation auf einem Anwendergerät. Version bleibt 2.0.0; es gibt weder Tag noch Release. Epic #19 bleibt offen.

**Version 3.0.0 (08.12.2026):** Der Eigentümer hat Tag und Veröffentlichung angeordnet. Veröffentlicht werden unsignierte Windows-Installer; macOS und Microsoft Store nicht.

**Version 3.0.1 (08.12.2026):** Datenschutz und Einwilligung (#22), Store-Medienpaket (#24). Der Eigentümer hat Tag und Veröffentlichung angeordnet; unsignierte Windows-Installer, keine Store-Einreichung.

**Version 3.0.2 (09.12.2026):** Datumseingabe per Tastatur mit Datumspicker, Versionsprüfung der Sicherungen im Seitenfenster (Vergleich, Datenvorschau, ZIP), Korrektur der Einführung (#27). Der visuelle Vergleich der CI meldet alle veralteten Referenzbilder (`expect.soft`) und nutzt neue, auf den CI-Runnern erzeugte Referenzen (Windows x64, macOS arm64). Die zwischenzeitlichen Tags v3.0.2 und v3.0.3 wurden gelöscht und nie veröffentlicht. Vorbereitet; Tag und Veröffentlichung nur nach Freigabe des Eigentümers.

**Version 3.1.0 (10.12.2026):** Objektverwaltung mit Papierkorb, neue Objekte per Delegation (ADR 0030), einstellbare Sicherung und Historie (ADR 0029). Tag `v3.1.0` auf Anordnung des Eigentümers; der Release ist ein **Entwurf** und nicht veröffentlicht, keine Store-Einreichung. CI ARM64 beim ersten Versuch mit einem Testfehler, beim zweiten erfolgreich, siehe `test-report.md`.

**Backup & Recovery Plus, Etappe P0 (10.12.2026, Epic #39, ADR 0029, nicht veröffentlicht):**

| Anforderung | Stand | Nachweis | Offen |
|---|---|---|---|
| QW-01 Sicherung beim Start | umgesetzt | `backup-plus.test.mjs` | Blockadezeit nicht gemessen |
| QW-02 Intervall | umgesetzt | `backup-plus.test.mjs` | Standby nur mit Testuhr geprüft |
| QW-03 nur bei Änderungen | umgesetzt | `backup-plus.test.mjs` | – |
| QW-04 Aufbewahrung | umgesetzt | `backup-plus`, `retention`, `service` | Vorschau nennt nur die Anzahl |
| QW-05 geschützte Sicherungen | umgesetzt | `backup-plus.test.mjs` | – |
| QW-06 Historie in Sicherungen | umgesetzt | `backup-plus.test.mjs` | Hinweis auf nicht rekonstruierbare Alteinträge nur in der Hilfe |
| QW-07 vollständige Werte | umgesetzt | `backup-plus`, `history` | Speicher- und Zeitbedarf bei langen Werten nicht gemessen |
| QW-14 ADR, Doku, Tests | umgesetzt | ADR 0029, Hilfe | Messungen in `v3/backup-abschlussbericht.md` |
| QW-08 Historiengröße | umgesetzt, Standard 5000 | `rollback.test.mjs`, Messung in ADR 0029 | Messszenarien mit 10000 Objekten nicht ausgeführt |
| QW-09 Historienansicht | umgesetzt | `rollback.test.mjs` (Seiten, Filter) | Blättern nur auf Regelebene geprüft |
| QW-10 Feld-Rollback | umgesetzt für eigene Eingaben | `rollback.test.mjs`, `history.spec.cjs` | – |
| QW-11 Sicherungsvorschau | umgesetzt | `rollback.test.mjs` | Vergleich nach Objekt-ID und Feldname, nicht nach UUID |
| QW-12 Komprimierung | nicht umgesetzt | – | Entscheidung des Eigentümers (10.12.2026) |
| QW-13 Status und Speicher | umgesetzt | `rollback.test.mjs` | Warnung nur in „Sicherungen“; voller Datenträger nicht geprüft |

## Delegation und Objektverwaltung (ADR 0030, 10.12.2026)

| Anforderung | Stand | Nachweis | Grenze |
| --- | --- | --- | --- |
| Neue und vorhandene Objekte per Excel delegieren und wiederholt zurücklesen | umgesetzt | `trash.test.mjs`, `delegation.test.mjs`, `objects.spec.cjs` | nur im ausgebenden Projekt; nicht mit Microsoft Excel selbst geprüft |
| Objekte löschen, Papierkorb, Schutz vor alten Dateien | umgesetzt | `trash.test.mjs`, `objects.spec.cjs` | siehe `v3/delegation-objektverwaltung.md` |
