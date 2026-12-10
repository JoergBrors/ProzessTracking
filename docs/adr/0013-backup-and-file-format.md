# ADR 0013 – Sicherung und Dateiformat `.ptdb`
Status: angenommen · 05.12.2026 · Zeitpunkte und Aufbewahrung aktiver Projekte ersetzt durch ADR 0029

## Format
`.ptdb` ist eine SQLite-Datei mit genau einem Projekt, `application_id` zur Erkennung, `user_version` als
Schemaversion und einer Tabelle `meta` (Projekt-UUID, Revision, Herkunft, Zeitpunkt, App-Version).
Die App-Version gibt es seit 0.9.0-rc.3; Dateien ohne diese Zeile bleiben gültig.
Erzeugt durch Aufbau einer **neuen** Datei aus einer Lesetransaktion, nie durch Kopieren der aktiven Datei.
Das Vollbackup nutzt die Online-Backup-API und enthält Einstellungen ohne Geheimnisse.

## Konsistentes Paar
1. In einer Lesetransaktion Projekt und Revision lesen; `.ptdb` und `.xlsx` daraus erzeugen.
2. In temporäre Dateien schreiben, `fsync`, prüfen (`.ptdb` vollständig wieder einlesen, XLSX byteweise vergleichen).
3. Je Datei atomar umbenennen.
4. Zuletzt das Manifest (Revision, SHA-256) atomar schreiben. Ohne passendes Manifest ist ein Satz ungültig.

Mehrere Umbenennungen sind zusammen nicht atomar. Deshalb bekommen Tagesstände eigene, neue Dateinamen; der
vorherige Satz bleibt unberührt. Beim OneDrive-Ziel mit stabilen Namen entscheidet das Manifest über die Gültigkeit.
Vor dem Ersetzen wird dort der gültige Satz als `.bak` kopiert und bei Fehlern zurückgespielt, nach einem Abbruch
beim nächsten Lauf. Regeln dafür:
- Zurückgespielt wird nur, wenn jede Datei des alten Satzes mit passender Prüfsumme als Kopie oder Original vorliegt.
- `.bak`-Dateien werden erst entfernt, wenn ein vollständiger Satz am Platz ist; sonst bleiben sie liegen.
- Ist eine Datei nicht lesbar, wird nichts ersetzt.
- Ein neuerer Stand (höhere Revision) im Zielordner wird nicht überschrieben.
- Ein bereits unvollständiger Satz (z. B. halb synchronisiert) hat keinen schützbaren Stand und wird neu geschrieben.

Im Zielordner behält ein Projekt seine ersten Dateinamen, auch nach dem Umbenennen (Versionshistorie). Die
Wiederherstellung fehlender Projekte aus dem Vollbackup behält die Projekt-ID und ist damit wiederholbar.

Die Rotation benennt ein abgelaufenes Manifest zuerst in `.expired.json` um; gesperrte Dateien
werden später entfernt und lassen die neue Sicherung nicht scheitern. Gelöscht wird eine Datei nur, solange ihr
Hash noch zum Manifest passt.

## Zeitpunkte und Aufbewahrung
Spätestens 60 s nach der ersten ungesicherten Änderung (fortlaufende Eingaben verschieben nicht endlos), bei
Projektwechsel, beim regulären Beenden, und ein Tagesstand. Behalten werden heute und die vier vorherigen
Kalendertage in lokaler Zeit. Rotation nur nach Erfolg; gelöscht wird nur, was in einem eigenen Manifest steht
und dessen Hash passt. Die letzte gültige Sicherung bleibt immer.

## Aufbewahrung (seit 0.9.0-rc.5)
| Projekt | Regel |
|---|---|
| aktiv | gültige Stände von heute und den vier Vortagen; Rotation nach erfolgreicher Sicherung |
| archiviert | dieselbe Frist, auch ohne neue Sicherung (beim Start und alle 10 Minuten); die neueste gültige bleibt |
| gelöscht | wie archiviert; die letzte gültige bleibt als **Sicherheitsreserve** und ist so gekennzeichnet |

Bereinigt wird nur im aktuellen Sicherungsordner und nur bei Projekten, deren Archivierung oder Löschung diese
Installation selbst kennt. Projekte anderer Rechner und vor rc.4 gelöschte Projekte bleiben unangetastet.

**Endgültig löschen** (nur gelöschte Projekte, nach Bestätigung mit Datenschutzhinweis) entfernt die eigenen,
unveränderten Dateien im aktuellen Ordner und im Zielordner, auf Wunsch auch in früheren Ordnern. Nicht erfasst:
Vollbackups (bis zur Rotation), Exporte, weitergegebene Dateien, Versionen in OneDrive. Die Datenbank überschreibt
gelöschte Zeilen (`secure_delete`). Abwägung: Die Reserve schützt vor Fehlbedienung, hält aber personenbezogene
Daten länger; wer das nicht will, löscht endgültig.

## Frühere Sicherungsordner
Jeder Ordnerwechsel wird gemerkt. Frühere Ordner werden nur gelesen, im Wiederherstellungsdialog mit Ort und Zustand
(erreichbar, nicht erreichbar, beschädigt) gezeigt, identische Stände einmal. Ordner lassen sich hinzufügen und aus
der Liste entfernen, ohne Dateien zu löschen. Vor der Wiederherstellung werden Prüfsumme, Projekt-ID und Revision
gegen das Manifest geprüft.

## OneDrive
Nur ein vom Benutzer gewählter Ordner als zweites Ziel mit lokaler Zwischenablage und Wiederholung.
Angezeigt wird „in Ordner geschrieben“, nie „synchronisiert“. Die aktive Datenbank liegt nie dort.

## Wiederherstellung und Import
Fremde Dateien sind nicht vertrauenswürdig: private Kopie in ein temporäres Verzeichnis (beschreibbar wegen WAL-Vollbackups, Schreiben verbietet der Authorizer),
`defensive`, Authorizer auf Lesen bekannter Tabellen, `trusted_schema=OFF`, Größenlimit, Schema genau prüfen
(keine Trigger oder Views), danach Werte durch die Domänenvalidierung in die eigene Datenbank schreiben.
Standard ist eine unabhängige Kopie mit neuer UUID. Ersetzen nur nach Bestätigung und vorheriger Sicherung.
Neuere Versionen werden abgelehnt. Keine Zusammenführung.

## Grenzen
Dateien sind unverschlüsselt. Bei geschlossener App entstehen keine Sicherungen.
