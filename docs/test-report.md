# Testbericht 0.9.0-rc.6 (06.12.2026)
Der CI-Lauf zum Release-Commit steht in den Notizen des Release-Entwurfs. Zahlen unten aus lokalen Läufen unter
Windows 11 Pro x64; die CI führt dieselben Tests auf vier Zielen aus.

## Automatisch
| Bereich | Umfang |
|---|---|
| Unit (Domäne, Dienst) | 77 bestanden, unter Windows 1 übersprungen (POSIX) |
| Regression der PoC, End-to-End, axe | 52 bestanden, 1 übersprungen (visueller Vergleich nur in CI) |
| CI | Starttest, Datenübernahme, Installation, Upgrade, Deinstallation, Neuinstallation (Windows), Upgrade von RC3 (Windows x64), Wiederherstellung über Betriebssysteme |
| Voller Datenträger | **echtes** volles virtuelles Laufwerk: Windows x64 und macOS arm64 (`scripts/diskfull.mjs`) |

Neu abgedeckt: lange Objektlisten (250 Objekte), Demo D, frühere Sicherungsordner, Aufbewahrung, endgültiges Löschen, Demoprojekte und Zurücksetzen, Hilfe,
Suche, F1, alle Hilfebilder, Erklärzeichen mit Maus und Tastatur, Einführung, Projekterklärungen, Delegation und
Rückimport, `session-end`-Behandlung, axe für Hilfe, Einführung und Erklärungen (hell, dunkel), 200 % Zoom.

## Von mir unter Windows zusätzlich ausgeführt
- Delegationsdatei in **Microsoft Excel 16**: Blätter geschützt, Ursprungsblatt versteckt, gesperrte Zelle lehnt
  Eingabe ab, Auswahlliste vorhanden; in Excel gespeichert und in der App zurückgelesen (2 übernommen, 2 abgewiesen).
- Hilfebilder einzeln angesehen (Stichprobe), Handbuch-HTML geprüft. **PDF-Seitenlayout nicht angesehen.**
- Zweimaliges Paketieren: 74 Dateien der entpackten App, 0 Unterschiede (gleicher Rechner; Installer nicht verglichen).

## Beim Testen gefunden und behoben
| Befund | Gefunden durch |
|---|---|
| Voller Datenträger wurde als Berechtigungsproblem gemeldet | echtes volles Laufwerk in der CI |
| Später Ansichtswechsel nahm dem Suchfeld den Fokus | End-to-End unter Last |
| Demo B zeigte als Objektname überall die Straße | Sichtprüfung der Hilfebilder |
| Wiederholte Erklärzeichen überluden die Prozessvorlage | Sichtprüfung |
| Zwei Tests wechselten die Ansicht, bevor die App fertig war | CI-Aufzeichnung, lokal 1 von 16 reproduziert |

## Instabilität
Die beiden Testfehler oben waren Wartefehler im Test; nach der Korrektur 48 Wiederholungen ohne Fehler. Ein einzelner
Fehlschlag des Ordner-Tests auf dem ersten Lauf ist damit erklärt, aber nicht eigens nachgestellt.

## Abhängigkeiten
`npm audit --omit=dev`: 0. Build-Werkzeuge: 11 mittlere, 0 hohe (unverändert, `glob`/`minimatch` unter electron-builder).

## Windows-Abmelden
Behandelt wird `session-end`; getestet ist nur der Aufruf des Handlers. Ob Windows bei echtem Abmelden genug Zeit
lässt, ist offen. Die Daten selbst sind sofort in der Datenbank gespeichert.

## Nicht ausgeführt
Echtes OneDrive, VoiceOver, Narrator/NVDA, echtes Kontrastdesign, mehrere Monitore, Intune/FSLogix/AVD, Intel-Mac,
Excel für Mac oder Web mit Delegationsdateien, Test durch Anwender, Signierung (zurückgestellt).

## Nachtrag Version 3.0.2 (09.12.2026, Windows 11 Pro x64, lokal)
Unit 353 bestanden, 1 übersprungen. End-to-End und axe 83 bestanden. Neu abgedeckt: Datum per Tastatur (`typedDate`),
Vergleich, Datenvorschau und ZIP einer Sicherung, Einführung Schritt 2 nach 3. **Nicht geprüft:** Datumspicker, ZIP-Export
und Daten-Overlay von Hand in der laufenden App; PDF-Seitenlayout des Handbuchs; CI-Läufe.

## Nachtrag Version 3.1.0 (10.12.2026)
Lokal (Windows 11 Pro x64): `npm test` mit 389 Unit-Tests bestanden, 1 übersprungen; 85 End-to-End bestanden, 1 übersprungen.
Eine offene Delegationsdatei wurde in Microsoft Excel geöffnet: Blattschutz aktiv, Zeilen unterhalb der Daten beschreibbar.

CI zum Tag `v3.1.0` (Läufe vom 10.12.2026):
- Release (draft only): x64 und ARM64 erfolgreich, Entwurf mit beiden Installern und Prüfsummen angelegt.
- Microsoft Store: Pakete x64 und ARM64 erfolgreich; nichts hochgeladen (`STORE_PUBLISH_ENABLED=false`).
- CI x64: erfolgreich. **CI ARM64: fehlgeschlagen**, 84 End-to-End bestanden, 1 Fehler: `help.spec.cjs` „Abhängigkeiten sichtbar“ –
  nach „Demo B anlegen“ stand nach 5 s noch „Beispiele & Vorlagen“ da. Dieselbe Suite lief auf ARM64 beim selben Commit in den
  Läufen Release und Store durch. Vermutlich ein Zeitproblem des Runners; nicht nachgestellt.
- CI ARM64, zweiter Versuch (nur dieser Job neu gestartet): erfolgreich, einschließlich `npm test`, Paketbau, Smoke-, Migrations-
  sowie Installations- und Upgrade-Test.

**Nicht geprüft:** Installation und Upgrade von Hand, ausgefüllte Delegationsdatei aus Excel zurück in die App von Hand, macOS.
