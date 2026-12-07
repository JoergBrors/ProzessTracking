# ADR 0018: V2, stabile IDs und metadatengesteuertes Modell

Status: Entwurf (Phase A, 06.12.2026), zur Abnahme. Epic #5.

## Kontext
v1 kennt UUIDs für Projekt, Feld und Objekt, die fachliche ID getrennt, aber keine Felddefinitionen, Listen, Regeln oder Nummernkreise. Die Wiederherstellung allein aus Excel (Epic) verlangt, dass IDs im Austausch stabil bleiben.

## Entscheidung
1. Jede Entität hat eine unveränderliche, nie wiederverwendete technische ID (UUID). Fachliche Nummern (Nummernkreis) und Anzeigenamen sind davon getrennt und änderbar.
2. Zeilenposition, Spaltenposition und Anzeigewert sind **nie** Identität.
3. Metadaten (Felddefinitionen, Listen, Regex, Formeln, Regeln, Nummernkreise, Layout, Adressaten) sind Daten des Projekts, nicht Code. Ausdrücke sind eine kontrollierte Sprache ohne beliebigen Code (nur Zahlen, Feldverweise, `+ − * /`, Klammern in Phase A; Erweiterungen je Phase mit eigenem Test).
4. Zellwerte bleiben in der Datenbank Text (v1-kompatibel); die Typisierung liegt in der Domäne.
5. Eine Regel wird einmal definiert; Excel-Formeln werden daraus nur erzeugt, wenn sie äquivalent sind, sonst gilt ein sichtbarer Fallback.

## Verworfen
- Typisierte SQLite-Spalten je Feld: bricht die v1-Struktur und NE4, erschwert Schemaänderungen im laufenden Projekt.
- Anzeigewert oder Zeilennummer als Schlüssel: nicht stabil bei Umbenennen und Sortieren.

## Folgen
Migration nötig (ADR 0020). Der Domänenkern bleibt in `src/domain`; die Regeln sind für PoC und Desktop gleich testbar.
