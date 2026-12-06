# ADR 0015 – Paketierung, Signierung, Release
Status: angenommen · 05.12.2026 · Referenz: `JoergBrors/mac-snip`

## Entscheidung
- electron-builder (26.18.0): DMG für arm64 und x64 getrennt, NSIS-Installer für Windows x64; ARM64 erst nach Test.
- Bundle-ID `app.prozesstracking.ProzessTracking`, Debug mit Suffix `.debug` und eigenem Datenverzeichnis.
- Ausgabe nach `build.noindex/`.
- Apple-Team wie `mac-snip` (5QH4WD6887). Auf dem Entwicklungs-Mac sind „Apple Development“ und
  „Developer ID Application“ gültig (05.12.2026). Ob Notarisierungszugang vorliegt, ist nicht geprüft.
- Hardened Runtime; Entitlements nur `com.apple.security.cs.allow-jit`, weitere nur mit belegtem Bedarf.
  Die Kamera-Berechtigung aus `mac-snip` wird nicht übernommen.
- Zuerst App, dann DMG notarisieren und stapeln; `doctor`, `signing-check`, `verify-release` als Skripte.
- CI: Bauen und Testen ohne Geheimnisse auf nativen macOS- und Windows-Runnern; Signieren in einem eigenen Job
  in der geschützten Umgebung `release-signing`; Actions auf Commit-SHA gepinnt; SHA-256 je Artefakt.
- Ergebnis eines Tags ist zunächst ein **Entwurf**. Anders als bei `mac-snip` keine automatische Veröffentlichung
  (Vorgabe aus Issue #3). Kein Homebrew ohne separate Freigabe.

## Windows
Kein Signaturzertifikat bekannt. Installer werden als **unsigniert** gekennzeichnet; SmartScreen warnt.
x64 und ARM64 je Benutzer ohne Administratorrechte. Nur im ARM64-Installer ersetzt `build-resources/installer.nsh`
die PowerShell-Prüfung auf eine laufende App durch `tasklist`, weil die Prüfung dort nicht zurückkehrte.

## Abhängigkeiten
`overrides.tar = 8.1.3` behebt die hohe Meldung in den Build-Werkzeugen. Entfällt, sobald electron-builder selbst
`tar` 8 verlangt.

## Offen (Eigentümer)
Umgebung `release-signing` samt Secrets in diesem Repository anlegen; Windows-Zertifikat entscheiden;
Bundle-ID bestätigen.

Bundle-ID bestätigt am 05.12.2026.
