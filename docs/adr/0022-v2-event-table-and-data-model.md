# ADR 0022: Ereignistabelle und Strategie des Datenmodells

Status: angenommen (07.12.2026), Teil 1 umgesetzt.

## Kontext
Statusereignisse lagen als wachsende Liste im JSON der Beziehungen (`rel:<uuid>`). Jede Eingabe schrieb die ganze Liste neu; Herkunft, Revision und stabile Verweise fehlten.

## Entscheidung
- Schema 2: Tabelle `status_event` (Projekt-, Ereignis-, Objekt- und Feld-UUID, Objekt-ID, Spalte, Vorher, Nachher, Zeitpunkt, Revision, Quelle). Ereignis und Wert werden in derselben Transaktion geschrieben; vorhandene Zeilen werden bei Änderungen nicht neu geschrieben.
- Migration 1 → 2 übernimmt die bisherigen Einträge mit Quelle „Bestand“, nach einer Kopie der Datenbank.
- Die Domänenregeln sehen die Ereignisse weiter als `rel.statusLog`; die Master-Excel führt sie vollständig im Blatt „Statusereignisse“.
- Quellen: Eingabe, Änderung (Tabelle, Board, Sammeländerung), Delegation, Master-Merge, Excel-Import, Import, Bestand.

## Strategie für weitere Daten
Relationale Tabellen für Daten, die oft wachsen, historisiert oder projektübergreifend abgefragt werden (Ereignisse; später globale Stammdaten, Programme, Portfolios, projektübergreifende Abhängigkeiten und Ressourcen). JSON bleibt für projektbezogene Konfiguration und Layout. Delegationsstände und Reservierungen bleiben vorerst JSON: Ihre Menge ist durch die ausgegebenen Aufträge begrenzt.

## Folgen und Grenzen
- Dateien aus Schema 1 bleiben lesbar. Ältere App-Versionen können `.ptdb`-Dateien aus Schema 2 nicht öffnen.
- Statuswerte werden über ihren Namen geführt; stabile Status- und Board-IDs gibt es noch nicht.
- Erfasst wird die Statusspalte des Boards.
