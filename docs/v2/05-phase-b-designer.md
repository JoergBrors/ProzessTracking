# Phase B, Teil 3: Designer, Eingabeprüfung, Hilfe

Neue Ansicht „Felddefinitionen“ (nach „Eingabelayout“): Typ, Pflichtfeld, Standardwert, Liste, Abhängigkeit, Muster, Nummernkreis und Formel je Feld; Auswahllisten, Muster und Nummernkreise des Projekts. Speichern über IPC `setDefinitions`.

- `setValue` prüft und normalisiert nach Feldtyp, rechnet Formelfelder der Zeile nach und liefert die Zeile zurück.
- `addObject` vergibt bei leerer ID die nächste Nummer des Nummernkreises (übersprungen werden vorhandene IDs) und setzt Standardwerte.
- Listenfelder zeigen in Tabelle und Formular eine Auswahl (abhängige Listen gefiltert).
- Hilfe: Kapitel „Felddefinitionen“, zwei Tooltips, Screenshot `fields.png`, Handbuch neu erzeugt.

## Geprüft / nicht geprüft
Geprüft: `npm test` lokal (Unit und e2e). Nicht geprüft: visuelle Referenzbilder (nur CI-Runner), Bedienung per Hand, Excel-Export der neuen Typen, Nummernkreis-Reservierung in der Oberfläche (`issueNumber` ist bewusst nicht freigegeben).
Offen: `Repository.replace()` vergibt bei Strukturänderungen neue UUIDs (vor Phase D/E klären).
