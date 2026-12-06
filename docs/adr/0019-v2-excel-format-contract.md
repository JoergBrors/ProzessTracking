# ADR 0019: V2, Excel-Formatvertrag und Vertrauensmodell

Status: Entwurf (Phase A, 06.12.2026), zur Abnahme. Epic #5. Ausführbar: `src/domain/v2/contract.ts`.

## Kontext
Das Konzeptmaterial (`concept/architecture-v2`) enthält Widersprüche (Review in `docs/v2/00-ist-analyse-und-review.md`): Zellen mit ID und mit Anzeigewert gemischt, zwei Quellen für Abhängigkeiten, Regeln auf Zeilenebene, unvollständige Felddefinitionen.

## Entscheidung
1. Das Master-Workbook hat feste Blätter und Kopfzeilen (`SHEETS`) und eine Formatversion (`Projekt`).
2. **Eine Quelle je Aussage:** Spalte ↔ Felddefinition 1:1; Beziehungen nur im Blatt `Abhängigkeiten` (die Spalte „Vorgänger“ ist abgeleitet).
3. **Zellen enthalten Anzeigewerte** (lesbar in Excel); stabile Listen-IDs stehen in `Wertelisten` und werden beim Import aufgelöst. Mehrdeutige Anzeigewerte sind Fehler.
4. **Berechnete Werte werden beim Import neu berechnet**; Abweichungen sind Fehler. Formeln sind eine begrenzte Sprache (ADR 0018), Regex eine geprüfte Teilmenge (Länge, keine Rückverweise, kein Lookaround, keine verschachtelten Quantoren).
5. **Vertrauen:** Rückläufer (Excel-Dateien) sind nicht vertrauenswürdig. Ausgangsstand, Feldumfang und Reservierungen stammen aus der lokalen Datenbank, nicht aus der Datei. Blattschutz ist Schutz vor Versehen, keine Sicherheit.
6. Fehler (`error`) verhindern die Übernahme; Warnungen werden angezeigt. Nichts wird stillschweigend verworfen.

## Verworfen
- IDs in den Zellen: schwer lesbar für Excel-Nutzer, bricht Umbenennen.
- Beide Quellen für Abhängigkeiten gleichberechtigt: führt zwingend zu Abweichungen (im Konzept bereits eingetreten).

## Folgen / Grenzen
Echte XLSX-Dateien, native Datums- und Validierungsfunktionen und Excel-Versionen sind nicht geprüft (Phase B/C). Der Vertrag kann sich dort ändern; Änderungen brauchen eine Formatversion und Migration.
