# Release-Checkliste
Nichts wird automatisch veröffentlicht.

## Einmalig
- [ ] GitHub-Umgebung `release-signing` mit Pflicht-Reviewer anlegen, **bevor** der Signier-Workflow läuft.
- [ ] Umgebungs-Secrets `DEVELOPER_ID_CERT_P12_BASE64`, `DEVELOPER_ID_CERT_PASSWORD`, `NOTARY_KEY_P8_BASE64`,
      `NOTARY_KEY_ID`, `NOTARY_ISSUER_ID`; Variable `APPLE_TEAM_ID`.
- [ ] App-Icon; Entscheidung zum Windows-Zertifikat.

## Lokal (macOS)
```sh
npm run doctor && npm run signing-check
scripts/release/package-mac.sh signed arm64
scripts/release/notarize.sh build.noindex/mac-arm64/ProzessTracking.app   # lädt zu Apple hoch
# DMG aus der gestapelten App neu bauen, signieren, notarisieren (Ablauf wie release-signing.yml)
scripts/release/verify.sh build.noindex/mac-arm64/ProzessTracking.app
```
## Vor Freigabe
- [ ] CI grün auf macOS und Windows, Prüfsummen vorhanden
- [ ] Installation, Start, Upgrade auf beiden Systemen von Hand
- [ ] Excel-Export in Microsoft Excel geöffnet
- [ ] VoiceOver und Narrator/NVDA geprüft
- [ ] Signaturstatus in den Release-Notizen (Windows: unsigniert)
