# Microsoft Store: Release-Pipeline

Workflow: `.github/workflows/store.yml`. Apple-Signierung und macOS-Release (`release.yml`) bleiben unberührt.

## Ablauf

| Stufe | Wann | Was | Zugangsdaten |
|---|---|---|---|
| `package` | Pull Request (nur bei Änderungen an `store/`, `scripts/store/`, Store-Konfiguration), Tag `v*`, manuell | Unit- und End-to-End-Tests, MSIX für x64 und ARM64 mit der Identität aus den Repository-Variablen, Prüfung von Texten und Paketidentität | keine |
| `bundle` | nach `package` | ein `.msixupload` mit beiden Paketen | keine |
| `store` | nur Tag `v*`, nur Eigentümer, **nach Freigabe** in der Umgebung `microsoft-store-production` | Verbindung zur Store-API (nur lesen), Texte (de-de, en-us) in die Einreichung einarbeiten, Zusammenfassung | Umgebungs-Secrets |
| Einreichung | nur wenn `STORE_PUBLISH_ENABLED` = `true` | Paket hochladen, Texte setzen, zur Zertifizierung einreichen | wie oben |

Mit `STORE_PUBLISH_ENABLED` = `false` (Zustand beim Einrichten) ist jeder Lauf ein **Trockenlauf**: Es wird nichts hochgeladen und nichts eingereicht.
Die Veröffentlichung nach der Zertifizierung bleibt ein Handgriff im Partner Center; dort „Don't publish this submission until I select Publish now“ beibehalten.

## Vorhandene Konfiguration (nur gelesen, nichts geändert)

- Repository-Variablen: `STORE_PACKAGE_FAMILY_NAME`, `STORE_PACKAGE_NAME`, `STORE_PACKAGE_PUBLISHER`, `STORE_PRODUCT_ID`, `STORE_PUBLISHER_DISPLAY_NAME`, `STORE_PUBLISH_ENABLED`, `STORE_SUPPORT_EMAIL`, `STORE_URL`.
- Secrets der Umgebung `microsoft-store-production`: `AZURE_AD_TENANT_ID`, `AZURE_AD_APPLICATION_CLIENT_ID`, `AZURE_AD_APPLICATION_SECRET`, `SELLER_ID`. Es wurden keine weiteren angelegt.
- Das Repository ist öffentlich: Die Protokolle sind es auch. Mandanten- und Händler-Kennung werden nicht ausgegeben, die Konfiguration wird am Ende zurückgesetzt.

## Approval-Verhalten (aus der Umgebungskonfiguration gelesen, 06.12.2026)

- Pflicht-Prüfer: der Eigentümer. „Selbstfreigabe verhindern“ ist **aus**: Der Eigentümer darf seinen eigenen Lauf freigeben (bei nur einer Person gewollt).
- Branch-Regel der Umgebung: **nur Tags `v*`**, nicht `main`. Ein Lauf des Jobs `store` ist deshalb nur von einem Tag aus möglich, nie von einem Branch.
- „Administratoren dürfen umgehen“ ist **an** (anders als bei `release-signing`). Empfehlung: abschalten, wenn die Freigabe wirklich jedes Mal verlangt werden soll. Das habe ich nicht geändert.
- **Geprüft am 06.12.2026 (Lauf zu `v0.9.0-rc.6`):** Der Job `store` ist nach `bundle` angelegt worden, die Freigabe ist als „approved by JoergBrors“ in der Umgebung `microsoft-store-production` protokolliert, danach lief der Job und bekam die Secrets. Die Selbstfreigabe durch den Eigentümer hat funktioniert.

## Store-API-Verbindung

Der Job `store` ruft mit dem Store Developer CLI (`msstore` v0.4.4, Aktion `microsoft/microsoft-store-apppublisher` v1.4, auf Commit festgelegt) nacheinander `apps get`, `submission status` und `submission get` auf und schreibt das Ergebnis in die Job-Zusammenfassung („Store API connection: OK“).

**Status (06.12.2026, Lauf zu `v0.9.0-rc.6`): Anmeldung gelungen, Produkt nicht gefunden.**
- `msstore reconfigure` meldete „Configuration saved! … It seems to be working!“: Mandant, Client und Secret werden vom Store akzeptiert.
- `msstore apps get` mit der Produkt-ID aus `STORE_PRODUCT_ID` meldete „Could not find the Application. Please check the ProductId.“ Der Lauf ist an dieser Stelle fehlgeschlagen; es wurde nichts verändert.
- Mögliche Ursachen (nicht geklärt): Die Microsoft-Entra-Anwendung ist im Partner Center unter Kontoeinstellungen > Benutzerverwaltung nicht (mit passender Rolle) hinzugefügt, die Produkt-ID passt nicht zum Konto, oder das Produkt ist noch nicht für die API sichtbar, weil die erste Einreichung noch nicht abgeschlossen ist.
- Der Workflow prüft seither getrennt: Anmeldung, dann ob das Produkt in `msstore apps list` steht (ohne Namen oder Kennungen auszugeben), dann `apps get`. Ein neuer Lauf braucht einen neuen Tag.

