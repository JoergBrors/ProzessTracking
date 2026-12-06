# Windows-Deployment

## Pakete
NSIS-Installer für x64 und ARM64, **nicht signiert**. Anwendung „ProzessTracking“, Herausgeber „JoergBrors“.
Administratorrechte sind nicht nötig (`asInvoker`, Installation je Benutzer).

| Was | Wo |
|---|---|
| Programm (Standard je Benutzer) | `%LOCALAPPDATA%\Programs\ProzessTracking` |
| Datenbank, Standard-Sicherungen | `%LOCALAPPDATA%\ProzessTracking` |
| Früherer Datenort (RC1), wird einmalig kopiert | `%APPDATA%\prozesstracking` |
| Deinstallationseintrag | `HKCU\Software\Microsoft\Windows\CurrentVersion\Uninstall\fef9042b-760a-52eb-8d83-e61eed54f286` |

Deinstallieren lässt die Daten liegen. In der CI geprüft (x64 und ARM64): Installation, Upgrade, Deinstallation,
Neuinstallation mit dem echten Datenpfad. Der Programmordner wurde dabei per `/D=` vorgegeben; der Standardordner
in der Tabelle stammt aus der Installer-Vorlage und ist nicht eigens geprüft.

## Manuell
1. SHA-256 prüfen: `Get-FileHash .\ProzessTracking-Setup-<Version>-x64.exe`
2. Installer starten. SmartScreen warnt, weil das Paket unsigniert ist.
3. „Nur für mich“ wählen. „Für alle Benutzer“ verlangt Administratorrechte und ist nicht getestet.

## Still
```
ProzessTracking-Setup-<Version>-x64.exe /S /currentuser
"%LOCALAPPDATA%\Programs\ProzessTracking\Uninstall ProzessTracking.exe" /currentuser /S
```
Der Deinstaller kehrt zurück, bevor er fertig ist. App vorher beenden.

## Microsoft Intune (Win32-App) – nicht in Intune getestet
1. Installer mit dem *Microsoft Win32 Content Prep Tool* in `.intunewin` verpacken.
2. Installationsbefehl und Deinstallationsbefehl wie oben, **Installationsverhalten: Benutzer**.
3. Erkennung: Datei `%LOCALAPPDATA%\Programs\ProzessTracking\ProzessTracking.exe`, oder der Registry-Schlüssel oben
   mit Versionsvergleich auf `DisplayVersion`.
4. Anforderungen: Windows 10/11, x64 beziehungsweise ARM64 mit dem passenden Paket.
5. Aktualisierung: neuer Installer über die vorhandene Installation (Supersedence ohne Deinstallation).

## Unternehmensumgebungen
**Keine dieser Umgebungen stand zur Verfügung. Die Angaben sind Erwartungen aus dem Speicherort, keine Testergebnisse.**

| Umgebung | Erwartung / Risiko |
|---|---|
| Servergespeicherte (Roaming-)Profile | Daten bleiben auf dem jeweiligen PC und wandern **nicht** mit. Austausch per `.ptdb`. |
| FSLogix-Profilcontainer | `%LOCALAPPDATA%` liegt normalerweise im Container. `redirections.xml` prüfen: der Datenordner darf nicht ausgeschlossen sein. |
| AVD / Sitzungshosts ohne Profilcontainer | Nach Abmeldung oder Host-Neuaufbau **Datenverlust**. Nicht ohne persistentes Profil einsetzen. |
| Mehrere gleichzeitige Sitzungen eines Benutzers | Nicht unterstützt: zwei Instanzen auf derselben Datenbank sind nicht geprüft. |
| OneDrive Known Folder Move | Betrifft die Datenbank nicht. Exporte landen standardmäßig in „Dokumente“ und werden dann synchronisiert (Datenschutz). |
| AppLocker / WDAC / SmartScreen-Richtlinie | Das unsignierte Paket kann blockiert werden. |
| Überwachter Ordnerzugriff (Defender) | Export oder Zielordner unter „Dokumente“ kann abgewiesen werden; die App meldet „Zugriff verweigert“. |
| PowerShell eingeschränkt | Der Installer nutzt dann `tasklist` (Verhalten von electron-builder; auf ARM64 immer so). |

## Microsoft Store (MSIX)

