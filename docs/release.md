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

## Vor dem Tag: Vorbereitung mit dem Tag p<Version>
Die visuellen Referenzbilder (`tests/visual/`) entstehen nur auf den CI-Runnern, nie lokal. Der Tag `v<Version>` darf erst gesetzt werden, wenn sie zu den Quellen passen.

1. Version in `package.json` per PR auf `main` bringen (Release-PR).  
2. `git tag p3.0.2 && git push origin p3.0.2` (Beispiel). Der Tag `p<Version>` startet den Workflow *Prepare release*. Er prüft, dass Tag, `package.json` und `main` zusammenpassen und `v<Version>` noch nicht existiert, und macht dann:
   - Referenzbilder auf Windows x64 (macOS arm64 nur mit Schalter, siehe unten), danach ein zweiter Lauf zur Stabilitätsprüfung;
   - das Store-Medienpaket (wie beim Tag `v*`, ohne Anhang an einen Release);
   - einen **Pull Request** mit neuen Bildern und Stempel, nur wenn sich etwas geändert hat.
   Er setzt keinen `v*`-Tag, erzeugt keinen Release, spricht nicht mit dem Store, nutzt keine Secrets und merged nichts.
3. Bilder im PR ansehen (*Files changed*) und mergen. Der Stempel gilt nur für den Stand der Quellen.
4. `npm run release:check` auf `main` (Referenzbilder aktuell, Tag frei, Arbeitsbaum sauber, Branch `main`), bei „Bereit“ den Tag `v<Version>` pushen. Die CI prüft denselben Stempel als ersten Schritt und bricht sonst sofort ab. Der Tag `p<Version>` kann danach gelöscht werden.

Einmalig nötig: *Settings → Actions → General → Allow GitHub Actions to create and approve pull requests*. Der Workflow lässt sich auch von Hand starten (*Actions → Prepare release → Run workflow*); die Version kommt dann aus `package.json`.
Stand 10.12.2026: Die Einstellung ist nicht gesetzt. Der Workflow pusht dann den Branch `baselines/v<Version>-<Lauf>` und scheitert am
Anlegen des Pull Requests; ihn von Hand aus diesem Branch öffnen.
Der Stempel je Plattform (`tests/visual/BASELINE.win32.json`, `BASELINE.darwin.json`) enthält einen Hash der Quellen, die die verglichenen Ansichten bestimmen (Oberfläche ohne Hilfetexte und Hilfebilder, Demodaten, der vergleichende Test `features.spec.cjs`). Jede Änderung daran macht ihn ungültig.

### macOS nur auf Wunsch (Schalter `BUILD_MACOS`)
macOS-Läufe (CI, *Prepare release*, macOS-Build, Signierung und Notarisierung in `release.yml`) laufen nur, wenn du es willst:
- dauerhaft: Repository-Variable `BUILD_MACOS` = `true` (*Settings → Secrets and variables → Actions → Variables*);
- einmalig: beim manuellen Start von *Prepare release* oder *Release (draft only)* das Feld `macos` ankreuzen.
Ohne Schalter entstehen nur Windows-Bilder und Windows-Stempel; die macOS-Bilder und ihr Stempel bleiben unverändert (und veralten, sobald sich die Oberfläche ändert). `npm run release:check` verlangt dann nur den Windows-Stempel (`BUILD_MACOS=false npm run release:check` erzwingt das lokal; ohne Angabe liest das Skript die Variable über `gh` und verlangt im Zweifel beide). Ohne macOS gibt es keinen macOS-Installer, keine Notarisierung und keinen macOS-Test der Wiederherstellung.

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

## Testpakete auf Abruf (ohne Store)
Workflow `.github/workflows/test-packages.yml` („Test packages (manual, no Store)“), nur manueller Start (Actions → Run workflow). Beim Start wird gefragt:
- **target:** `windows-exe` (NSIS), `windows-msi`, `windows-msix` (unsigniertes Testpaket), `windows-all`, `macos-dmg` (ad hoc signiert, nicht notarisiert) oder `all`
- **arch:** `x64`, `arm64` oder `both`
- **run_tests:** vorher `npm test` ausführen (Standard: nein)
- **publish:** die Pakete als öffentliches Pre-Release veröffentlichen (Standard: nein)

Die Pakete liegen 14 Tage als Artefakt am Lauf, mit `SHA256SUMS.txt`. Mit `publish` legt ein letzter Job nach erfolgreichem Bau aller gewählten Pakete das Pre-Release `testbuild-run<Nummer>` an (für alle sichtbar und herunterladbar, nie „latest“, kein `v*`-Tag); nur dieser Job darf schreiben. Der Workflow nutzt keine Umgebung, keine Secrets und keine Store-Skripte und löst kein Store-Deployment aus (`STORE_PUBLISH_ENABLED` hat hier keine Wirkung). Der Test `tests/unit/test-packages-workflow.test.mjs` sichert das zu. Signierte oder notarisierte Pakete entstehen weiterhin nur über `release.yml`.
