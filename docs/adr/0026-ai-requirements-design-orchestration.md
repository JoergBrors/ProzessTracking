# ADR 0026: KI-gestützte Anforderungsanalyse, dynamische Prozessgenerierung und persistente Projektorchestrierung

Status: angenommen, teilweise umgesetzt (Epic #19). Stand je Anforderung: `docs/v3/nachweis.md`.

## Entscheidung
- Ein generischer Builder (`src/domain/v2/design.ts`) erzeugt aus einer Definition `ProjectData`. Er nutzt Definitionen, Regeln und Validierung der Anwendung; es gibt keine zweite Regelmaschine. `project_draft` bleibt für klassische Projekte.
- Wertregeln aus Entwurf und Ergänzung laufen durch dieselbe Funktion (`gates.ts`), einschließlich `dateOrder`, `whenDate` und `days`. Eine gleiche Regel mit anderer Frist ersetzt die alte.
- Viele Objekte werden kompakt beschrieben (`generate`), damit Argumente und Token klein bleiben.
- Anforderungsdialoge (`requirements.ts`) liegen als Metadaten `ai:dialogs` neben den Gesprächen und in der Gesamtsicherung: höchstens 30 Dialoge, je fünf Entwurfsrevisionen. Kein Schemawechsel der Datenbank.
- Formularantworten werden ohne Modell geprüft und gespeichert.
- Die Freigabe ist an die gezeigte Entwurfsrevision gebunden und gilt einmal. Angelegt wird in einem Schritt, danach zurückgelesen und verglichen.
- Der Systemprompt besteht aus versionierten Modulen. Die Themenwahl per Stichwort ist nur eine Vorauswahl; die Einordnung trifft das Modell, jedes Werkzeug bleibt über `tools_load` erreichbar.

## Folgen und Grenzen
- Übergreifende Aufgaben eines hybriden Projekts sind Meilensteine; ein Projekt hat einen Feldsatz.
- Ein großer Entwurf ist ein einzelner Werkzeugaufruf. Ob ein Modell ihn in seiner Ausgabegrenze erzeugen kann, ist mit echten Anbietern nicht geprüft.
