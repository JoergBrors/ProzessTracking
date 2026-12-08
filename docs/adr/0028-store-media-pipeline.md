# ADR 0028: Automated Microsoft Store Media Generation and Release Asset Packaging

Status: vorgeschlagen (gilt mit der Übernahme des Pull Requests).

## Kontext
Screenshots, Grafiken, Trailer und Texte für den Store wurden einzeln von Hand zusammengestellt. Sie sollen zur jeweiligen Version passen und prüfbar sein.

## Entscheidung
- Ein Befehl (`npm run store:media`) erzeugt alles aus dem gebauten Stand, lokal und im Workflow derselbe Weg.
- Die Vorgaben des Stores stehen an einer Stelle: `store-media/config/microsoft-store-requirements.json`.
- Aufnahmen entstehen aus der echten App mit den eingebauten Beispielprojekten (Playwright/Electron). Kein Nachbau der Oberfläche.
- Sprache: austauschbare Offline-Synthese (Piper, ersatzweise die Windows-Stimme). Ohne Stimme bricht der Lauf ab.
- Der Prüfer kennt PASS, WARNING, FAIL und MANUAL REVIEW REQUIRED. Bei FAIL entsteht kein ZIP.
- Der Workflow startet nur manuell oder durch einen Tag `v*` (Vorgabe des Eigentümers). **Es gibt bewusst keine Läufe bei Pull Requests**;
  die Prüflogik ist dort durch Unit-Tests in `npm test` abgedeckt, die lokal laufen.
- Der Workflow nutzt keine Geheimnisse und keine Store-Zugangsdaten. Er veröffentlicht nichts und reicht nichts ein.
  Auf Auswahl hängt er die Dateien an ein bereits vorhandenes Release im Entwurfsstatus.

## Folgen
- Nur Deutsch, weil die Oberfläche nur Deutsch ist. Der englische Eintrag verwendet die deutschen Bilder.
- Die Beispieldaten rechnen relativ zum heutigen Tag; Bilder verschiedener Tage sind nicht pixelgleich.
- Die Audiobitrate liegt unter dem Zielwert, weil der AAC-Encoder bei Sprache mit Pausen weniger Bits braucht (WARNING).
- Die Lizenzlage der Piper-Stimme (aus „lessac“ weitertrainiert) ist vor einer Veröffentlichung zu klären.
- Ob Microsoft die Medien annimmt, entscheidet erst die Zertifizierung.
