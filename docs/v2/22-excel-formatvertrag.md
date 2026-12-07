# V2: Excel-Formatvertrag

Ersetzt `02-excel-vertrag.md` (Entwurf der Phase A). Ausführbar: `checkMaster` in `src/domain/v2/contract.ts` (`SHEETS`, `TAIL`), Export `masterSheets`, Import `projectFromMaster` in `src/domain/v2/master.ts`. Formatversion **2**; Beispiel `tests/fixtures/v2/demo-master.json` bleibt unverändert gültig.

## Blätter
**Pflicht:** `Projekt`, `Arbeitspakete`, `Felddefinitionen`, `Wertelisten`, `Nummernkreise`, `Regex-Regeln`, `Formeln`, `Regeln`, `Abhängigkeiten`, `Meilensteine`, `Delegationen`, `Historie`, `Eingabelayout`.
**Optional** (geprüft, wenn vorhanden): `Themenblöcke`, `Listen`, `Delegation-Baseline`, `Projektkonfiguration`, `Feldhilfe`, `Prozess-Gates`, `Nummernkreis-Zustand`, `Planung`, `Feiertage`, `Sprints`, `Kanban`, `Kanban-Einstellung`, `Sprint-Zuordnung`, `Adressaten`, `Risiken`.
**Hilfsblatt, nicht Teil des Vertrags:** `Auswahllisten` (Quelle der Dropdowns; wird beim Import und Merge ignoriert).

## Rückwärtskompatibilität (`TAIL`)
Zusätzliche Spalten am Ende sind optional; Dateien ohne sie bleiben gültig: `Adressaten` + `ID`; `Historie` + `Zeitpunkt`, `Feld`, `Vorher`, `Nachher`; `Listen` + `Art`. Neue Blätter sind optional. Die Spaltenreihenfolge und die Originalüberschriften von `Arbeitspakete` bleiben erhalten.

## Regeln
Siehe `02-excel-vertrag.md` Abschnitt „Regeln des Vertrags“ (weiter gültig): Spalte ↔ Feld, Anzeigewerte in Listen, Regex-Teilmenge, Nummernkreis-Zähler, Formeln werden nachgerechnet, `Abhängigkeiten` als Quelle der Wahrheit, Regeln über Feld-IDs. Geändert seit Phase A:
- Reservierungen dürfen vollständig ≤ Zähler (bereits verbraucht) oder vollständig > Zähler liegen.
- Doppelte IDs werden in linearer Zeit gefunden, Zyklen iterativ (`scale.test.mjs`).
- Beim **Merge** wird die Warnung „Zähler liegt unter der höchsten Nummer“ übergangen, weil der Zähler des Projekts maßgeblich ist und beim Übernehmen nachgezogen wird.

## Zellen
Zahl, Währung, Prozent, Datum werden nativ geschrieben, wenn verlustfrei darstellbar, sonst Text. Der Leser (`openWorkbook(file, {typed:true})`) gibt Datum als ISO-Text und Zahlen kanonisch zurück. Native Funktionen siehe `16-excel-kompatibilitaet.md`.

## Import und Merge
- **Import** (neues Projekt): ganze Datei, Vertragsprüfung zuerst, danach wird nichts oder alles angelegt; Historie, Konfiguration und Nummernkreis-Zustand werden wiederhergestellt.
- **Merge** (bestehendes Projekt): nur Werte bestehender Objekte und neue Objekte; Konfigurations- und Spaltenänderungen werden gemeldet, nicht übernommen. Siehe `23-delegationsarchitektur.md`.

## Ergänzungen (zweiter Review)
- `Zelltext` (ID, Teil, Inhalt): Verweis `⟦Zelltext:ID:Teile:Länge:Prüfsumme⟧`. Jeder Text genau einmal verwendet; Abweichungen sind Importfehler.
- `Statusereignisse`: zusätzlich Ereignis-ID, Revision, Quelle (ältere fünfspaltige Blätter bleiben lesbar).
- `Terminplanung`: optionaler Eintrag „Fristen in Arbeitstagen“ = ja.
- `Ergebnis …`: Momentaufnahmen beim Export, beim Import ignoriert; neu `Ergebnis Sprintverlauf`, `Ergebnis Info`, `Ergebnis Warnungen`.
- Zahl- und Datumsspalten je Blatt stehen fest in `src/domain/v2/results.ts` (`FORMATS`); alles andere ist Text.
