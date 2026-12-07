# Auftrag Datenarchitektur (ADR 0023): Aufgabenliste und Fortsetzungsstand

Ausgangsstand 30d7a81, Branch `feature/v2-completion`, PR #16 (Entwurf). Verschobene Release-Punkte gehören nicht dazu.

## Stand
Je Befund mit Grenze: `34-code-review-3.md`. Referenzdateien, Fehlercodes, Sicherheit: `35-excel-und-feldreview.md`.

## Weiter offen
- Grenzen aus der Tabelle in 34 (u. a. CR-29, 43, 48, 52).
- Fehlermodell: Zeile und Spalte nur bei Wertfehlern der Arbeitspakete; kein Verarbeitungsschritt je Meldung; die Oberfläche zeigt die ersten fünf Fehler.
- Import-Assistent und Prozessschritt-Werte (`values.ts`) deuten Zahlen noch mit eigener, kompatibler Regel.
- Referenzdateien ohne Delegationsrückläufer, Konflikte, historische Stände.
- Manueller Excel-Praxistest, englisches Excel, macOS.
