# V2: Delegations- und Merge-Architektur

Code: `src/domain/delegation.ts` (Rückprüfung `merge`, `trusted`, `checkCell`), `src/service/delegate.ts` (Datei), `AppService.exportDelegation/previewDelegation/applyDelegation`, `src/domain/v2/merge.ts` und `AppService.previewMasterMerge/applyMasterMerge`.

## Vertrauensmodell
Eine zurückkommende Datei ist **nicht vertrauenswürdig**. Maßgeblich ist nur der beim Ausgeben im Projekt gespeicherte Ausgangsstand (`issued`, Meta `iss:`): Spalten, Objekte, Originalwerte, Revision, Reservierung. Die Datei liefert ausschließlich die neuen Eingaben. (F01.)

## Ablauf einer Delegation
1. **Ausgeben:** Zustand `prepared` (Ausgangsstand und Reservierung gespeichert) → Datei wird atomar geschrieben (temporär, Prüfung, Umbenennen) → `issued`; bei Fehler `failed` und die Reservierung wird zurückgenommen. Wiederanlauf: ein `prepared`-Rest wird beim nächsten Start bereinigt. Fehlerinjektion: `AppService.fault`. (F07.)
2. **Zurückholen:** Vorschau ohne Schreiben; je Änderung Zustand `apply`, `conflict` (im Projekt und in der Datei geändert; nicht vorausgewählt) oder `rejected` (Regel- oder Typverstoß, Reservierung, Quelle). Prüfungen: Feldtyp, Liste, Regex, Pflicht, Prozessregeln, Gates, Projektherkunft. (F02.)
3. **Übernehmen:** Sicherung, dann `replace` mit erwarteter Revision; Formelfelder werden nachgerechnet; Historie wird geschrieben.
4. **Nummern:** Reservierte Bereiche werden vom Hauptzähler übersprungen; neue Objekte aus der Rückgabe müssen in der Reservierung liegen; verbrauchte Nummern werden geführt, geschlossene Reservierungen nehmen nichts mehr an. (F03.)

## Delegationsmanagement (Phase L)
- **Daten:** `Issued` (Meta `iss:`) trägt zusätzlich `recipient`, `description`, `due` (JJJJ-MM-TT), `profile`, `status` (`open`, `closed`, `revoked`) und `returned` (Objekt-IDs, die einmal übernommen wurden). Alle Felder sind optional; ältere Projekte und Mastervorlagen ohne die Spalten bleiben gültig. Geprüft in `validate.ts` und im Vertrag (`baseline-status`, `baseline-due`, `baseline-json`).
- **Abgeleiteter Status** (`src/domain/v2/delegations.ts`, `derive`): Vorbereitet, Fehlgeschlagen, Offen, Teilweise zurück, Vollständig zurück, Abgeschlossen, Widerrufen. Überfällig = Frist vor heute und weder vollständig zurück, abgeschlossen noch widerrufen.
- **Auswahl:** `selectObjects` wählt nach Themenblock, Sprint, Feldwert oder Objektliste (UND-verknüpft); die Oberfläche „Delegationen“ übergibt das Ergebnis an die bekannte Feldauswahl.
- **Widerruf:** `setDelegationStatus(…, 'revoked')` schließt die zugehörige Reservierung (Nummern bleiben verbraucht) und lässt `previewDelegation`/`applyDelegation` die Rückgabe mit Meldung ablehnen. „Wieder öffnen“ hebt die Sperre auf. Der Zustand `prepared` nimmt weiterhin Rückgaben an (die Datei kann existieren).
- **Teilrückgabe:** `applyDelegation` ergänzt `returned`; eine zweite Rückgabe derselben Datei ist idempotent (keine erneuten Änderungen).
- **Historie:** Abschließen, Widerrufen und Öffnen erscheinen in der Änderungshistorie (`Delegation abgeschlossen` usw.).
- **Mastervorlage:** Blatt `Delegation-Baseline` hat sechs optionale Schlusscolumns (`Empfänger`, `Auftrag`, `Frist`, `Profil`, `Verwaltungsstatus`, `Zurückgegeben`); die alte Form ohne diese Spalten wird weiter importiert.
- **Deckblatt der Datei:** nennt Empfänger, Auftrag, Rückgabefrist und Delegations-ID.

## Merge externer Excel-Änderungen
Dreiwege-Vergleich: Ausgangsstand (Werte beim letzten Master-Export, Meta `master_base:`) – aktuelles Projekt – bearbeitete Datei. Wiederverwendet `merge()` der Delegation, deshalb gelten dieselben Prüfungen. Zusätzlich: Projektidentität (Projekt-ID oder `master_origin`), Spaltengleichheit, Vertrag, Formatversion; fehlende Zeilen werden nie gelöscht; neue Objekte nur mit gültiger ID außerhalb von Reservierungen, der Hauptzähler wird nachgezogen; Konfigurationsblätter, die abweichen, werden nur gemeldet.

## Grenzen
Offen (Phase L, `19-rest-roadmap.md`): wiederverwendbare Delegationsprofile, Teams als Stammdaten, mehrere Empfänger je Objekt, Konfliktübersicht je Delegation. Excel-Blattschutz ist keine Sicherheitsgrenze; vertrauliche Felder werden weggelassen, nicht nur gesperrt.
