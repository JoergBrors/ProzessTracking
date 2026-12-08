# Store-Medien erzeugen
## Aufbau
`store-media/config` (Anforderungen, Szenarien), `store-media/locales` (Zusatzangaben), `store-media/scripts` (Ablauf), `scripts/trailer.cjs` (Storyboard, Sprechertext), `scripts/hero-art.cjs`, `build-resources/icon.svg`. Store-Texte stehen allein in `store/metadata.json`. Ergebnis: `build.noindex/store-media/` (nicht eingecheckt).

## Lokal (Windows)
```sh
python -m venv .venv && .venv/Scripts/python -m pip install imageio-ffmpeg==0.6.0 piper-tts==1.3.0
# Stimme de_DE-thorsten-medium (.onnx und .onnx.json) aus rhasspy/piper-voices v1.0.0 laden
export FFMPEG=<ffmpeg.exe> PIPER_PYTHON=.venv/Scripts/python PIPER_MODEL=<.onnx>
npm run store:media            # --no-trailer, --4k
```
Ohne `PIPER_MODEL` wird die Windows-Stimme „Microsoft Hedda“ verwendet. Ohne Stimme oder ffmpeg bricht der Lauf ab.

## GitHub Actions
Workflow „Microsoft Store Media & Publishing Assets“: Start von Hand oder durch ein Tag `v*`. Nach Vorgabe des Eigentümers kein Auslöser für Pushes oder Pull Requests; die schnellen Prüfungen stecken in `npm test`. Von Hand startbar erst, wenn die Datei auf `main` liegt. Parameter: Version, 4K, Trailer, Anhängen an einen vorhandenen Release-Entwurf. Den Commit bestimmt der gewählte Ref. Sprache und Demo-Szenario sind nicht wählbar, weil es je nur eine Möglichkeit gibt.

## Anpassen
- Demo-Daten: die eingebauten, erfundenen Beispiele (`src/domain/demos.ts`). Ihre Termine richten sich nach dem aktuellen Tag; Bilder verschiedener Tage unterscheiden sich.
- Neues Szenario: Eintrag in `config/screenshots.json` und Ablauf in `scripts/screenshots.cjs`.
- Storyboard und Sprechertext: `SCENES` in `scripts/trailer.cjs`.
- Weitere Sprache: erst, wenn die Oberfläche sie unterstützt.

## Fehlerbehebung
- „sichtbare Fehlermeldung“: Die Anwendung zeigte beim Foto einen Fehler.
- Element nicht gefunden: Eine Beschriftung hat sich geändert.
- FAIL: `build.noindex/store-media/…/06-validation/validation-report.html`.

## Lizenzen
| Bestandteil | Lizenz |
|---|---|
| Logo, Grafiken, Texte | Projekt |
| ffmpeg mit libx264 (imageio-ffmpeg) | GPL; nur Werkzeug, nicht Teil der App |
| piper-tts | GPL-3.0; nur Werkzeug |
| Stimme Thorsten | Datensatz CC0; laut Modellkarte aufbauend auf dem Modell „lessac“, dessen Bedingungen **vor Veröffentlichung zu prüfen** sind |
| Musik | keine |
