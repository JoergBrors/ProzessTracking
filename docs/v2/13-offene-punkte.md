# V2: Gesamtübersicht der offenen Punkte (Stand nach Phase H, ergänzt um Kalender und Profile in der Mastervorlage)

Epic [#5](https://github.com/JoergBrors/ProzessTracking/issues/5). Grundlage sind die Phasen-Dokumente `00` bis `12` und `docs/soll-ist.md`. Alles Genannte ist **lokal** geprüft (`npm test`); auf GitHub läuft nach Vorgabe keine Aktion bei Push oder Pull Request, es gibt also **keine CI-Ergebnisse** zu den Pull Requests.

## 1. Pull Requests (alle Entwürfe, nichts gemergt)
Gestapelt; gemergt werden darf nur von unten nach oben und nur auf Freigabe.

| PR | Branch (Basis) | Inhalt |
|---|---|---|
| #6 | `feature/v2-phase-a` (main) | Phase A: Analyse, ADRs 0018–0020, Datenmodell, Excel-Vertrag |
| #7 | `feature/v2-phase-b` | B1: Regelkern (Feldtypen, Listen, Formeln, Nummernkreise) |
| #8 | `feature/v2-phase-b2` | B2: Speicherung der Definitionen (ADR 0021) |
| #9 | `feature/v2-phase-b3` | B3: Designer, Eingabeprüfung, Hilfe |
| #10 | `feature/v2-phase-c` | C: Mastervorlage Export und Import |
| #11 | `feature/v2-phase-d` | D: stabile UUIDs, reservierte Nummern in der Delegation |
| #12 | `feature/v2-phase-e` | E: Themenblöcke (PSP), Abhängigkeiten |
| #13 | `feature/v2-phase-f` | F: Terminplanung |
| #14 | `feature/v2-phase-g` | G: Kanban, Sprints, Backlog |
| #15 | `feature/v2-phase-h` | H: Profile, Berichte, Risiken, Portfolio |

**Noch zu entscheiden:** Merge-Reihenfolge, ob PRs einzeln oder gebündelt, Versionsnummer (bisher unverändert 0.9.2; „Versionsnummern erst nach Basisabnahme“), Release nur über einen Tag `v*`. Die Datei `docs/v2/01-datenmodell-und-migration.md` ist für die Definitionen durch ADR 0021 überholt.

## 2. Nicht geprüft (gilt für alle Phasen)
- **Echtes Excel:** Keine erzeugte Datei (Mastervorlage, Delegation, Berichte, Portfolio) wurde in Excel geöffnet; gelesen wird mit dem eigenen Leser. Datenvalidierung, `REGEXTEST`, Blattschutz-Verhalten, bearbeitete und neu gespeicherte Dateien sind offen.
- **Visuelle Referenzbilder** entstehen nur auf den CI-Runnern; Aussehen der neuen Ansichten ist nur per Screenshot im Handbuch und per Tests geprüft, nicht durch Sie von Hand.
- **Screenreader und Tastaturbedienung** der neuen Ansichten: axe (WCAG 2.0 bis 2.2 A/AA, hell und dunkel) läuft jetzt auch auf Felddefinitionen, Struktur, Termine, Agil, Berichte und Portfolio mit gefüllten Daten und findet keine Verstöße. Axe erkennt nur einen Teil der Barrieren: ein Test mit echtem Screenreader, Zoom 200 % und die Tastenreihenfolge in diesen Ansichten stehen aus.
- **Große Projekte:** Zuordnungstabellen (Struktur, Sprints) erzeugen je Objekt eine Auswahl; Terminberechnung und Berichte wurden nicht mit großen Datenmengen gemessen.
- **Windows- und macOS-Pakete, Store:** unverändert nicht Teil dieser Arbeit; die Zertifizierung des Stores ist seit dem 06.12.2026 ungeprüft (siehe `docs/store-release.md`).

## 3. Offene Punkte je Phase
**A/B (Regeln):** Projekt-Aggregationen als Formelzielart `Projekt` sind spezifiziert, aber nicht berechnet; temporäre IDs (vorläufige Nummern bis zur Vergabe) fehlen; Excel-`REGEXTEST` nicht gegen echtes Excel geprüft; Listen-IDs sind in Excel nicht stabil (Listen heißen im Blatt nach ihrem Namen); Bestandswerte werden bei neuen Definitionen nicht nachträglich geprüft.
**C (Mastervorlage):** Import verlustbehaftet: Gates der Prozessschritte, Namen der Nummernkreise, Hilfetexte, Tabellenansicht gehen verloren (Planungskalender, Feiertage und Profile mit Kennungen bleiben erhalten, Blätter `Planung`, `Feiertage`, `Adressaten` mit Spalte `ID`); Historie und Delegationen bleiben leer; Demos A und D haben keine Felddefinitionen; kein automatischer Master-Export „nach bestätigten Änderungen“ und kein Sync-Ordner (Epic-Punkt 4), Merge extern geänderter Master-Dateien mit Vorschau gibt es (nur Werte und neue Objekte; Konfigurationsänderungen werden nicht übernommen; nicht mit echtem Excel geprüft).
**D (Delegation):** Schrittregeln für neue Objekte aus der Rückgabe werden nicht geprüft; keine Oberfläche, um Reservierungen einzusehen oder zu schließen; verfallene Nummern werden nie freigegeben; Historie der Delegationen und mehrere Empfänger je Objekt fehlen; Empfänger, Frist, Status und Delegations-ID (Epic-Punkt 5) sind nicht als Daten geführt; Themenblockprofile für Delegation und Auswahl nach Team/Sprint fehlen; Datenminimierung in versteckten Blättern nicht gesondert geprüft. `replace` erhält UUIDs nur bei eindeutiger Zuordnung (gleicher Name/ID oder genau eine Umbenennung); eine ausdrückliche Zuordnung durch den Aufrufer fehlt.
**E (Struktur):** Reihenfolge der Themenblöcke nur durch Löschen und Neuanlegen änderbar; keine Grafik (PSP-Baum, Netzplan); Objekte lassen sich nicht löschen (kommt es, müssen Verweise bereinigt werden); die Spalte „Vorgänger“ der Konzept-Fixture wird nicht ausgewertet.
**F (Termine):** Keine Gantt-Grafik, keine Ressourcen, keine Ist-Termine und kein Neuplanen; „spätestes Ende“ nur für feste Meilensteine; ein Kalender für alle Objekte, Feiertage von Hand (in der Mastervorlage enthalten); Planungsergebnis wird nicht in Zellen geschrieben und nicht mit den Fristregeln der Prozessschritte oder den Sprints abgeglichen.
**G (Agil):** Keine Story Points, kein Burndown, keine Backlog-Rangfolge, keine Sprint-Kapazität; nur ein Board je Projekt; kein Ziehen und Ablegen (bewusst); neue Statuswerte erzeugen keine Spalte; das WIP-Limit kann über Tabelle, Import oder Delegation überschritten werden (Anzeige „Limit überschritten“).
**H (Berichte):** Keine Berechtigungen, Benutzer, Anmeldung oder Verschlüsselung (bewusst: Einzelplatz, Profile begrenzen nur den Dateiinhalt); kein Budget-/Kostenreporting, keine Ressourcen, keine Diagramme, kein PDF, keine automatische Erzeugung; Profile mit unbekanntem Scope werden beim Import nicht übernommen, die Oberfläche nennt sie nach dem Import beim Namen (durch einen End-to-End-Test abgesichert); Abschnitte und Felder eines Profils sind in Excel nur über Namen angegeben; Portfolio ohne Programmebene, Ampel-Schwellen und projektübergreifende Abhängigkeiten.

## 4. Anforderungen des Epics ohne Umsetzung
Aus der Beschreibung von #5 ist **nicht** umgesetzt: Portfolio-/Teilprojekt-Ebenen als eigene Objekte (nur Themenblöcke im Projekt), Ressourcen, Kalender je Team, Methode „Scrum“ mit Rollen (Product Owner, Scrum Master), Konfiguration der Adressaten-Rollen (Lenkungskreis, QM/Security, Lieferanten/Kunden als Voreinstellungen), Delegation mit Auswahl nach Team/Sprint/Teilprojekt und Profilen, vollständige Wiederherstellung **allein aus XLSX** (Punkt 4 des Epics; heute nur teilweise, siehe C), Designer für Regeln (Prozessregeln bleiben in „Prozessvorlage“) und Vorlagen, automatische Master-XLSX nach Änderungen, Mehrbenutzerbetrieb (bewusst ausgeschlossen).

## 5. Technische Schulden und Beobachtungen
- Die Nummern der Ansichten sind zentral: `src/domain/views.ts` (`VIEW_DEFS`, `viewIndex`) liefert Reihenfolge, Namen, Hilfekapitel und Projektpflicht für Navigation, Menü, Tour, Hilfe und Seitenwechsel. Nur die e2e-Tests führen ihre Listen der Ansichtsnamen bewusst unabhängig weiter (`features.spec.cjs`, `windows-ui.spec.cjs`).
- Die Navigation hat 14 Einträge; Tastenkürzel `Strg+10` und höher sind nicht verlässlich.
- Mehrere e2e-Tests waren sporadisch unzuverlässig (Dialog-Ereignis, Messen vor dem Zeichnen); zwei wurden gehärtet, die Ursache des Dialog-Verhaltens ist nicht belegt. Andere Tests nutzen noch dieselbe Dialog-Technik.
- `Repository.replace()` schreibt weiter das ganze Projekt neu; nur `setCell` ändert gezielt.
- V2-Daten liegen als JSON in `meta` (`defs:`, `rel:`); relationale Abfragen oder sehr große Projekte würden Tabellen brauchen (ADR 0020/0021).
- Dateiendungen und Zeilenenden: die Arbeitskopie meldet bei jedem Commit „LF wird zu CRLF“; es gibt keine `.gitattributes`-Regel dafür.

## 6. Empfohlene nächste Schritte (zur Entscheidung, nichts davon begonnen)
1. Draft-PRs von Ihnen sichten lassen und eine Merge-Reihenfolge festlegen.
2. Excel-Prüfung mit echtem Excel (Mastervorlage, Delegation, Bericht) durch Sie oder eine Testperson; daraus Importgrenzen dokumentieren.
3. Erledigt (Commits dcc1740, 646686d auf `feature/v2-phase-h`): Phase-F-Kalender in den Blättern `Planung` und `Feiertage`; Profil-IDs bleiben über die optionale Spalte `ID` im Blatt `Adressaten` erhalten (ältere Dateien ohne sie gelten weiter); übersprungene Profile werden beim Import benannt. Die Profile selbst standen seit Phase H in der Mastervorlage.
4. Erledigt: axe-Prüfung der neuen Ansichten. Offen: Test mit einem echten Screenreader, Zoom 200 % und Tastatur.
5. Erledigt: Ansichten-Nummern zentralisiert.

## 7. Nachtrag nach den Phasen I, J, K und P (Branch `feature/v2-completion`)
Die Abschnitte 1 bis 6 beschreiben den Stand nach Phase H; maßgeblich für den aktuellen Stand sind `14-soll-ist-matrix.md`, `19-rest-roadmap.md` und `20-implementierungsstatus.md`. Seit Phase H geändert:
- **C/J (Mastervorlage):** Gates, Nummernkreis-Namen, Hilfetexte, Tabellenansicht, Listenkennungen, Delegationsbaselines und Historie bleiben im Roundtrip erhalten; automatischer Master-Export und Merge externer Änderungen sind umgesetzt (Abschnitt 3 „C“ ist insoweit überholt). Offen: Stammdaten über das Projekt hinaus, Merge von Konfigurationsänderungen.
- **D (Delegation):** vertrauenswürdige Baseline, Reservierungsprüfung, atomare Ausgabe (F01 bis F07). Phase L: Cockpit, Empfänger, Fristen, Widerruf, Themenblock-/Sprint-Auswahl umgesetzt (`23-delegationsarchitektur.md`). Offen: mehrere Empfänger je Objekt. Phasen M, N, O teilweise umgesetzt (`29-phasen-l-bis-o.md`, Grenzen dort).
- **K:** native Excel-Funktionen der Mastervorlage (Dropdowns, Datenüberprüfung, bedingte Formatierung, Profile), siehe `16-excel-kompatibilitaet.md`; nicht in echtem Excel geprüft.
- **P:** Navigation in fünf Gruppen (die Reihenfolge der Ansichten und der Tastenkürzel hat sich geändert), Demo-Katalog, Performance (zwei quadratische Engpässe behoben, `26-performance.md`), Tooltip-Prüfung.
- **Neu bekannt:** Stammdaten und Historie gelten je Projekt; Excel-Tabellen (ListObject) und Zellformeln fehlen; Import fremder Dropdowns fehlt; Rückläufer- und Konfliktbeispiele der Demos fehlen.

## 8. Auftrag „Funktionale Fertigstellung“ – Stand 07.12.2026
Umgesetzt: Terminverfolgung und Projekt-Meilensteine; native Excel-Tabellen und Zellformeln für Formelfelder auf Zahlenfeldern; Datums- und Fristregeln in der Delegationsdatei; Auslastung über die Zeit; Kosten je Ebene; Kanban-Durchflusskennzahlen aus der Historie; Hinweis auf überschneidende Delegationen.

Offen (nicht begonnen, sofern nicht anders genannt):
- Excel: Übernahme vorhandener Excel-Konfiguration (Dropdowns, benannte Bereiche, Prüfungen, Tabellen, Formeln); Konfigurations-Merge aus der Master-Excel; Schutz noch nicht eingelesener externer Änderungen und stabiler Dateiname über das Vorhandene hinaus; weitere Formelarten.
- Projektübergreifende Stammdaten mit Gültigkeitsbereichen.
- Delegation: Überschneidungen werden nur beim Ausgeben gemeldet (keine eigene Übersicht); nicht eindeutig einordenbare Rückläufer als Konflikt; Verwaltung der Reservierungen; feinere Rückgabezustände.
- Terminregeln in Arbeitstagen als Prozessregel; Meilensteine als Voraussetzung.
- Agil: historisches Burndown/Burnup, mehrere Boards; die Durchflusskennzahlen reichen nur so weit wie die Historie (höchstens 2000 Einträge) und stehen nicht in der Excel, Hybrid-Verknüpfungen.
- Programme und Portfolio mit gemeinsamen Meilensteinen, Ressourcen, Budgets.
- Vorlagenverwaltung (Versionen, Archiv, Im-/Export).
- Erweiterte Demos mit Delegations-, Konflikt- und Planungsbeispielen.
- Eigene Migrationstests für die in diesem Auftrag ergänzten Daten über echte Altdateien (die neuen Felder sind optional; Dateien ohne die neuen Spalten bestehen die Vertragsprüfung).

## 9. Stand nach dem Code-Review (07.12.2026)
Review und Korrekturen: `32-code-review.md`. Die Ergebnisblätter der Master-Datei und die Reservierungsverwaltung sind umgesetzt; Aussagen in Abschnitt 8 dazu sind überholt.
Aus der Restimplementierung sind **nicht begonnen**: projektübergreifende Stammdaten und Scopes, Konfigurations-Merge, Import vorhandener Excel-Dropdowns und -Prüfungen, erweiterte Formel-Engine, Programmmanagement, projektübergreifende Abhängigkeiten und Ressourcen, Portfolioaggregation, Prozessregeln in Arbeitstagen, historische Scrum-Kennzahlen, mehrere Kanban-Boards, hybride Planung, Vorlagenverwaltung, Überarbeitung der zwölf Demos samt Delegations- und Konfliktbeispielen. Migrationstests mit Dateien früherer Versionen und neue ADRs fehlen ebenfalls.

## 10. Stand nach dem zweiten Review (07.12.2026)
Siehe `33-code-review-2.md`. Aus Abschnitt 9 sind Terminregeln in Arbeitstagen, der Sprintverlauf, Migrationstests mit Dateien früherer Stände und ADR 0022 erledigt.
Weiterhin **nicht umgesetzt:** projektübergreifende Stammdaten und Scopes; Import vorhandener Excel-Dropdowns, benannter Bereiche, Prüfungen und Formeln; Konfigurations-Merge; erweiterte Formel-Engine; Programmmanagement; projektübergreifende Abhängigkeiten, Meilensteine und Ressourcen; Portfolioaggregation; mehrere Kanban-Boards mit stabilen Board- und Status-IDs; eigene Hybridlogik; versionierter Vorlagenmanager; Überarbeitung der zwölf Demos; Delegationsrückläufer- und Konfliktbeispiele.

## Offene Punkte für ein späteres Release
Entscheidung des Eigentümers (07.12.2026): Diese Punkte werden in einem späteren Release umgesetzt, sie sind nicht Teil des aktuellen Stands.

- Projektübergreifende Stammdaten und Scopes
- Import vorhandener Excel-Dropdowns, benannter Bereiche, Prüfungen und Formeln
- Konfigurations-Merge und erweiterte Formel-Engine
- Programmmanagement, Portfolioaggregation, projektübergreifende Abhängigkeiten, Meilensteine und Ressourcen
- Mehrere Kanban-Boards (mit stabilen Board- und Status-IDs) und eigene Hybridlogik
- Versionierte Vorlagenverwaltung
- Überarbeitete Demos mit Delegationsrückläufer- und Konfliktbeispielen
