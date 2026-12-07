# V2: Excel-Vertrag des Master-Workbooks (Entwurf, Phase A)

> **Teilweise ersetzt** durch `22-excel-formatvertrag.md` (Stand nach Phasen I, J, K, P). Dieses Dokument bleibt als Entwurfsstand der Phase A erhalten; bei Widerspruch gilt das neuere.

Ausführbar: `checkMaster` in `src/domain/v2/contract.ts`. Beispiel: `tests/fixtures/v2/demo-master.json`. Formatversion **2**. Dies ist die Blatt- und Spaltenfestlegung, **kein** Excel-Export: den schreibt Phase C.

## Blätter
Pflicht: `Projekt`, `Arbeitspakete`, `Felddefinitionen`, `Wertelisten`, `Nummernkreise`, `Regex-Regeln`, `Formeln`, `Regeln`, `Abhängigkeiten`, `Meilensteine`, `Delegationen`, `Historie`, `Eingabelayout`. Optional: `Themenblöcke`, `Kanban-Einstellung`, `Sprint-Zuordnung`, `Sprints`, `Kanban`, `Adressaten`, `Risiken`, `Planung`, `Feiertage`, `Delegation Ursprung`, `Delegation Muster`. Das Blatt `Adressaten` darf als vierte Spalte `ID` (A1, A2 …) haben; ohne sie werden IDs vergeben. Kopfzeilen sind exakt festgelegt (Reihenfolge und Text, siehe `SHEETS`).

## Regeln des Vertrags
1. **Spalte ↔ Feld:** Jede Spalte in `Arbeitspakete` hat genau eine Zeile in `Felddefinitionen` (über den Namen) und umgekehrt. Genau ein Feld ist vom Typ `Auto-ID`.
2. **Listenwerte:** Die Zelle enthält den **Anzeigewert**; er muss in der Liste eindeutig sein. Die stabile Eintrags-ID steht in `Wertelisten` und wird beim Import aufgelöst. Umbenennen ändert die ID nicht. Inaktive Einträge: Warnung. Abhängige Listen (Person → Team): die übergeordnete ID muss zum Wert im Elternfeld passen.
3. **Regex:** höchstens 200 Zeichen, gültig, ohne verschachtelte Quantoren, Alternative unter Quantor, Rückverweise und Lookaround. Werte, die ein Feld-Muster verletzen, sind Fehler.
4. **Nummernkreise:** Schema aus `{YYYY}` und `{SEQ:n}` (mindestens ein `SEQ`); Zähler ≥ höchste vergebene Nummer; Reservierungsbereich liegt hinter dem Zähler und gehört zu einer Delegation; Bereiche eines Kreises überlappen nicht.
5. **Formeln:** Zahlen, `[Feldname]`, `+ − * /`, Klammern. Kein Code. Gespeicherte Werte werden **nachgerechnet**; Abweichung ist ein Fehler. Zielart `Feld` (Formelfeld) oder `Projekt` (Aggregation, in Phase B spezifiziert). Das Feld `Excel-Beispiel` ist Text; echte Excel-Formeln erzeugt Phase C nur, wenn sie äquivalent sind.
6. **Beziehungen:** Quelle der Wahrheit ist das Blatt `Abhängigkeiten`. Die Spalte „Vorgänger“ ist abgeleitet; Abweichung ist ein Fehler. Typen `EA`, `AA`, `EE`, `AE`; Versatz ganze Arbeitstage; Zyklen und Terminwidersprüche (EA: Nachfolger beginnt vor dem Ende des Vorgängers plus Versatz) werden gemeldet.
7. **Regeln:** Typen `Pflicht`, `Voraussetzung`, `Eindeutigkeit`, `Abhängige Auswahl`. Quelle und Ziel sind Feld-IDs (oder die Wörter `Vorgänger`, `Projekt`), nie einzelne Zeilen.
8. **Delegation:** Jedes Feld steht in genau einer Gruppe (`Bearbeitbar`, `Nur lesen`, `Weglassen`); eine ausgegebene Delegation braucht einen Ausgangsstand (`Delegation Ursprung`) und eine Ausgangsrevision. Vertrauenswürdig ist nur die lokale Baseline, nicht die Datei, die zurückkommt (ADR 0019).
9. **Eingabelayout:** Breiten `half` oder `wide`; fehlende Felder: Warnung.
10. **Datum und Zahl:** Zahlen als Zahlen, Datum als ISO-Text `JJJJ-MM-TT` (vorläufig; siehe Grenzen).

## Grenzen (nicht geprüft)
- Keine XLSX-Datei erzeugt oder gelesen, nichts in Excel geöffnet; native Datumszellen, Datenvalidierung, `REGEXTEST` und Blattschutz sind offen (Phase B/C).
- Blattschutz ist kein Zugriffsschutz; Zellwerte aus Rückläufern sind nicht vertrauenswürdig und werden neu geprüft.
- Importgrenzen für fremde Dateien (Formeln, Formatierung) werden in Phase C dokumentiert.
