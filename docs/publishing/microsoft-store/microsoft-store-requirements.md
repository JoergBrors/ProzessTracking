# Anforderungen (geprüft am 08.12.2026)
Maschinenlesbar: `store-media/config/microsoft-store-requirements.json`. Einreichungstyp: **MSIX** (`electron-builder.store.yml`, Workflow `store.yml`).

Quellen: [Bilder und Trailer, MSIX](https://learn.microsoft.com/en-us/windows/apps/publish/publish-your-app/msix/screenshots-and-images), [Store Policies 7.20](https://learn.microsoft.com/en-us/windows/apps/publish/store-policies).

| Medium | Pflicht | Empfehlung / Grenzen |
|---|---|---|
| Screenshots | mindestens 1 | 4 oder mehr, höchstens 10 (Desktop); PNG ab 1366×768, bis 50 MB; Beschreibung bis 200 Zeichen |
| App-Icon 300×300 | nein | dringend empfohlen; 71 und 150 zusätzlich |
| Poster 720×1080 / 1440×2160 | nur Xbox | – |
| Super hero art 16:9 | nein | empfohlen, ohne Text und ohne App-Oberfläche |
| Trailer | nein | MP4/MOV 1920×1080, bis 2 GB, 60 s empfohlen; Vorschaubild PNG 1920×1080; Titel bis 255 Zeichen; WebVTT; Audiodeskription MP3; keine Altersfreigaben |
| MP4 | – | H.264 High, progressiv, 2 B-Frames, geschlossene GOP (halbe Bildrate), CABAC, 50 Mbit/s, 4:2:0; AAC-LC Stereo 48 kHz 384 kbit/s; moov vorn, keine Edit Lists |
| Richtlinie 11.16 (generative KI) | ja | Angabe in Store-Texten und Partner Center, Meldemöglichkeit in der App |

MSI/EXE-Einreichungen haben eigene Felder; sie werden hier nicht verwendet und wurden nicht geprüft.
Ein Import-Format für Store-Einträge wird nicht erzeugt: Es liegt kein Export aus dem Partner Center vor.
