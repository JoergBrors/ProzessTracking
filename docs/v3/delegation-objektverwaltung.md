# Bidirektionale Excel-Delegation und Objektverwaltung

Entscheidungen: ADR 0030. Grundlage: ADR 0016 (Delegation), 0018 (Identitäten), 0023 (zentrale Dateninterpretation).

## Abnahmekriterien

| Nr. | Kriterium | Nachweis |
| --- | --- | --- |
| D1 | Bestehende Objekte, neue Objekte oder beides lassen sich in einer Datei ausgeben; Felder und Schritte sind je Feld „Ausfüllen“, „Nur lesen“, „Nicht mitgeben“. | `trash.test.mjs`, `objects.spec.cjs`, `delegation.test.mjs` |
| D2 | Neue Objekte: mit Nummernkreis über reservierte Nummern, sonst über vorbereitete leere oder beliebig viele weitere Zeilen mit selbst eingetragener Objekt-ID (höchstens 10.000 Objekte je Projekt). | wie oben |
| D3 | Dieselbe oder eine ergänzte Datei erzeugt beim erneuten Einlesen keine Dubletten. | `trash.test.mjs` |
| D4 | Fehlende ID, vorhandene ID und doppelte ID werden abgewiesen; gleicher Name ist eine „mögliche Dublette“ und nicht angehakt. | `trash.test.mjs` |
| D5 | Zwischenzeitliche Änderungen sind Konflikte; Prozessregeln und Felddefinitionen gelten wie bei Eingaben. | `delegation.test.mjs` |
| O1 | Einzeln, per Auswahl, gefiltert („Alle angezeigten auswählen“ meint alle Treffer) und vollständig löschen; die Anzahl steht an der Auswahl. | `objects.spec.cjs`, `trash.test.mjs` |
| O2 | Vor dem Löschen stehen Abhängigkeiten, Feldverweise, Zuordnungen und offene Delegationen da; abhängige Objekte bleiben. | `trash.test.mjs` |
| O3 | Papierkorb: einzeln und mehrfach wiederherstellen (alte Identität und Verknüpfungen), endgültig löschen. | `trash.test.mjs` |
| O4 | Alte Delegations- und Master-Dateien legen gelöschte Objekte nicht neu an. | `trash.test.mjs` |
| O5 | Löschen und Wiederherstellen sind transaktional, gesichert und in der Historie. | `trash.test.mjs` |

## Beispieldateien

`beispiele/delegation-ausgabe.xlsx` (ein vorhandenes Objekt und drei leere Zeilen) und `beispiele/delegation-rueckgabe.xlsx`
(dieselbe Datei mit einem neuen Objekt und einer Dublette), erfundene Demodaten, erzeugt mit `scripts/delegation-examples.mjs`.
Sie dienen der Ansicht: Einlesen lässt sich eine Datei nur in dem Projekt, das sie ausgegeben hat.

## Datenbank und Verträglichkeit

- Keine Schemaänderung (Schema bleibt 2). Neu ist der Metadaten-Eintrag `trash:<Projekt>`; Delegationsstände haben die
  zusätzlichen, freiwilligen Angaben `uuids`, `fresh`, `open`, `created`.
- Ältere Delegationsstände und -dateien werden wie bisher gelesen.
- Die Master-Excel hat im Blatt „Delegation-Baseline“ die zusätzliche letzte Spalte „Neue Objekte“.

## Bekannte Grenzen

- Anhänge gibt es in ProzessTracking nicht; geprüft werden Verknüpfungen, Zuordnungen, Feldverweise und Delegationen.
- Der Papierkorb steht nicht in der Master-Excel. Ein daraus neu angelegtes Projekt kennt die Löschungen nicht.
- `.ptdb`-Dateien und Sicherungen enthalten den Papierkorb. „Endgültig löschen“ entfernt die Werte aus dem Papierkorb,
  nicht aus der Änderungshistorie, aus früheren Sicherungen oder bereits weitergegebenen Dateien.
- Eine ältere Programmversion kennt den Papierkorb nicht und schützt dessen Objekt-IDs nicht.
- Eine neue Zeile kann ihre Objekt-ID nur bekommen, wenn die Datei sie noch nicht angelegt hat; danach bleibt die ID fest.
- Der Assistent darf Auswirkungen und Papierkorb nicht selbst bedienen (nur geplant: lesen); Löschen bleibt dem Benutzer.

- Weitere Zeilen einer offenen Datei haben keinen Zeilenschlüssel: Wird dort nach dem Einlesen die ID geändert, gilt die Zeile als neues Objekt.