## Preflight, Zustandsmaschine, erneutes Deployment (neu)

- `scripts/store/preflight.mjs` liest per REST Anwendung, veröffentlichte und offene Einreichung und entscheidet `proceed | blocked | decide | failed` (ADR 0017). Laufende Zertifizierung ist **blockiert, nicht fehlgeschlagen**; `SalesUnsupportedWarning` ist nicht fatal; `TargetPublishMode` muss Manual sein; Märkte mit `NotAvailable` werden nur aufgelistet.
- Der Einreichungsjob liegt in `store-submit.yml` (wiederverwendbar). `store.yml` (Tag) und `store-deploy.yml` (manuell: Lauf-ID und Commit angeben) rufen ihn auf, beide in der unveränderten Umgebung mit Freigabe.
- `store-deploy.yml` baut nichts neu: Es lädt `store-upload` des früheren Laufs und prüft Commit und SHA-256 gegen `manifest.json`. Start von einem Tag `v*`, der diese Datei enthält.
- `store-status.yml` (manuell, nur lesen): zeigt den Zertifizierungsstatus der veröffentlichten und der offenen Einreichung in der Job-Zusammenfassung. Gleiche Umgebung und Freigabe wie oben, deshalb nur von einem Tag `v*` startbar, der die Datei enthält (der Tag `v0.9.1` enthält sie noch nicht).
- Ursachenanalyse zu Exit-Code 127: `docs/store-rca-exit-127.md`. Der Statusabschnitt oben (Produkt nicht gefunden) ist überholt: Anmeldung und `apps get` funktionierten im 2. Versuch.
- Nicht geprüft: REST-Lesen gegen den echten Store, Hochladen eines `.msixupload`, das erneute Deployment (kein Lauf bisher).

## Markt: nur Deutschland (Entscheidung des Eigentümers, 06.12.2026)

Die App wird **nur im Markt DE** veröffentlicht; alle anderen Märkte bleiben `NotAvailable` und werden von der Pipeline nie geändert (der Preflight listet sie nur). Die Sprache en-us muss deshalb im Partner Center nicht angelegt werden; fehlt sie in der Einreichung, meldet das Zusammenführen nur einen Hinweis. Die englischen Texte in `store/metadata.json` bleiben für eine spätere Öffnung erhalten.

## Zweisprachige Texte

`store/metadata.json` enthält je `de-de` und `en-us`: Titel, Kurzbeschreibung, Beschreibung, Funktionen, Versionshinweise, Schlüsselwörter. `scripts/store/check-metadata.mjs` prüft Vollständigkeit, Längen (bewusst enger als im Partner Center) und dass keine E-Mail-Adressen oder Pfade im Text stehen.
`scripts/store/merge-metadata.mjs` setzt die Texte in die vom CLI gelieferte Einreichung, aber **nur Felder, die dort schon vorhanden sind**; Bilder, Datenschutz-Link und Preise bleiben unangetastet. Fehlende Felder werden gemeldet, nicht erfunden.
Die Oberfläche der App ist Deutsch; der englische Text sagt das ausdrücklich.

## Was ich nicht verifizieren konnte

- Die genauen Feldnamen der Einreichung (Titel, Kurzbeschreibung, Schlüsselwörter, Funktionen): Die CLI-Dokumentation nennt nur `ReleaseNotes` und `Description`-ähnliche Felder. Das Zusammenführen setzt deshalb nur, was die echte Einreichung enthält, und meldet den Rest als Warnung. Beim ersten echten Lauf die Zusammenfassung lesen.
- Ob `.msixupload` mit zwei `.appx`-Paketen vom CLI und vom Store angenommen wird (das CLI nennt `.msix` und `.msixupload`).
- Die REST-API der Store-Einreichung (Seite nicht gefunden); die Pipeline benutzt nur das CLI.
- Das CLI ist als Vorschau gekennzeichnet; Aktualisierungen per CLI gelten laut Dokumentation für kostenlose Produkte. Die erste Veröffentlichung muss im Partner Center erfolgen.
- Eine Trockenlauf-Option gibt es im CLI nicht. Der Trockenlauf der Pipeline lädt deshalb nichts hoch und ruft nur lesende Befehle auf.

## Ersten echten Trockenlauf starten (braucht Ihre Freigabe)

1. Den Tag auf dem gewünschten Commit setzen (der Tag muss nicht auf `main` liegen, die Umgebung erlaubt nur Tags `v*`): `git tag v0.9.0-rc.6 && git push origin v0.9.0-rc.6` (Version in `package.json` muss passen).
2. Unter *Actions → Microsoft Store* den Lauf öffnen, *Review deployments* → `microsoft-store-production` freigeben.
3. Zusammenfassung des Jobs `store` lesen und hier eintragen.
4. Erst danach `STORE_PUBLISH_ENABLED` auf `true` setzen, wenn eine Einreichung gewollt ist.
