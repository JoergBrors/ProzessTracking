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