`npm run pack:store` erzeugt `build.noindex/store/ProzessTracking-Store-<Version>-x64.appx` (CI: Artefakte `store-msix-x64` und `store-msix-arm64`).
Die Konfiguration steht in `electron-builder.store.yml`; sie erweitert `electron-builder.yml`.

- **Identität:** Die Werte aus dem Partner Center (Name `JoergBrors.ProzessTracking`, Herausgeber-CN, Anzeigename „Joerg Brors“) sind eingetragen.
- **Signatur:** Das Paket wird unsigniert gebaut. Der Store signiert bei der Einreichung selbst.
- **Version:** MSIX braucht `a.b.c.0`. Aus `0.9.0-rc.5` wird `0.9.0.0`; die Store-Version muss bei jeder Einreichung steigen.
- **Daten:** In einer MSIX-App werden Schreibzugriffe auf `%LOCALAPPDATA%` in einen paketeigenen Bereich umgeleitet und beim Deinstallieren gelöscht.
  Die Store-Fassung (Erkennung über `process.windowsStore`) fragt deshalb beim ersten Start, wo die Sicherungen liegen sollen (der Auswahldialog beginnt in „Dokumente“). Ohne Auswahl bleibt die Sicherung im Datenordner, und der Hinweis bleibt sichtbar.
  Liegt der Sicherungsordner im Datenordner der App und gibt es keinen synchronisierten Zweitordner, erscheint auf jeder Seite der Hinweis „Beim Deinstallieren werden Ihre Daten gelöscht“ mit der Schaltfläche „Sicherungsordner wählen …“.
  Zum Testen außerhalb des Stores: Umgebungsvariable `PT_STORE=1` (nur im Entwicklungsstart). Noch nicht geprüft: Verhalten der echten MSIX-Installation (Umleitung, Update, Deinstallation).
- **Nicht geprüft:** Installation, Start unter Store-Bedingungen und die Zertifizierung (Windows App Cert Kit) sind noch nicht getestet.
- Veröffentlichung im Store nur mit Ihrer Freigabe.

### Trailer für den Store

`npm run trailer` (Windows, Umgebungsvariable `FFMPEG` mit dem Pfad zu `ffmpeg.exe`) nimmt die laufende App mit Beispieldaten auf und schreibt nach `build.noindex/trailer`.
Grundlage sind die Vorgaben des Partner Centers (Trailer, MSIX): MP4 oder MOV, höchstens 2 GB, 1920 × 1080, Vorschaubild als PNG 1920 × 1080, Titel höchstens 255 Zeichen,
Untertitel als WebVTT (unter 50 MB), Audiodeskription als MP3 (unter 500 MB), empfohlen höchstens 60 Sekunden, keine Altersfreigabe im Bild.

| Datei | Zweck |
|---|---|
| `trailer-de.mp4` | Video, H.264 High, AAC-LC Stereo 48 kHz, etwa −16 LUFS, Fast Start, ca. 59 s |
| `trailer-de-thumbnail.png` | Vorschaubild 1920 × 1080 |
| `trailer-de.vtt` (und `.srt`) | Untertitel |
| `trailer-de-audiodescription.mp3` | Audiodeskription, gleiche Länge wie das Video |

Die Stimme ist die Offline-Stimme „Microsoft Hedda“; persönliche Pfade werden im Bild ersetzt. Die Texte stehen in `scripts/trailer.cjs` und sind bei sichtbaren Änderungen anzupassen.
Die Dateien werden nicht eingecheckt. Nur Deutsch. **Abweichungen:** Die Bitrate liegt tatsächlich bei etwa 6 Mbit/s, weil das Bild fast statisch ist (die Vorgabe nennt 50 Mbit/s für Zwischenformate). Für die Anzeige oben im Eintrag verlangt der Store zusätzlich ein Bild „Super hero art“ (16:9, ohne Text); es ist nicht erzeugt.

### Super hero art

`node scripts/hero-art.cjs` erzeugt in `build.noindex/store-art` das 16:9-Bild ohne Text (`super-hero-art-1920x1080.png` und `…-3840x2160.png`): ein Prozessverlauf aus erledigten (grün), offenen (gelb) und gesperrten (rot) Schritten.
Wichtiges bleibt in der Mitte, weil manche Layouts oben und unten beschneiden.
