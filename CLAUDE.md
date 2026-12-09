# ProzessTracking
- `index.html` ist die Browser-PoC v0.8 und Regressionsreferenz. Nicht umbauen.
- Desktop-App in `src/` (siehe `docs/architecture-desktop.md`). `npm test` nach jeder Änderung.
- Regellogik nur in `src/domain`; Testdaten in `tests/fixtures` gelten für PoC und Desktop.
- Nie Ergebnisse melden, die nicht erzeugt wurden. Stand der Anforderungen: `docs/soll-ist.md`.
- Daten: Windows `%LOCALAPPDATA%ProzessTracking`; die App-Version steht in `package.json` und in jeder `.ptdb`.
- Sicherung nie schwächen: `recovery.test.mjs` und `retention.test.mjs` müssen grün bleiben.
- **Hilfe immer aktuell (Vorgabe des Eigentümers):** Jede sichtbare Änderung im selben Commit in `src/renderer/help-content.ts`
  nachziehen, `npm run help:screenshots` und `npm run handbook` (PDF) ausführen. `tests/unit/help.test.mjs` prüft Namen und Kapitel.
- Visuelle Referenzbilder entstehen nur auf den CI-Runnern.
- Übernahme nur per PR. Keine Releases, Tags, Merges oder Notarisierung ohne Freigabe.

- **GitHub Actions starten nur durch einen gepushten Tag `v*`** (Vorgabe des Eigentümers); keine Läufe bei Push oder Pull Request. Neue Versionen entstehen nur mit Tag.
- **Vor jedem Tag `npm run release:check`** (Referenzbilder aktuell, Tag frei). Veraltete Bilder erzeugt der Workflow „Prepare release“ (Tag `p<Version>` oder von Hand), der nur einen PR öffnet, keinen Release-Tag setzt; Übernahme per PR, siehe `docs/release.md`.
- **macOS läuft nur auf Wunsch** (Vorgabe des Eigentümers): Repository-Variable `BUILD_MACOS=true` oder Feld `macos` beim manuellen Start; Stempel je Plattform `tests/visual/BASELINE.<platform>.json`.
- Keine echten Kundendaten, Schlüssel, Zertifikate oder Tokens im Repository.
