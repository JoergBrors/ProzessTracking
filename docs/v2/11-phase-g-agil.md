# Phase G: Kanban, Scrum und Hybrid

**Modell** (`rel.agile`, im selben JSON wie Struktur und Planung, kein Schemawechsel): Sprints (`id`, Ziel, Start, Ende; höchstens 200; Daten gültig, Ende nicht vor Start, **keine Überlappung**), Zuordnung Objekt → Sprint (höchstens ein Sprint; der Rest ist der Backlog) und ein Board: eine Statusspalte, 1–20 Spalten mit optionalem WIP-Limit (1–999) und Markierung „gilt als fertig“.

**Board** (`agile.ts`, rein): Karten je Spalte nach dem Zellwert der Statusspalte; Werte ohne Spalte stehen unter „Ohne Spalte“. Das WIP-Limit wird im **Dienst** erzwungen (`moveCard`, nicht nur in der Ansicht): eine Karte kommt nur in eine Spalte, die unter dem Limit liegt (eine Karte, die schon darin liegt, darf bleiben); das Verschieben läuft über `setValue`, also mit der Typprüfung des Feldes und den Prozessregeln. Ein Limit überschreiten kann man nur durch Werte, die anderswo geändert werden (Tabelle, Import, Delegation); das Board zeigt dann „Limit überschritten“.
**Sprints:** Stand (geplant/läuft/beendet nach Datum), Anzahl, fertig (Wert in einer Fertig-Spalte), Fortschritt, Backlog, Durchschnitt fertiger Objekte je beendetem Sprint (Velocity als Anzahl, nicht als Punkte).
**Hybrid:** Gibt es Agil-Einstellungen **und** Planung oder Abhängigkeiten, schreibt die Mastervorlage die Methode „Hybrid“, mit nur Agil-Einstellungen „Agil“, sonst „Klassisch“.

**Oberfläche:** Ansicht „Agil“ (nach „Termine“): Board mit Karten und „Verschieben nach …“ (keine Maus-Ziehbewegung, damit es per Tastatur und Screenreader geht), Board einrichten, Sprints, Übersicht, Zuordnung. **Excel:** vorhandene Blätter `Sprints` und `Kanban` plus zwei neue optionale Blätter `Kanban-Einstellung` (Statusfeld, Fertig-Spalten) und `Sprint-Zuordnung`; `checkMaster` prüft Daten, Überlappung, WIP-Limit, Statusfeld, Fertig-Spalten und Verweise; der Import stellt alles wieder her (Round-Trip-Test). Die Fixture `demo-master.json` blieb unverändert und besteht die erweiterten Prüfungen.

## Nicht umgesetzt / nicht geprüft
- Keine Story Points, kein Burndown, keine Backlog-Rangfolge (Reihenfolge = Zeilenreihenfolge), keine Sprint-Kapazität, keine Retrospektive/Dailies.
- Kein Ziehen und Ablegen. Das Board hat nur eine Statusspalte; mehrere Boards (je Team) gibt es nicht.
- Sprint-Daten werden nicht mit der Terminplanung (Phase F) abgeglichen.
- Spalten des Boards ändern sich nicht automatisch, wenn in der Statusspalte neue Werte auftauchen (sie erscheinen unter „Ohne Spalte“).
- Nicht geprüft: echtes Excel, große Projekte, Bedienung mit Screenreader (nur die automatische Prüfung der Beschriftungen).
