# Nachweismatrix zu `ki-definition.md`

„Getestet“ heißt: automatisierte Tests mit simuliertem Anbieter. **Mit einem echten Modell wurde nichts davon geprüft.**

## Befunde
| ID | Stand | Umsetzung und Nachweis | Offen |
|---|---|---|---|
| AI-CR-01 | umgesetzt, Modellprüfung offen | `prompt.ts`, `ai-design.test.mjs` | Einordnung mit echtem Modell (`scripts/ai-eval.mjs`) |
| AI-CR-02 | umgesetzt, getestet | `design.ts` | – |
| AI-CR-03 | umgesetzt, getestet | Felder, Regeln, Objektwerte, Hilfe, Gruppen, Breiten, Ressourcenstamm | Ressourcen: nur Name, Kapazität, Satz; keine Kalender |
| AI-CR-04 | umgesetzt, getestet | `gates.ts`, XLSX-Rundlauf | – |
| AI-CR-05 | umgesetzt, getestet | Herkunft, Status, Verlauf (letzte 10), Matrix in Dokumentation und Paket | keine eigene Ansicht am Projekt; entfällt mit dem Gespräch |
| AI-CR-06 | umgesetzt, getestet | alle Fragearten einschließlich Gruppen und Auswahl vorhandener Projekte, Vorlagen, Ressourcen; Auswirkung über Folgefragen und Zuordnungen | Auswirkung nur so genau wie die Zuordnung des Modells |
| AI-CR-07 | teilweise | Vorschau, Abhängigkeitsbild, Revisionsvergleich, Bearbeiten von Name, Ziel, Entfernen von Feldern | Bearbeiten von Regeln, Typen und Werten ohne Gespräch |
| AI-CR-08 | umgesetzt | Hilfe und Quelltextkommentar berichtigt | – |
| AI-CR-09 | teilweise | Szenario- und Dialogtests; Bewertungsskript | Skript nicht ausgeführt (braucht eigenen Zugang) |
| AI-CR-10 | teilweise | Entwurf in Etappen (`draft_update`), Schrittprotokoll (`operation_status`), Zustände über Neustart | keine selbsttätige Fortsetzung eines abgebrochenen Laufs |

## Referenzszenarien
| Szenario | Stand |
|---|---|
| E2E-001 bis 016 | je mindestens ein deterministischer Test (`ai-design.test.mjs`, `ai-scenarios.test.mjs`); sie prüfen Builder, Regeln, Dialog und Werkzeuge, nicht das Verhalten eines Modells |
| E2E-012 Widersprüche | Datumsfolge, Zeitraum, Kreise, unvollständige Fristregel; keine fachliche Widerspruchssuche |
| E2E-013 Leistung | Erzeugen, Anlegen und Übersicht bis 1000 Objekte; Darstellung in der Oberfläche nicht gemessen |
| E2E-014 Anbietervertrag | Responses- und Chat-Completions-Format simuliert |

## Weiterhin nicht umgesetzt
- Änderungen an bestehenden Projekten laufen über `project_extend` (Vorschau mit Regelprüfung des Bestands), nicht über den generischen Builder; vorhandene Definitionen lassen sich nicht ändern oder löschen.
- Hilfekapitel „Prozessprojekte entwerfen“ nutzt das Bild des Assistenten, kein eigenes Bild des Entwurfs.
