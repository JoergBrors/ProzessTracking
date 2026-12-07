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
Offen (Phase L, `19-rest-roadmap.md`): mehrere Empfänger je Objekt, Konfliktübersicht je Delegation. Teams und Profile: `29-phasen-l-bis-o.md`. Excel-Blattschutz ist keine Sicherheitsgrenze; vertrauliche Felder werden weggelassen, nicht nur gesperrt.

## Zwischenstände und Rückläufer
- **Zwei Stände:** `issued.values` ist der ausgegebene Stand und wird nie geändert. `issued.base` ist der fortgeschriebene Vergleichsstand (übernommene Werte und Zellen, in denen Datei und Projekt übereinstimmen). Das ersetzt die Teilrückgabe-Beschreibung oben.
- **Versionen:** jede Rückgabe mit Änderungen erhält eine laufende Nummer, Zeitpunkt, Prüfsumme der eingegebenen Werte und den Zeitstempel der Datei. Die Liste wird nie gekürzt.
- **Älterer Rückläufer:** gleicher Inhalt wie eine frühere (nicht die letzte) Rückgabe, oder früher gespeichert als eine schon eingelesene Datei. Dann ist keine Änderung vorausgewählt. Nicht erkennbar: eine alte, nie eingelesene Kopie mit neuerem Zeitstempel. Ein bewusstes Zurücksetzen aller Werte auf einen früheren Stand wird ebenfalls gemeldet und muss angehakt werden.
- **Transaktion:** Werte, Vergleichsstand, Rückgabehistorie und Änderungshistorie entstehen in einer SQLite-Transaktion (vorher Sicherung).
- **Master-Excel:** Blatt `Delegationshistorie` (eine Zeile je Änderung); Texte über 30 000 Zeichen stehen geteilt in `Delegation-Daten`.
- **Altbestand der Testpakete:** Delegationen, die mit `testbuild-run2`/`run3` zurückgelesen wurden, haben in `values` bereits fortgeschriebene Werte; ihr ursprünglicher Ausgabestand ist nicht mehr herstellbar. Das Protokoll wird übernommen.

## Regeln in der Delegationsdatei
| Regel | In Excel |
|---|---|
| Vorgänger, „erledigt“ | Formel (Auswahlliste, Grau) |
| „ausgefüllt“, „gleich“, „größer 0“ | Formel; in echtem Excel geprüft |
| Pflichtschritt | „Nicht erforderlich“ wird nicht angeboten |
| Datumsreihenfolge, fristabhängige Regel | Formel (JJJJ-MM-TT, TT.MM.JJJJ oder Excel-Datum; `TODAY()`), in echtem Excel geprüft; fehlt eine benötigte Spalte in der Datei, auf dem Deckblatt gekennzeichnet. Unmögliche Daten wie 31.02. lehnt erst die App ab |
| Quelle nicht zum Ausfüllen mitgegeben und Regel unerfüllt | Zelle gesperrt |

Beim Einlesen prüft die App alle Regeln verbindlich; Kopieren und Einfügen umgeht die Excel-Prüfung.
