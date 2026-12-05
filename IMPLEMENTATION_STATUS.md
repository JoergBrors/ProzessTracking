# Implementierungsstatus
Stand 06.12.2026 · Branch `feature/desktop-app` (PR #4, nicht gemergt) · Version 0.9.0-rc.3

[Soll-Ist zu Issue #3](docs/soll-ist.md) · [Testbericht](docs/test-report.md) · [Checkliste](docs/abnahme-checkliste.md)

## Seit RC2
- Wiederherstellen aus dem Vollbackup ist wiederholbar und behält Projekt-IDs.
- Zielordner behält Dateinamen nach Umbenennen.
- Rotation und Export fassen keine fremden oder veränderten Dateien an.
- App-Version in `.ptdb`.
- Windows ARM64 installierbar und in der CI geprüft.
- Deutsche Menüs, Kontrastdesign, Sicherung beim Abmelden, klarere Datenbankmeldungen.
- `tar` 8.1.3; Release-Workflow verarbeitet Vorabversionen und baut ARM64.

## Offen
| Punkt | Braucht |
|---|---|
| macOS-DMGs signiert und notarisiert | Mac des Eigentümers |
| Secrets, erster Lauf des Release-Workflows | Eigentümer, Merge |
| Windows-Signierung (Zertifikat und Signierschritt) | Eigentümer |
| OneDrive, Screenreader, Anwender-Abnahme | manuelle Prüfung |
| Intune, FSLogix, AVD, mehrere Monitore | Testumgebung |
| 11 mittlere npm-Meldungen in Build-Werkzeugen | neuere electron-builder-Version |
