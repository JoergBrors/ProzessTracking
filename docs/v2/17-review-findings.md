# Review-Befunde F01 bis F07 (aus `docs/v2/14-chatgptprompt.md`)

Stand: Branch `feature/v2-completion`. Nachweis nur, was tatsächlich ausgeführt wurde (`npm test`: 147 Unit-Tests, 65 End-to-End-Tests, 1 übersprungen).

| ID | Befund | Status | Umsetzung | Test |
|---|---|---|---|---|
| F01 | Rückimport vertraute Ausgangswerten, Spalten und Reservierung aus der Datei | **behoben** | Beim Ausgeben speichert der Dienst die Baseline (`ProjectData.issued`, Meta `iss:<uuid>`, ohne Revisionssprung). `trusted()` in `src/domain/delegation.ts` ersetzt alle Angaben der Datei durch die Baseline; die Datei liefert nur eingegebene Werte. Delegations-ID steht in `_Ursprung!C1`. Dateien ohne bekannte ID (auch ältere Version) werden abgelehnt. | `delegation.test.mjs` „Manipulation …“, e2e Rückimport |
| F02 | Bestehende Objekte beim Rückimport ohne V2-Feldprüfung | **teilweise** | Bestehende Objekte laufen jetzt durch `checkCell` (Typ, Liste, Regex, Pflicht, abhängige Auswahl) und werden danach neu berechnet; neue Objekte wie bisher. Eine gemeinsame Pipeline für alle Bearbeitungswege (Tabelle, Stapel, Import) fehlt noch. | indirekt durch bestehende Rückimport-Tests; kein eigener Test für Formel-Neuberechnung |
| F03 | Fehlende Reservierung wurde still ignoriert | **behoben** | Neue Objekte ohne gültige Reservierung werden sichtbar abgewiesen; allgemeine Prüffehler gelten für alle Neuanlagen; Schrittweite und geschlossene Reservierung werden geprüft. | `delegation.test.mjs` „Neue Objekte ohne Reservierung …“ |
| F04 | Nummernkreis-Roundtrip verlor `used`, Name, Jahre, geschlossene Reservierungen | **behoben** | Optionales Blatt `Nummernkreis-Zustand`; Vertragsprüfung `state-*`; Reservierung darf ganz bis zum Zähler reichen (so legt die App sie an) oder ganz dahinter. | `v2-master.test.mjs` „Nummernkreis-Zustand …“ |
| F05 | Excel-Werte als Text | **offen** | – | – |
| F06 | Anzeigename/Layout im Roundtrip | **offen** | – | – |
| F07 | Reservierung vor Dateiveröffentlichung | **teilweise** | Baseline wird vor dem Umbenennen der Datei gespeichert; die Reservierung selbst wird weiterhin vor der Veröffentlichung geschrieben, ein Wiederanlauf-/Freigabeprozess fehlt. | – |

Bekannte Folge von F01: Delegationsdateien aus früheren Versionen können nicht mehr zurückgelesen werden (bewusst).
