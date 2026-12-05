# Automatisierte Regressionstests
Voraussetzung: Node 22.15 oder neuer. Zusätzlich `tests/unit` (Domäne, Dienst) und `tests/e2e` (Desktop-App).

```sh
npm ci
npx playwright install chromium
npm test
```
Die Tests laden `index.html` unverändert per `file://`. Nur synthetische Daten.

| Datei | Inhalt |
|---|---|
| `tests/regression/logic.spec.js` | Selbsttests der PoC, Werte, Regeln, Fristen, Kennzahlen, abgewiesene Projekte |
| `tests/regression/ui.spec.js` | Import bis Excel-Roundtrip über die Oberfläche |
| `tests/regression/known-limits.spec.js` | Befunde B1–B4 aus `analysis-desktop.md` |
| `tests/fixtures/*.json` | Daten für PoC und späteren TypeScript-Port |
