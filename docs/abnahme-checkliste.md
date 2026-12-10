# Checkliste für den Eigentümer
Nur diese Punkte brauchen deinen Mac, deine Zertifikate, dein OneDrive-Konto, besondere Hardware oder eine Sichtprüfung.
Ausschließlich fiktive Daten verwenden.

## Mac
- [ ] DMGs arm64 und x64 aus dem Release-Commit signieren und notarisieren ([Anleitung](signing-macos.md))
- [ ] Installation, Start, Upgrade von RC1 mit vorhandenen Projekten
- [ ] VoiceOver: alle sieben Bereiche, Fehlermeldungen und Statusansagen
- [ ] Start auf einem Intel-Mac

## Windows
- [ ] Upgrade von RC1: alle Projekte und Sicherungsstände vorhanden; Daten unter `%LOCALAPPDATA%\ProzessTracking`
- [ ] Narrator oder NVDA
- [ ] Kontrastdesign in den Windows-Einstellungen aktivieren und alle Ansichten ansehen
- [ ] 150 % / 200 % Skalierung; Fenster zwischen zwei Monitoren mit unterschiedlicher Skalierung verschieben
- [ ] Abmelden mit offener App, danach Sicherungsstand prüfen
- [ ] Realistische, anonymisierte NE4-Excel-Liste importieren, bearbeiten, exportieren, in Excel öffnen

## Hilfe und Delegation
- [ ] Eine Kollegin ohne Vorwissen bearbeitet die Einführung; unklare Texte notieren
- [ ] Hilfekapitel und Handbuch-PDF fachlich gegenlesen
- [ ] Delegationsdatei an einem zweiten Rechner (auch Excel für Mac / Web) ausfüllen und zurücklesen

## Version 3.1.0
- [ ] Upgrade von 3.0.2: Projekte und offene Delegationen vorhanden
- [ ] Offene Delegationsdatei in Excel ausfüllen, Zeilen aus anderer Tabelle einfügen, zurücklesen, erneut zurücklesen
- [ ] Objekte löschen, aus dem Papierkorb wiederherstellen, endgültig löschen

## OneDrive
- [ ] Zielordner einrichten, mehrere Änderungen, Versionshistorie im Web ansehen
- [ ] Projekt umbenennen: Dateinamen und Historie bleiben
- [ ] `.xlsx` in Excel öffnen und in der App ändern: Meldung erscheint, nach dem Schließen wird geschrieben
- [ ] Offline ändern, wieder online gehen: keine Konfliktkopien, Satz vollständig
- [ ] Zweites Gerät mit demselben Ordner: Konfliktverhalten ansehen

## Nur falls eingesetzt
- [ ] Intune-Paket, FSLogix, AVD, AppLocker/WDAC ([Hinweise](windows-deployment.md))

## Entscheidungen und Freigaben
- [ ] Secrets in `release-signing` setzen
- [ ] Windows-Zertifikat beschaffen oder bewusst unsigniert verteilen
- [ ] PR #4 prüfen und mergen
- [ ] Release veröffentlichen
