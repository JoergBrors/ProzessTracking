# Nachweismatrix zu `ki-definition.md`

„Getestet“ heißt: automatisierte Tests mit simuliertem Anbieter. Mit einem echten Modell wurde nichts davon geprüft.

## Befunde
| ID | Stand | Umsetzung und Nachweis | Offen |
|---|---|---|---|
| AI-CR-01 | umgesetzt, Modellprüfung offen | `prompt.ts`; `ai-design.test.mjs` (Module) | Bewertung der Einordnung mit echtem Modell |
| AI-CR-02 | umgesetzt, getestet | `design.ts`; NE4-Tests | – |
| AI-CR-03 | teilweise | Felder, Typen, Listen, Schritte, Regeln, Objektwerte, Hilfe, Gruppen | Feldbreiten, Ressourcenstammdaten mit Kapazität und Satz |
| AI-CR-04 | umgesetzt, getestet | `gates.ts`, `extend.ts`, XLSX-Rundlauf | – |
| AI-CR-05 | teilweise | `requirements.ts`: Herkunft, Status, Zuordnung, Neustart | Verlauf je Anforderung; Ansicht der Rückverfolgung nach der Anlage |
| AI-CR-06 | teilweise | Formular, Prüfung, Folgefragen, Widerspruch bei Datumsfolge | Auswahl von Stammdaten, Projekten, Vorlagen; wiederholbare Gruppen; Wirkungsanalyse nur über Zuordnungen |
| AI-CR-07 | teilweise | Vorschau mit Schritten, Feldern, Objekten, Annahmen | grafische Abhängigkeiten; Vergleich der Revisionen in der Oberfläche; Bearbeiten ohne Gespräch |
| AI-CR-08 | umgesetzt | Hilfe und Quelltextkommentar zu Gates berichtigt | – |
| AI-CR-09 | teilweise | deterministische Szenario- und Dialogtests | Prompt-Bewertungen mit echtem Modell |
| AI-CR-10 | teilweise | gespeicherte Dialogzustände und Entwurfsrevisionen | gespeicherte mehrstufige Vorgänge, `operation_status` |

## Referenzszenarien
| Szenario | Stand |
|---|---|
| E2E-002 NE4 | Builder und Regeln getestet (100 Objekte, 5 Wellen, über 80 Schritte, 25 Gruppen); keine Demoversion als Test; Gespräch mit echtem Modell offen |
| E2E-007 Teamfrist, 009 Fristenänderung, 010 Neustart, 011 XLSX | getestet |
| E2E-008 dynamische Fragen | getestet |
| E2E-012 Widersprüche | teilweise (Datumsfolge, Kreise) |
| E2E-013 Leistung | nur Erzeugung von 1000 Objekten; Oberfläche nicht gemessen |
| E2E-014 Anbietervertrag | nur die bisherigen Anbietertests |
| E2E-016 nicht Unterstütztes | teilweise (Liste im Entwurf und in den Fähigkeiten) |
| E2E-001, 003–006, 015 | keine eigenen neuen Tests |

## Weitere nicht umgesetzte Teile
- Exportpaket mit Datenwörterbuch, Anforderungsmatrix und Prüfbericht (die Prozessdokumentation ist eine eigene PDF-Datei).
- Entwurf und Vergleich für Änderungen an bestehenden Projekten über den generischen Builder.
- Eigene Hilfekapitel und Entwicklerdokumentation über ADR 0026 hinaus.
