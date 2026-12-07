# ADR 0025: Anbieteranbindung und Assistentenschleife

Status: angenommen (Epic #19, Etappe 2). Gegen simulierte Anbieter getestet, **noch nicht gegen echte**.

## Entscheidung
- Microsoft Foundry (`<Endpunkt>/openai/v1`) und OpenAI über die **Responses API** mit `store: false`; neuere Modelle verlangen sie für Werkzeugaufrufe (07.12.2026 am Foundry-Endpunkt aufgetreten). Google Gemini über den OpenAI-kompatiblen Chat-Completions-Endpunkt. Kein Anbieter-SDK. Vertex AI und weitere Formate folgen bei Bedarf als eigene Adapter.
- Modelle werden abgefragt (Foundry: Deployments des Projekts). Ist die Abfrage nicht erlaubt, wird der Name von Hand eingegeben. Keine fest eingebauten Modellnamen.
- Ein Foundry-Endpunkt muss `https` auf einer Azure-Domäne sein; Weiterleitungen werden abgelehnt. Von Fehlern des Anbieters werden nur die kurzen Kennungen (Code, Parameter) angezeigt, keine Texte. So gelangt der Schlüssel nicht an fremde Stellen oder in Meldungen.
- Die Assistentenschleife bietet nur die lesenden MCP-Werkzeuge an und begrenzt Runden, Aufrufe, Tokens und Ergebnisgröße. Kein Anbieterwechsel ohne Zutun des Benutzers.

## Noch offen
Streaming, eigenes Chatfenster. Schlüsselspeicherung, Einwilligung und Ansicht „Assistent“ sind umgesetzt (`src/main/ai.ts`).

## Nachtrag (Vorgaben des Eigentümers)
Gespräche werden gespeichert und dürfen in der Sicherung liegen. Eine Anmeldung über eine Entra-ID-App-Registrierung wird nicht gebaut; es bleiben API-Schlüssel oder ein von Hand eingefügtes Token.
