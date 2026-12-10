# Backup & Recovery Plus – Abschlussbericht (10.12.2026)

Auftrag: `backup.md` · Epic #39 · Entscheidung: `../adr/0029-backup-recovery-plus.md`

Stand dieses Berichts: vor der Version 3.1.0. **Nachtrag:** Die angekündigte Änderung (ADR 0030) ist umgesetzt; beides ist
in Version 3.1.0 enthalten (Tag gesetzt, Release als Entwurf).

## Stand
| | |
|---|---|
| Ausgangscommit | `b80f100` |
| Zielcommit der Entwicklung | `86688e6` (`main`) |
| Pull Requests | #40 (P0), #41 (P1), beide gemergt; dieser Bericht in einem eigenen PR |
| Branches | `feature/backup-recovery-plus`, `feature/backup-recovery-p1` |
| Dateien | `git diff --stat b80f100..86688e6` |
| Datenbankmigration | keine; Schema unverändert, neue Angaben in `meta` und optional im Manifest |

## Entscheidungen des Eigentümers
- Die Projektsicherung spätestens 60 s nach einer Änderung bleibt; das Intervall kommt hinzu.
- Gestaffelte Aufbewahrung für aktive Projekte; archivierte und gelöschte behalten die bisherige Reserve.
- QW-12 (Komprimierung) wird nicht umgesetzt.

## Nachverfolgung
| Anforderung | Status | Wichtigste Dateien | Nachweis | Einschränkung |
|---|---|---|---|---|
| QW-01 Start-Sicherung | umgesetzt | `app-service.ts` (`startup`), `main.ts` | `backup-plus.test.mjs` | blockiert bei großen Projekten kurz, siehe Messung |
| QW-02 Intervall | umgesetzt | `app-service.ts` (`tick`) | `backup-plus` | Standby nur mit Testuhr |
| QW-03 nur bei Änderungen | umgesetzt | `repository.ts` (`fingerprint`) | `backup-plus` | – |
| QW-04 Aufbewahrung | umgesetzt | `domain/backup-policy.ts`, `backup.ts` | `backup-plus`, `retention`, `service` | Vorschau nennt nur die Anzahl |
| QW-05 geschützte Sicherungen | umgesetzt | `backup.ts` (`protectSet`) | `backup-plus` | geschützte Stände sammeln sich an |
| QW-06 Historie in Sicherungen | umgesetzt | `ptdb.ts`, `app-service.ts` | `backup-plus` | – |
| QW-07 volle Werte | umgesetzt | `domain/v2/history.ts` | `backup-plus`, `history` | gekürzte Alteinträge bleiben gekürzt |
| QW-08 Historiengröße | umgesetzt, Standard 5000 | `domain/v2/history.ts` | `rollback.test.mjs` | siehe Messung |
| QW-09 Historienansicht | umgesetzt | `view-history.ts`, `history-view.ts` | `rollback`, `history.spec.cjs` | bei 10 000 Objekten 1–2 s je Seite |
| QW-10 Feld-Rollback | umgesetzt für eigene Eingaben | `app-service.ts`, `history-view.ts` | `rollback`, `history.spec.cjs` | siehe Grenzen |
| QW-11 Sicherungsvorschau | umgesetzt | `app-service.ts` (`preview`), `view-system.ts` | `rollback` | Zuordnung nach Objekt-ID und Feldname |
| QW-12 Komprimierung | **nicht umgesetzt** | – | – | Entscheidung des Eigentümers |
| QW-13 Status und Speicher | umgesetzt | `app-service.ts` (`backupStatus`) | `rollback` | Warnung nur in „Sicherungen“ |
| QW-14 ADR, Doku, Tests | umgesetzt | ADR 0029, Hilfe, Datenschutztext | `help.test`, `help.spec` | – |

## Ersetztes und neue Standardwerte
Die Zeitgeber „5 s Start-Flush“ und „alle 10 Minuten Flush“ sind durch `startup()` und eine Minutenuhr `tick()` ersetzt.
Standard: Start und Ende an, Projektwechsel **aus**, Intervall 60 Minuten nur bei Änderungen, Aufbewahrung
24 h / 7 Tage / 4 Wochen / 12 Monate, manuelle Stände geschützt, 5000 Historieneinträge, Warnung ab 2 GB.

## Grenzen des Zurücksetzens
Nur Werte, die ab dieser Version in der App eingegeben wurden, ohne spätere Änderung derselben Zelle. Keine Kennungen,
Nummern, berechneten Felder oder Werte aus Dateien. Nach „Fehlende Projekte wiederherstellen“ nicht für ältere
Einträge. Keine Objekt- oder Projektstände zu einer Revision.

