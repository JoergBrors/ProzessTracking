# ADR 0021: V2, Speicherung der Definitionen (ändert ADR 0020)

Status: Entwurf (Phase B Teil 2, 06.12.2026), zur Abnahme. Epic #5.

## Kontext
ADR 0020 sah ein Datenbankschema 2 mit neuen Tabellen vor. Beim Umsetzen hat sich gezeigt: `Repository.replace()` löscht das Projekt und schreibt es **vollständig neu**, dabei werden die UUIDs von Feldern, Objekten und Zellen neu vergeben (`insertProject`). Tabellen mit Fremdschlüssel auf Felder oder Projekt würden bei jeder Strukturänderung (Spalte hinzufügen, Umbenennen, Layout, Erklärungen, Regeln) mitgelöscht. Nur reine Wertänderungen (`setCell`) lassen die UUIDs unberührt.

## Entscheidung
- Die V2-Definitionen (Feldtypen, Listen, Regex, Formeln, Nummernkreise) sind ein optionaler Teil von `ProjectData` (`defs`) und liegen wie Erklärungen und Tabelleneinstellung als JSON im Schlüssel `defs:<uuid>` der Tabelle `meta`.
- **`SCHEMA_VERSION` bleibt 1.** Keine Migration, kein neues Schema. Dadurch bleiben Datenbanken, `.ptdb`-Dateien, JSON-Backups und Sicherungen in beide Richtungen kompatibel: eine ältere App ignoriert den Schlüssel.
- Felder werden über den **Spaltenindex** referenziert (Spalten werden nur angehängt), Formeln über `[#3]` statt über den Namen, damit Umbenennen nichts bricht.
- Zähler und Objekt ändern sich in derselben Transaktion (`update` → `replace`), die Revision schützt vor gleichzeitigen Änderungen.
- Eingabeprüfung (`checkCell`) ist reine Domänenlogik; sie ist **noch nicht** an `setValue` angeschlossen, weil das sichtbares Verhalten ändert (Hilfe, Bilder, Handbuch).

## Folgen und offene Punkte
- **Stabile IDs (ADR 0018) sind für Felder und Objekte noch nicht erreicht:** Nach jeder Strukturänderung haben sie neue UUIDs. Für Dreiwege-Abgleich der Delegation (Phase D) und Beziehungen zwischen Objekten (Phase E) muss `replace` die UUIDs erhalten. Das ist ein eigener, riskanter Umbau der Sicherungsgrundlage und wird dort mit `recovery`/`retention`-Tests gemacht.
- Relationale Abfragen (Beziehungen, Termine, Portfolio) brauchen später Tabellen. Dann gilt ADR 0020 mit dem dann bekannten Bedarf neu.
- Größe: JSON in `meta`, Grenzen in `LIMITS` (z. B. 5000 Listeneinträge, 250 Felder).

## Verworfen
- Schema 2 jetzt: wäre bei jedem `replace` gelöscht worden oder hätte den Umbau der UUID-Vergabe erzwungen.
