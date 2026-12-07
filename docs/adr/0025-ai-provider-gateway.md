# ADR 0025: Anbieteranbindung und Assistentenschleife

Status: angenommen (Epic #19, Etappe 2). Gegen simulierte Anbieter getestet, **noch nicht gegen echte**.

## Entscheidung
- **Ein Adapter** im Format „OpenAI Chat Completions“ für Microsoft Foundry (`<Projektendpunkt>/openai/v1`), OpenAI und Google Gemini (OpenAI-kompatibler Endpunkt). Kein Anbieter-SDK. Vertex AI und weitere Formate folgen bei Bedarf als eigene Adapter.
- Modelle werden abgefragt (Foundry: Deployments des Projekts). Ist die Abfrage nicht erlaubt, wird der Name von Hand eingegeben. Keine fest eingebauten Modellnamen.
- Ein Foundry-Endpunkt muss `https` auf einer Azure-Domäne sein; Weiterleitungen werden abgelehnt. Fehlertexte des Anbieters werden nicht durchgereicht. So gelangt der Schlüssel nicht an fremde Stellen oder in Meldungen.
- Die Assistentenschleife bietet nur die lesenden MCP-Werkzeuge an und begrenzt Runden, Aufrufe, Tokens und Ergebnisgröße. Kein Anbieterwechsel ohne Zutun des Benutzers.

## Noch offen
Speicherung der Zugangsdaten im geschützten Speicher des Betriebssystems, Anmeldung mit Entra ID, Streaming, Chatfenster, Einwilligung vor der ersten Übertragung und Anpassung von `docs/privacy.md`. Bis dahin ruft die Anwendung keinen Anbieter auf: Kein Teil der Oberfläche oder des Dienstes verwendet diese Module.
