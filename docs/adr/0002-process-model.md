# ADR-0002: Generisches Prozessmodell und DAG
Status: angenommen für PoC · 03.12.2026
## Kontext
Excel-Spalten repräsentieren Status unterschiedlicher Prozessschritte je Objekt.
## Entscheidung
Explizites Mapping von Objekt-ID, Anzeigename und Prozessspalten. Eindeutige IDs. Wiederverwendbare Regeln als gerichteter azyklischer Graph; mehrere Vorgänger bilden ein UND-Gate. Ein Gate kann als Meilensteinregel dienen. Pflichtschritte bestimmen Abschluss; optionale Schritte dürfen Nicht erforderlich sein und erfüllen damit ihre Gate-Bedingung. Neue Regelverletzungen werden verhindert; importierte Konflikte dürfen schrittweise repariert werden.
## Alternativen
Feste NE4-Spalten, rein lineare Kette, vollständige BPMN-Engine.
## Konsequenzen
Parallelität möglich; Zyklen unzulässig; feste Statussemantik. Kein OR-Gate, keine Datums-/Bedingungslogik, kein Audit. Importierte unbekannte Status werden nicht als erledigt gewertet. Neue Regeln können bestehende Konflikte erzeugen, die bestätigt und angezeigt werden.
