# Release-Checkliste
Nichts wird automatisch veröffentlicht.

## Einmalig
- [x] Umgebung `release-signing` (05.12.2026): Pflicht-Freigabe durch den Eigentümer, kein Admin-Bypass, nur `main` und `v*`.
- [x] Variablen `APPLE_TEAM_ID`, `APPLE_SIGNING_IDENTITY`.
- [ ] Secrets setzen (selbst ausführen):
  Ausführlich: [macOS-Signierung](signing-macos.md).
  1. Schlüsselbundverwaltung → *Meine Zertifikate* → „Developer ID Application“ → Exportieren als `.p12` mit starkem
     Passwort, **außerhalb** des Repositorys.
  2. App Store Connect → *Benutzer und Zugriff* → *Integrationen* → Team-API-Key (`.p8`, Key ID, Issuer ID).
     Ein vorhandener Schlüssel aus mac-snip kann verwendet werden, wenn die Datei noch vorliegt.
  3. `scripts/release/set-github-secrets.sh /pfad/cert.p12 /pfad/AuthKey_XXXX.p8`
  4. Exportierte Dateien löschen oder sicher verwahren.
- [ ] Entscheidung zum Windows-Zertifikat.

## Release über GitHub
Nach dem Merge nach `main`: Tag `vX.Y.Z` pushen oder *Actions → Release (draft only) → Run workflow → draft*.
Der Signierjob wartet auf deine Freigabe (*Review deployments*). Ergebnis ist ein **Entwurf**; veröffentlicht wird von Hand.

Der Workflow baut unter Windows die Installer für x64 und ARM64 und prüft Start, Installation und Upgrade. Er **signiert Windows
nicht**: Dafür fehlen Zertifikat und ein Signierschritt in der geschützten Umgebung.

## Lokal (macOS)
```sh
npm run doctor && npm run signing-check
scripts/release/release-mac.sh arm64   # bzw. x64; lädt zur Notarisierung zu Apple hoch
```
## Vor Freigabe
- [ ] CI grün auf macOS und Windows, Prüfsummen vorhanden
- [ ] Installation, Start, Upgrade auf beiden Systemen von Hand
- [ ] Excel-Export in Microsoft Excel geöffnet
- [ ] VoiceOver und Narrator/NVDA geprüft
- [ ] Zielordner mit echtem OneDrive und in Excel geöffneter Datei geprüft
- [ ] Upgrade von RC1 unter Windows: Projekte nach dem Start vorhanden
- [ ] Signaturstatus in den Release-Notizen (Windows: unsigniert)
