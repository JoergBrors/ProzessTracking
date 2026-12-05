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
