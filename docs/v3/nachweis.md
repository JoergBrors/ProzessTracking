# Nachweismatrix zu `ki-definition.md`

„Getestet“ heißt: automatisierte Tests mit simuliertem Anbieter. **Mit echtem Modell** wurde nur die Modellprüfung ausgeführt (vom Eigentümer, `gpt-6.2-sol`, Prompt 3.4.0): 4 von 4 Fällen bestanden, zwei davon erst im zweiten Entwurfsversuch. Sie prüft die Art des Ergebnisses, nicht die fachliche Güte. Die dabei genannten Ablehnungsgründe sind in 3.4.1 berücksichtigt, noch ohne neuen Lauf.

## Befunde
| ID | Stand | Umsetzung und Nachweis | Offen |
|---|---|---|---|
| AI-CR-01 | umgesetzt, Modellprüfung offen | `prompt.ts`, `ai-design.test.mjs` | Einordnung mit echtem Modell (`scripts/ai-eval.mjs`) |
| AI-CR-02 | umgesetzt, getestet | `design.ts` | – |
| AI-CR-03 | umgesetzt, getestet | Felder, Regeln, Objektwerte, Hilfe, Gruppen, Breiten, Ressourcenstamm mit Stunden je Tag und Wochentagen | Abwesenheiten |
| AI-CR-04 | umgesetzt, getestet | `gates.ts`, XLSX-Rundlauf | – |
| AI-CR-05 | umgesetzt, getestet | Herkunft, Status, Verlauf (letzte 10), Matrix in Dokumentation, Paket und unter „Struktur“; bleibt beim Projekt | – |
| AI-CR-06 | umgesetzt, getestet | alle Fragearten einschließlich Gruppen und Auswahl vorhandener Projekte, Vorlagen, Ressourcen; Auswirkung über Folgefragen und Zuordnungen | Auswirkung nur so genau wie die Zuordnung des Modells |
| AI-CR-07 | umgesetzt, getestet | Vorschau, Abhängigkeitsbild, Revisionsvergleich, Bearbeiten von Typen, Regeln, Fristen und Objektwerten | neue Bedingungen und Felder nur über das Gespräch |
| AI-CR-08 | umgesetzt | Hilfe und Quelltextkommentar berichtigt | – |
| AI-CR-09 | teilweise | Szenario- und Dialogtests; Bewertungsskript | fachliche Bewertung der Entwürfe |
| AI-CR-10 | umgesetzt, getestet | Entwurf in Etappen, Schrittprotokoll, Zustände über Neustart, unbeantwortete Frage mit „Erneut senden“ | bewusst kein selbsttätiges Senden an den Anbieter; nicht für Internetsuche und externe Server |

## Referenzszenarien
| Szenario | Stand |
|---|---|
| E2E-001 bis 016 | je mindestens ein deterministischer Test (`ai-design.test.mjs`, `ai-scenarios.test.mjs`); sie prüfen Builder, Regeln, Dialog und Werkzeuge, nicht das Verhalten eines Modells |
| E2E-012 Widersprüche | Datumsfolge, Zeitraum, Kreise, unvollständige Fristregel; keine fachliche Widerspruchssuche |
| E2E-013 Leistung | Erzeugen, Anlegen und Übersicht bis 1000 Objekte; Oberfläche mit 1000 Objekten und 30 Schritten gemessen (`performance.spec.cjs`, auf dem Entwicklungsrechner rund 0,5 s bis zur Objektliste) |
| E2E-014 Anbietervertrag | Responses- und Chat-Completions-Format simuliert |

## Weiterhin offen
- **Fachliche Güte mit echtem Modell** (AI-CR-01, AI-CR-09): Entwürfe in der Anwendung durchsehen, insbesondere das NE4-Szenario.
- Fachliche Widerspruchssuche und die Genauigkeit der Zuordnung Anforderung → Element hängen am Modell.

## Bewusst anders als beschrieben
- Änderungen an bestehenden Projekten laufen über `project_extend` (einschließlich Definitionen ändern und Regeln entfernen, mit Prüfung des Bestands), nicht über eine zweite Fassung des Builders.
- Der Assistent löscht keine Felder, Objekte oder gespeicherten Werte.
