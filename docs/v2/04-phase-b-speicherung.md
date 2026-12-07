# V2 Phase B, Teil 2: Speicherung der Definitionen

Entscheidung und Begründung: [ADR 0021](../adr/0021-v2-definitions-storage.md). Das Datenbankschema bleibt Version 1; es gibt **keine Migration** und **keine Änderung der Oberfläche**.

## Was neu ist
| Teil | Datei | Inhalt |
|---|---|---|
| Typen und Prüfung | `src/domain/v2/definitions.ts` | `Definitions` (Felder, Listen, Einträge, Regex, Formeln, Nummernkreise), `validateDefinitions` (Verweise, Eindeutigkeit, Grenzen, Regex-Heuristik, Schema, Formelzyklen), `exprFromNames`/`exprToNames`, `checkCell` |
| Projektformat | `src/domain/model.ts`, `validate.ts` | optionales `defs`, geprüft beim Laden und Speichern |
| Speicher | `src/service/repository.ts` | `meta`-Schlüssel `defs:<uuid>` (gemeinsam mit Erklärungen und Tabelleneinstellung) |
| Dienst | `src/service/app-service.ts` | `setDefinitions(uuid, revision, defs)`, `issueNumber(uuid, revision, counterId, year)` |

Die Dienstmethoden sind **nicht** an die Oberfläche (IPC) angeschlossen; das macht der Designer im nächsten Teil.

## Nachgewiesen (`tests/unit/v2-persistence.test.mjs`)
- Definitionen bleiben nach Neustart, `.ptdb`-Export, Kopie, importierter Kopie, Strukturänderungen und Sicherung/Wiederherstellung erhalten; `null` entfernt sie.
- 11 ungültige Definitionen werden abgewiesen und lassen Projekt und Revision unverändert; veraltete Revision wird abgewiesen.
- Nummernkreis: Zähler und Revision ändern sich gemeinsam; ein veralteter Aufruf vergibt nichts; Überlauf ändert nichts.
- `checkCell`: Typ, Liste, abhängige Auswahl, Regex mit eigener Fehlermeldung, Pflicht, berechnete Felder; Felder ohne Definition verhalten sich wie in v1.
- Projekte ohne Definitionen sind unverändert.

## Nicht geprüft / offen
- Keine Oberfläche, kein Designer, keine Eingabeprüfung im `setValue`; keine Excel-Ausgabe der Definitionen (Phase C).
- Felder und Objekte bekommen bei Strukturänderungen neue UUIDs (siehe ADR 0021). Erst die Delegation und Beziehungen brauchen das behoben.
- Kein Test mit sehr großen Definitionen (5000 Listeneinträge) auf Leistung.
- Eine ältere App-Version ignoriert `defs` und würde sie bei einer Strukturänderung **verlieren**, weil sie das Projekt ohne `defs` neu schreibt. Ältere Versionen sollten daher V2-Projekte nicht bearbeiten (Hinweis für Phase H/Release).
