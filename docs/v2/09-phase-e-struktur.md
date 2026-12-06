# Phase E: Hierarchie (PSP) und Abhängigkeiten zwischen Objekten

**Modell** (`src/domain/v2/relations.ts`, `ProjectData.rel`): verschachtelte Themenblöcke (Baum, höchstens 10 Ebenen, 1000 Blöcke), je Objekt höchstens ein Block, Abhängigkeiten `von → nach` mit Art (EA, AA, EE, AE) und Versatz in Arbeitstagen (−3650 bis 3650, ganze Zahl). Objekte werden über ihre Objekt-ID verwiesen; IDs sind nach der Anlage nicht änderbar und Objekte nicht löschbar, daher bleiben Verweise gültig. Gespeichert im `meta`-JSON `rel:<uuid>` (kein Schemawechsel, wie ADR 0021); Sicherung, `.ptdb` und Weitergabe tragen es mit. Beim Entfernen eines Projekts werden jetzt auch `defs:` und `rel:` gelöscht (vorher blieb `defs:` liegen).

**Prüfung** (`validateRelations`, im Dienst und beim Einlesen): eindeutige Block-IDs, Obergruppe vorhanden, keine Zyklen in der Gliederung, Objekte vorhanden, Arten bekannt, Versatz ganzzahlig, keine doppelte Kante, **kein Zyklus** zwischen Objekten (die Oberfläche prüft vorab und nennt beide Objekte).

**Oberfläche:** Ansicht „Struktur“ (nach „Felddefinitionen“): Themenblöcke mit Gliederungsnummern, Zuordnung der Objekte, Abhängigkeiten, „Struktur speichern“. Die Nummer der Ansichten verschiebt sich (Hilfe ist jetzt Ansicht 9).

**Excel:** Blatt `Abhängigkeiten` (bisher leer) wird aus den Kanten gefüllt; neues optionales Blatt `Themenblöcke` (ID, Name, Übergeordnete ID, Objekte als Liste mit `;`). `checkMaster` prüft zusätzlich Obergruppen, Zyklen der Gliederung, vorhandene und nicht doppelt zugeordnete Objekte; der Import stellt Struktur wieder her (Test: Round-Trip gleich).

## Nicht umgesetzt / nicht geprüft
- **Keine Terminberechnung** (Phase F): Art und Versatz werden gespeichert, aber nirgends ausgewertet; die Regeln der Prozessschritte kennen die Objektabhängigkeiten nicht (Delegation und Rückimport ebenso).
- Keine grafische Darstellung (PSP-Baum, Netzplan), nur Listen; Block-Reihenfolge ändern nur über Löschen/Neu (Reihenfolge = Anlage).
- Das Entfernen eines Objekts gibt es nicht; kommt es später, müssen Verweise bereinigt werden.
- Spalte „Vorgänger“ der Konzept-Fixture wird weiter nicht ausgewertet (eine Quelle: das Blatt `Abhängigkeiten`, ADR 0019).
- Keine Prüfung mit echtem Excel; kein Test mit sehr großen Projekten (Auswahllisten mit 300 Objekten werden pro Zeile erzeugt).
