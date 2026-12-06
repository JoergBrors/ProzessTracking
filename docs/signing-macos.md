# macOS-Signierung mit dem Developer-ID-Zertifikat aus mac-snip
Dasselbe Apple-Team (`5QH4WD6887`) und dasselbe Zertifikat „Developer ID Application“ können verwendet werden.
Eigene Bundle-ID `app.prozesstracking.ProzessTracking`, nur das Entitlement `allow-jit`. An `mac-snip` und
`homebrew-tap` wird nichts geändert. Nie `.p12`, `.p8` oder Passwörter ins Repository legen.

## Lokal bauen (auf dem Mac, auf dem mac-snip signiert wird)
Voraussetzung: Zertifikat samt privatem Schlüssel im Schlüsselbund und das Notar-Profil `AC_NOTARY` (derselbe Name
wie in mac-snip). Fehlt das Profil, einmalig selbst ausführen; es fragt nach einem app-spezifischen Passwort:
```sh
xcrun notarytool store-credentials "AC_NOTARY" --apple-id "<Apple-ID>" --team-id "5QH4WD6887"
```
Dann:
```sh
git checkout <Commit des Release-Entwurfs> && npm ci
npm run doctor && npm run signing-check
scripts/release/release-mac.sh arm64
mkdir -p ../release && cp build.noindex/*.dmg build.noindex/*.sha256 ../release/   # der nächste Lauf löscht build.noindex
scripts/release/release-mac.sh x64
cp build.noindex/*.dmg build.noindex/*.sha256 ../release/
```
Anschließend die DMGs an den Entwurf hängen und ihre Zeilen in `SHA256SUMS.txt` ergänzen:
```sh
gh release download <Tag> -p SHA256SUMS.txt -D ../release
cat ../release/*.sha256 >> ../release/SHA256SUMS.txt
gh release upload <Tag> ../release/*.dmg ../release/SHA256SUMS.txt --clobber
```

## Über GitHub Actions
Secrets aus mac-snip lassen sich **nicht** auslesen oder übernehmen. Sie müssen in diesem Repository in der Umgebung
`release-signing` neu gesetzt werden. Stand 06.12.2026: Umgebung mit Pflicht-Freigabe (kein Admin-Bypass, nur `main`
und `v*`) und die Variablen `APPLE_TEAM_ID`, `APPLE_SIGNING_IDENTITY` sind vorhanden, **kein Secret ist gesetzt**.

1. Schlüsselbundverwaltung → *Meine Zertifikate* → „Developer ID Application“ → als `.p12` mit starkem Passwort
   außerhalb des Repositorys exportieren.
2. App-Store-Connect-Team-API-Key (`.p8`, Key ID, Issuer ID); der Schlüssel von mac-snip kann verwendet werden, wenn
   die Datei noch vorliegt, sonst neu anlegen.
3. `scripts/release/set-github-secrets.sh /pfad/cert.p12 /pfad/AuthKey_XXXX.p8`
4. Exportierte Dateien löschen oder sicher verwahren.

Der Workflow *Release (draft only)* ist erst nach dem Merge nach `main` startbar und wurde noch nie ausgeführt.
