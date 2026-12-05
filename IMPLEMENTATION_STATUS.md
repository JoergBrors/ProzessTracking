# Implementierungsstatus
Stand 05.12.2026 · Branch `feature/desktop-app` (PR #4, nicht gemergt) · Version 0.9.0 RC2

Details: [Soll-Ist](docs/soll-ist.md) · [Testbericht](docs/test-report.md)

## Seit RC1
- App bleibt nach abgebrochenem Beenden bedienbar.
- Zielordner: vorheriger Satz wird gesichert, geprüft und wiederhergestellt; neuerer Stand wird nicht überschrieben.
- Geöffnete alte Sicherungen lassen neue Sicherungen nicht mehr scheitern.
- Windows: Daten in `%LOCALAPPDATA%\ProzessTracking`, Übernahme aus `%APPDATA%\prozesstracking`.
- Verständliche Meldungen bei gesperrten Dateien, fehlenden Rechten und vollem Datenträger.
- Release-Workflow prüft Windows-Installer (Start, Installation, Upgrade).

## Offen
| Punkt | Braucht |
|---|---|
| macOS-DMGs für RC2, signiert und notarisiert | Mac mit Developer ID |
| Windows-ARM64-Installer (stille Installation läuft ins Zeitlimit, nichts installiert) | ARM64-Gerät zur Analyse |
| Windows-Signierung | Zertifikat und Signierschritt in geschützter Umgebung |
| Secrets in `release-signing`, erster Lauf des Release-Workflows | Eigentümer, Merge |
| Echtes OneDrive, Screenreader, Anwender-Abnahme | manuelle Prüfung |
| 12 npm-Meldungen in Build-Werkzeugen | electron-builder mit `tar` 8 |
| Windows-Standardmenüs teils englisch | Umsetzung |
| Keine Abschlusssicherung beim Abmelden unter Windows | Umsetzung (`session-end`) |
