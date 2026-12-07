# ADR 0024: KI-Assistent über einen internen MCP-Server

Status: angenommen für Etappe 1 und den lesenden Teil von Etappe 2 (Epic #19).

## Entscheidung
- Der MCP-Server läuft **im Dienstprozess** neben `AppService`. Er öffnet keinen Port und startet keinen Prozess.
- Er spricht JSON-RPC 2.0 mit `initialize`, `ping`, `tools/list` und `tools/call`. Dafür wird **keine zusätzliche Abhängigkeit** eingebunden. Sobald ein externer Client oder Streaming nötig ist, wird auf das offizielle MCP-SDK umgestellt.
- Werkzeuge rufen nur `AppService` und den Regelkern auf. Kein SQL, keine Shell, keine Dateipfade; Antworten sind seitenweise begrenzt und enthalten die Revision, wo sie eine Rolle spielt.
- `src/service/ai/inventory.ts` ordnet **jede** öffentliche Operation von `AppService` zu: angeboten, geplant oder ausgeschlossen mit Grund. Ein Test schlägt fehl, wenn eine Operation fehlt.
- Löschen, Wiederherstellen, Ordnerwahl und das Lesen beliebiger Dateien werden Modellen nie angeboten.
- Schreiben folgt erst mit Änderungsplan, Vorschau, Freigabe durch den Benutzer, Revisionsprüfung und Protokoll (Etappe 3). Bis dahin ist der Server ausschließlich lesend.

## Noch offen
Anbieteranbindung und Modellwahl, Speicherung der Zugangsdaten (vorgesehen: `safeStorage` im Hauptprozess), Chatfenster und Verlauf, Datenschutz- und Kostengrenzen. Diese Entscheidungen bekommen eigene ADRs, bevor sie umgesetzt werden.
