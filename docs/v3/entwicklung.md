# Assistent: Hinweise für die Entwicklung

## Aufbau
| Teil | Datei |
|---|---|
| Systemprompt, versioniert | `src/service/ai/prompt.ts` |
| Werkzeuge (interner MCP-Server) | `src/service/ai/mcp.ts` |
| Gesprächsschleife, nachgeladene Werkzeuge | `src/service/ai/assistant.ts` |
| Gespräch, offene Vorschläge, Simulation | `src/service/ai/session.ts` |
| Fähigkeiten | `src/service/ai/capabilities.ts` |
| Generischer Entwurf, Änderungen am Entwurf | `src/domain/v2/design.ts` |
| Anforderungsdialog | `src/domain/v2/requirements.ts` |
| Wertregeln aus Namen | `src/domain/v2/gates.ts` |
| Formular und Vorschau | `src/renderer/view-design.ts` |

## Regeln
- Kein Werkzeug schreibt Projekte. Geschrieben wird nur in `session.apply` nach Bestätigung.
- Jede öffentliche Methode von `AppService` steht in `inventory.ts`; ein Test prüft das.
- Neue Werkzeuge: Liste `DEFERRED` und Auslöser in `assistant.ts`, bei Schreibwirkung die Ausnahmeliste in `ai-mcp.test.mjs`.
- Bei geändertem Prompt `PROMPT_VERSION` erhöhen und die Modellprüfung (`eval.ts`; in der App oder mit `node scripts/ai-eval.mjs`, das ohne Umgebungsvariablen eine lokale Seite öffnet) mit echtem Modell ausführen.

## Neue Angabe im Entwurf
1. In `design.ts` prüfen und in das vorhandene Datenmodell übersetzen.
2. Beschreibung des Werkzeugs `project_design` ergänzen.
3. Prüfen, dass `planDesign` den Weg über die Master-Excel besteht.
4. Test in `ai-scenarios.test.mjs`, Hilfe in `help-content.ts`.
