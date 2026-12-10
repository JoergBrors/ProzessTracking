# ADR 0030 – Papierkorb für Objekte und neue Objekte per Delegation

Status: vorgeschlagen · 10.12.2026 · ergänzt ADR 0016, 0018, 0019

## Ausgangslage
Objekte ließen sich nicht löschen. Neue Objekte kamen per Delegation nur mit Nummernreservierung zurück; eine so
angelegte Zeile wurde bei späteren Rückgaben übersprungen, Ergänzungen gingen unter.

## Entscheidung
**Papierkorb als Projektdaten.** `ProjectData.trash`, gespeichert als Metadatum `trash:<Projekt>`. Gelöschte Objekte
verlassen Zeilen und Beziehungen; der Eintrag hält Werte (je Feld-Identität), Identität, Position und Verweise.
Regeln in `src/domain/trash.ts`.
- Verworfen: Kennzeichen „gelöscht“ an der Objektzeile. Jede Auswertung, Regel und Ausgabe hätte filtern müssen, und
  das Datenbankschema hätte sich geändert.
- „Endgültig löschen“ lässt nur Objekt-ID und Identität stehen, damit alte Dateien nichts neu anlegen. Von Hand kann
  die ID bewusst neu vergeben werden.
- Wie Delegationsstände wird ein fehlender Papierkorb beim Schreiben nie als „leer“ verstanden.
- Abhängige Objekte werden nie mitgelöscht. Budgetpositionen bleiben, nur ihr Objektverweis entfällt.

**Neue Objekte in der Delegation.** Eine Mechanik für beide Wege: Zeilen für neue Objekte tragen in einer
ausgeblendeten Spalte `_Zeilenschlüssel`. Ein angelegtes Objekt wird in den Delegationsstand aufgenommen (Objekt,
Vergleichswerte, Schlüssel). Damit läuft jede weitere Rückgabe durch den vorhandenen Drei-Wege-Vergleich.
- Mit Nummernkreis gibt es weiter nur reservierte Nummern; leere Zeilen mit freier ID nur ohne Nummernkreis.
- Der Delegationsstand merkt sich die Identitäten. Liegt die ausgegebene Identität im Papierkorb und die ID ist neu
  vergeben, werden Werte der alten Datei abgewiesen.

## Folgen
Keine Schemamigration. Master-Excel: eine zusätzliche Spalte. Der Papierkorb enthält Daten, die der Nutzer gelöscht
hat; Hilfe und Dokumentation nennen, wo sie noch liegen (`docs/v3/delegation-objektverwaltung.md`).

Bei mehr als 100 Objekten steht in der Änderungshistorie ein Eintrag mit allen IDs, damit eine Massenaktion die ältere Historie nicht verdrängt.

**Beliebig viele Zeilen.** Auf Wunsch sind in der Datei die auszufüllenden Spalten bis zum Ende beschreibbar (Spaltenformat
ohne Sperre, Blattschutz bleibt). Solche Zeilen haben keinen Schlüssel und werden an der Objekt-ID wiedererkannt.
