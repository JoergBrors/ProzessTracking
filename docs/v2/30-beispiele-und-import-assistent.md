# Beispiele & Vorlagen und Import-Assistent

## Ansicht „Beispiele & Vorlagen“
Direkt unter „Projekte“ (Gruppe Übersicht, `src/renderer/view-samples.ts`). Sie enthält alles, was nicht zu den eigenen Projekten gehört:
- „Üben mit erfundenen Daten“: Einführung, NE4-Demo, Demo A, B, D, Übungsimport (Demo C), Musterarbeitsmappe.
- „Demo-Katalog IT-Management“ (zwölf Demos, Filter, Anleitung, Beispieldateien).
- „Projektvorlagen“: Auswahl eines eigenen Projekts (Demos sind ausgenommen), Name, „Projektvorlage anlegen“ (`createTemplate`: Struktur ohne Objekte, Delegationen und Nummernstände).
Die Ansicht „Projekte“ zeigt nur noch „Neues Projekt“ (Excel, Mastervorlage, Browser-Backup, Import-Assistent) und die eigenen Projekte. Die Einführung beginnt für die Schritte zu Demo und Übungsimport in dieser Ansicht; die Tastenkürzel der Ansichten haben sich um eine Stelle verschoben.

## Import-Assistent
Einstieg: „Projekte“ → „Import-Assistent …“ (`src/renderer/view-wizard.ts`, Regeln in `src/domain/wizard.ts`). Sechs Schritte:
1. **Datei und Zeilen:** Die Erkennung (`detectLayout`) wählt als Kopfzeile die Zeile mit den meisten gefüllten Zellen, die kein Hinweiszeile ist; eine Zeile darüber mit Typwörtern (`text`, `Datum`, `ja/nein`, `Zahl`) liefert die Eingabetypen, eine weitere mit `m`/`s` die Wichtigkeit (m = Pflicht, s = optional). Alle Zeilennummern sind korrigierbar, eine Vorschau der ersten Zeilen wird gezeigt.
2. **Spalten:** Übernehmen, Name (Umbrüche und Silbentrennung wie „Haus- nummer“ werden bereinigt, `cleanHeader`), Art (Stammdatum oder Prozessschritt). Die Objekt-ID kommt aus einer Spalte, wird aus mehreren Spalten zusammengesetzt oder nummeriert (PT-000006 …). Ein Anzeigename kann gewählt werden.
3. **Prozessschritte:** Reihenfolge (↑ ↓), Eingabetyp, Pflicht.
4. **Regeln und Struktur:** Voraussetzungen je Schritt (Voreinstellung: strikte Reihenfolge; „Keine Abhängigkeiten“ möglich) und Gruppen für das Eingabeformular.
5. **Beschriftung und Hilfe:** Projektbeschreibung, Erklärung und Bedeutung der Werte je Feld.
6. **Zusammenfassung:** Anzahl, Schritte mit Voraussetzungen, Gruppen, Erklärungen; „Projekt anlegen“.

Der Assistent baut auf `projectFromMapping` auf und ergänzt Reihenfolge, Pflicht, Voraussetzungen, Eingabelayout und Hilfetexte; das Ergebnis läuft durch dieselbe Validierung wie jedes Projekt (`validate`). Doppelte oder fehlende Objekt-IDs werden mit Zeilenangabe gemeldet. Die Originaldatei wird nur gelesen. Getestet in `tests/unit/wizard.test.mjs` (Layout, Bereinigung, Vorschläge, Aufbau, Fehler) und im e2e-Test „Import-Assistent“.

## Grenzen
- Nur ein Tabellenblatt je Durchlauf; keine Formeln aus Excel; Datumsseriennummern ohne Datumsformat bleiben Zahlen (wie beim bisherigen Import).
- Regeln sind Voraussetzungen (Vorgänger müssen erledigt sein); Terminregeln (Datumsreihenfolge) und Bedingungen legen Sie danach unter „Prozessvorlage“ fest.
- Die Wichtigkeit kennt nur `m` (Pflicht) und `s` (optional).
