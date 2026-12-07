# ADR 0024: KI-Assistent über einen internen MCP-Server

Status: angenommen für Etappe 1 und den lesenden Teil von Etappe 2 (Epic #19).

## Entscheidung
- Der MCP-Server läuft **im Dienstprozess** neben `AppService`. Er öffnet keinen Port und startet keinen Prozess.
- Er spricht JSON-RPC 2.0 mit `initialize`, `ping`, `tools/list` und `tools/call`. Dafür wird **keine zusätzliche Abhängigkeit** eingebunden. Sobald ein externer Client oder Streaming nötig ist, wird auf das offizielle MCP-SDK umgestellt.
- Werkzeuge rufen nur `AppService` und den Regelkern auf. Kein SQL, keine Shell, keine Dateipfade; Antworten sind seitenweise begrenzt und enthalten die Revision, wo sie eine Rolle spielt.
- `src/service/ai/inventory.ts` ordnet **jede** öffentliche Operation von `AppService` zu: angeboten, geplant oder ausgeschlossen mit Grund. Ein Test schlägt fehl, wenn eine Operation fehlt.
- Löschen, Wiederherstellen, Ordnerwahl und das Lesen beliebiger Dateien werden Modellen nie angeboten.
- Schreiben nur mit Änderungsplan, Vorschau und Freigabe durch den Benutzer (siehe Nachtrag). Kein Werkzeug schreibt selbst.

## Nachtrag: Schreiben mit Freigabe (Etappe 3, erster Teil)
Das Werkzeug `change_propose` prüft bis zu 50 Wertänderungen mit derselben Prüfung wie die Eingabe von Hand und schreibt nichts. Übernehmen kann nur der Benutzer; dafür gibt es kein Werkzeug. Übernommen wird der im Dienst gemerkte Plan, einmalig, revisionsgebunden, nach Sicherung, in einer Transaktion und mit Verlaufseintrag. Neue Objekte, Felder und Regeln sind noch nicht vorschlagbar.

## Nachtrag: Project Builder (erster Teil)
`project_draft` nimmt einen typisierten Entwurf an. `src/domain/v2/draft.ts` baut daraus deterministisch ein Projekt (Arbeitspakete, Phasen als Themenblöcke, Ende-Anfang-Vorgänger, Risiken ohne benannten Verantwortlichen, Planung ab dem Erstellungstag) und prüft es; der Dienst prüft zusätzlich den Weg über die Blätter der Master-Excel (nicht die XLSX-Datei). Angelegt wird nur durch den Benutzer. Kosten, Ressourcen, Termin-Meilensteine, eigene Felder und Dateipakete sind noch nicht enthalten.

## Nachtrag: Ergänzen und Ressourcen
`project_extend` fügt Arbeitspakete, Vorgänger, Ressourcen und Zuordnungen hinzu und entfernt oder überschreibt nichts. Vorschau, Revisionsbindung, Sicherung und Freigabe wie bei Wertänderungen. Bei Objekt-IDs aus einem Nummernkreis werden keine Pakete angelegt.

## Nachtrag: Meilensteine, Kosten, Auswertung
Meilensteine nur mit Datum, Kostenpositionen nur mit Betrag; ob beides vom Benutzer stammt, kann der Code nicht prüfen, die Vorschau zeigt es zur Bestätigung. `project_analysis` liefert die berechneten Werte des Regelkerns, begrenzt je Liste.

## Nachtrag: Dateien
`file_offer` merkt nur Art und Projekt. Den Pfad wählt der Benutzer im Speicherdialog des Hauptprozesses; Modell und Fenster sehen ihn nicht. Das ZIP-Paket enthält Master-Mappe, Projektdatei und Hinweistext; geprüft werden Felder und Werte der Projektdatei und der Master-Blätter, nicht das Einlesen der XLSX-Datei und nicht Struktur oder Management-Daten.

## Nachtrag: Rücklesen des Pakets
`src/service/master-check.ts` liest die erzeugte XLSX-Datei und vergleicht Felder, Werte, Schritte, Struktur, Risiken, Ressourcen, Budget und Meilensteine. Es ist ein eigener Leser für das eigene Format, nicht der Import-Leser des Fensters.
