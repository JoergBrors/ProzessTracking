# ProzessTracking
- `index.html` ist die Browser-PoC v0.8 und Regressionsreferenz. Nicht umbauen.
- Desktop-App in `src/` (siehe `docs/architecture-desktop.md`). `npm test` nach jeder Änderung.
- Regellogik nur in `src/domain`; Testdaten in `tests/fixtures` gelten für PoC und Desktop.
- Nie Ergebnisse melden, die nicht erzeugt wurden. Stand der Anforderungen: `docs/soll-ist.md`.
- Daten: Windows `%LOCALAPPDATA%ProzessTracking`; die App-Version steht in `package.json` und in jeder `.ptdb`.
- Sicherung nie schwächen: `recovery.test.mjs` und `retention.test.mjs` müssen grün bleiben.
- Übernahme nur per PR. Keine Releases, Tags, Merges oder Notarisierung ohne Freigabe.
- Keine echten Kundendaten, Schlüssel, Zertifikate oder Tokens im Repository.
