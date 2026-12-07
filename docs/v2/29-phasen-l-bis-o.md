# Phasen L bis O: Delegation, Planung, Agil, Management

Stand: Branch `feature/v2-completion`. Alle Funktionen sind ohne Schemaänderung der Datenbank abgelegt (Relationen `rel`, Delegationsstände `iss:`). Nicht in echtem Excel geprüft (`16-excel-kompatibilitaet.md`).

## Datenablage
`rel.mgmt` (`src/domain/v2/management.ts`, Prüfung `validateManagement`): `teams`, `profiles` (Delegationsprofile), `resources`, `assignments`, `budget`, `baselines`, `agile` (Punktefeld, Kapazität je Sprint, Product Owner, Scrum Master). Grenzen: 500 Einträge je Liste, 20 Baselines, Zahlen 0 bis 1e12. Zuordnungen verweisen auf vorhandene Objekte und Ressourcen; Kapazitäten auf vorhandene Sprints.

## Excel-Mastervorlage (optionale Blätter, Kopfzeile exakt)
| Blatt | Spalten |
|---|---|
| Teams | Team-ID, Name, Mitglieder |
| Delegationsprofile | Profil-ID, Name, Feldmodi (JSON: Feldname → omit, read, write) |
| Ressourcen | Ressourcen-ID, Name, Kapazität (Stunden), Satz je Stunde |
| Zuordnung | Objekt-ID, Ressourcen-ID, Stunden |
| Budget | Budget-ID, Position, Plan, Ist |
| Baselines | Baseline-ID, Name, Zeitpunkt, Objekt-ID, Start, Ende |
| Agil-Kennzahlen | Einstellung (Punktefeld, Product Owner, Scrum Master), Wert |
| Sprint-Kapazität | Sprint-ID, Kapazität (Punkte) |
| Delegation-Baseline (erweitert) | sechs optionale Schlussspalten: Empfänger, Auftrag, Frist, Profil, Verwaltungsstatus, Zurückgegeben |

Der Vertrag meldet unbekannte Objekte, Ressourcen und Sprints, negative oder nicht numerische Zahlen, ungültige Daten und ungültige Feldmodi (`mgmt-*`). Der Roundtrip ist durch `tests/unit/management.test.mjs` abgedeckt.

## Phase L – Delegation
Cockpit, Empfänger, Frist, Status, Widerruf, Teilrückgabe: `23-delegationsarchitektur.md`. Neu: **Teams** (Empfänger-Vorschläge im Delegationsdialog), **wiederverwendbare Profile** („Feldauswahl als Profil speichern …“, Auswahl „Profil“ im Dialog).

## Phase M – Planung
Ansicht „Termine“: **Gantt-Diagramm** (SVG, rote Balken = kritischer Pfad, höchstens 120 Zeilen, vollständige Tabelle darunter), **Netzplan** als Tabelle mit Vorgängern, Nachfolgern, Puffer und Kritisch-Kennzeichen, **Baseline** (speichern, mit aktuellem Plan vergleichen, Verschiebung des Endes in Tagen). Das Diagramm hat eine Textbeschreibung; die Werte stehen zusätzlich in Tabellen.

## Phase N – Agil
Ansicht „Agil“: **Story Points** aus einem frei gewählten Feld, **Kapazität je Sprint** mit Überplanungshinweis, **Burndown** je Sprint (Ideallinie und aktueller Stand; erledigt = Objekt in einer Board-Spalte, die als fertig gilt), **Velocity** (bestehend), Product Owner und Scrum Master als Angabe.

## Phase O – Management
Ansicht „Ressourcen“: Ressourcen, Zuordnung von Stunden, **Auslastung** (Überlastung gekennzeichnet), **Budget** mit Abweichung und Prognose (Ist + Ressourcenkosten), **Risikomatrix** (3×3 aus den Risiken der Ansicht „Berichte“), **Projektvorlage anlegen** (Struktur ohne Objekte, Delegationen und Nummernstände; Zähler zurückgesetzt).

## Bewusste Grenzen (nicht umgesetzt)
- **L:** mehrere Empfänger je Objekt; Konfliktübersicht je Delegation im Cockpit; Teams sind Namenslisten (keine Rechte).
- **M:** PSP als Grafik (die Struktur steht als Baum in „Struktur“), Netzplan nur als Tabelle (keine Knoten-Kanten-Grafik), Ist-Termine und Neuplanung mit Abgleich der Prozessschritte, Prognose über den berechneten Plan hinaus.
- **N:** Kein tagesgenauer Burndown-Verlauf (nur der aktuelle Stand wird gespeichert), mehrere Boards, Kanban-Durchlaufzeiten, Hybrid als eigene Logik, Backlog-Rangfolge.
- **O:** Programmebene (Gruppierung mehrerer Projekte), Vorlagenverwaltung über „Projektvorlage anlegen“ hinaus (kein Katalog, kein Import/Export von Vorlagen), zeitabhängige Kapazität (nur Gesamtstunden), Währungsumrechnung.
- Excel-Praxistest und macOS bleiben offen.