## Tests
`npm test` unter Windows auf `86688e6`: 378 Unit-Tests, 377 bestanden, 1 übersprungen; Playwright 84 bestanden,
1 übersprungen. `recovery.test.mjs` und `retention.test.mjs` sind unverändert.

## Messungen
`node scripts/perf-backup.mjs`, ein Lauf je Stand auf dem Entwicklungsrechner (Windows 11, Node 24, ohne Oberfläche),
erfundene Daten. Einzelläufe: Unterschiede von einigen Prozent bis etwa einem Drittel sind nicht belastbar.

| Szenario (Objekte/Felder) | Stand | Historie | Datenbank | Eingabe | Projektsicherung | Vollbackup | längste Blockade | Historienansicht |
|---|---|---:|---:|---:|---:|---:|---:|---:|
| klein 100/30 | vorher | 2000 | 5,8 MB | 14 ms | 65 ms | 28 ms | 17 ms | 3 ms |
| | neu | 2000 | 5,8 MB | 11 ms | 66 ms | 30 ms | 18 ms | 11 ms |
| mittel 1000/50 | vorher | 2000 | 26 MB | 77 ms | 517 ms | 128 ms | 89 ms | 3 ms |
| | neu | 5000 | 26 MB | 102 ms | 608 ms | 177 ms | 121 ms | 84 ms |
| groß 10 000/50 | vorher | 2000 | 245 MB | 1017 ms | 6,2 s | 1,3 s | 818 ms | 4 ms |
| | neu | 10 000 | 248 MB | 1339 ms | 8,8 s | 2,5 s | 997 ms | 2,0 s |
| Stress 10 000/50 | vorher | 2000 | 247 MB | 929 ms | 5,9 s | 1,3 s | 895 ms | 2 ms |
| | neu | 20 000 | 250 MB | 1048 ms | 6,7 s | 1,3 s | 890 ms | 1,2 s |
| lange Texte 1000/50 | vorher | 2000 | 71 MB | 197 ms | 512 ms | 277 ms | 150 ms | 21 ms |
| | neu | 5000 | 95 MB | 384 ms | 640 ms | 517 ms | 222 ms | 127 ms |

„vorher“ ist `b80f100`; es hält höchstens 2000 Einträge, die Ansicht liest dort ohne Prüfung je Eintrag.

**Bewertung.** Bei 10 000 Objekten dauert eine Eingabe schon vor dem Umbau rund 1 s, und eine Sicherung blockiert den
Dienst bis knapp 1 s. Beides ist nicht neu, wird aber durch Start- und Intervall-Sicherung nicht besser. Neu ist, dass
die Historienansicht dort 1–2 s braucht, weil sie für die Wiederherstellbarkeit das ganze Projekt liest.

## Bilder
- Einstellungen: `src/renderer/help/backup-policy.png`
- Sicherungsansicht: `src/renderer/help/restore.png`, `history.png`
- Rollback-Vorschau:

![Vorschau beim Zurücksetzen eines Werts](bilder/rollback-vorschau.png)

## Nicht geprüft
macOS, voller Datenträger, echter Standby, Installation auf einem Anwendergerät, visuelle Referenzbilder (entstehen nur
in der CI).

## Risiken und Hinweise vor der Veröffentlichung
- Daten gelöschter Projekte bleiben in Vollbackups bis zu 12 Monate, geschützte länger.
- Eine weitergegebene `.ptdb` enthält frühere Werte; Datenschutzerklärung ergänzt, ihr Datum nicht geändert.
- `npm run release:check`: neue Version und neue Referenzbilder nötig.

## Rückfall
Die Version 3.0.2 öffnet die Datenbank weiterhin (Schema unverändert) und liest neue Sicherungen. Sie wendet wieder die
Fünf-Tage-Rotation an und entfernt dabei auch geschützte Stände; vor einem Rückfall wichtige Sicherungen kopieren.
Außerdem kürzt sie die Historie beim nächsten Schreiben auf 2000 Einträge.

## Empfehlungen für eine Time Machine
Historie in eine eigene Tabelle mit Objekt- und Feld-UUID je Eintrag, jede Wertänderung (auch Sammeländerungen) einzeln
erfassen, Identitäten beim Wiederherstellen erhalten, Sicherungen aus dem Dienstprozess in einen Worker verlegen.
