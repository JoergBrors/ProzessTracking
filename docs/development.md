# Entwicklung
Node 22.15 oder neuer.
```sh
npm ci
npx playwright install chromium
npm start            # bauen und starten (eigener Name "ProzessTracking Debug" und Datenordner)
npm test             # Unit-Tests (Electron-Node), Regression der PoC, End-to-End
npm run licenses
npm run perf
npm run pack:mac     # DMG, nur ad-hoc signiert
npm run pack:win     # auf Windows
```
`PT_DATA_DIR` und `PT_TEST_PATHS` wirken nur in ungepackten Läufen (Tests).

## Debuggen in VS Code
`.vscode/launch.json` (Ausführen und Debuggen, F5):

| Konfiguration | Zweck |
|---|---|
| App + Oberfläche + Datendienst | alles zugleich: Haltepunkte in `src/main`, `src/renderer` und `src/service` |
| App starten (Hauptprozess) | wie `npm start`, mit Debugger; eigener Datenordner „ProzessTracking Debug“ |
| App starten mit leeren Testdaten | Daten in `.debug-data/` im Projekt, wird vor dem Start geleert |
| Oberfläche (Renderer) anhängen | Chromium-Debugger an Port 9223, nach dem Start der App |
| Datendienst anhängen | Utility-Prozess auf Port 9230 (nur mit `PT_DEBUG_SERVICE=1`, setzt die Konfiguration) |
| Unit-Tests / Playwright-Test (aktuelle Datei) | einzelne Testdatei mit Haltepunkten |

Ohne VS Code: `npm start`. Entwicklerwerkzeuge der Oberfläche: Strg+Umschalt+I, wenn das Fenster den Fokus hat und die App
ungepackt läuft. Quellkarten (`dist/**/*.map`) werden gebaut, aber nicht ins Installationspaket aufgenommen.
