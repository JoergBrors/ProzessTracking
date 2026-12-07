# V2: Abnahmebericht (Abschluss der Entwicklung, ein Feature für main)

Abschluss der Entwicklung auf `feature/v2-completion`: alle Phasen A bis P sind umgesetzt, die in `29-phasen-l-bis-o.md` genannten Grenzen bleiben offen, und zwei Abnahmeblocker (Excel-Praxistest, macOS) sind extern offen. Der Bericht folgt der Gliederung des Auftrags (Abschnitt 63) und nennt nur Belegtes.

1. **Zielarchitektur:** Electron-Desktop-App, Regelkern in `src/domain`, Dienstschicht `AppService`, SQLite ohne Schemaänderung, V2-Daten als JSON in `meta` (`21-datenmodell.md`, `25-ui-architektur.md`). Browser-PoC unverändert.
2. **Ausgangsstand:** Phasen A bis H (frühere Stapel-Pull-Requests #6 bis #15, jetzt in einem Feature zusammengefasst) plus Review-Befunde F01 bis F07.
3. **Branch:** `feature/v2-completion` enthält alle Commits seit `main` (31 Commits vor diesem Abschluss); Pull Request #16 zielt auf `main`.
4. **Implementiert:** F01 bis F07; Full-Roundtrip-Test; automatischer Master-Export; Merge externer Excel-Änderungen; Änderungshistorie; Stammdaten-Art; native Excel-Funktionen der Master-Datei mit Profilen; Navigation in fünf Gruppen; Demo-Katalog mit zwölf Demos und Beispieldateien; Performance-Messung; Tooltip-Prüfung; Dokumente 13 bis 28.
5. **Behobene Fehler** (zusätzlich zu F01 bis F07): Stapelüberlauf der Zyklenprüfung bei langen Abhängigkeitsketten; zwei quadratische Laufzeiten in der Abhängigkeitsvalidierung und der ID-Eindeutigkeitsprüfung, eine im Merge (`26-performance.md`); feste Ansichtsnummer für „Objekt suchen“.
6. **Architekturentscheidungen:** ADR 0018 bis 0021 (Phasen A bis B); in dieser Arbeit keine neue ADR. Entscheidungen im Text: Dreiwege-Merge mit gespeichertem Ausgangsstand; Excel-Version als Einstellung statt automatischer Erkennung; Dropdowns über Hilfsblatt und benannte Bereiche; Blattschutz bewusst nicht genutzt.
7. **Datenmodelländerungen:** nur neue `meta`-Schlüssel (`hist:`, `master_base:`, `master_origin:`, `excel_profile`), Feld `kind` an Listen (`21-datenmodell.md`).
8. **Migration:** keine nötig; ältere Projekte und Master-Dateien bleiben gültig (`27-migration-und-recovery.md`).
9. **Excel-Formatänderungen:** optionale Endspalten `Historie` (4), `Listen` (`Art`); Hilfsblatt `Auswahllisten`; native Zellformate und Datenüberprüfungen (`22-excel-formatvertrag.md`, `16-excel-kompatibilitaet.md`).
10. bis 12. **Tests:** `18-testbericht.md`. Letzter Gesamtlauf `npm test` auf dem Abschlussstand: Unit 207 Tests (206 bestanden, 1 übersprungen, 0 fehlgeschlagen), E2E 77 bestanden (1 übersprungen, 0 fehlgeschlagen).
13. **Performance:** `26-performance.md`; empfohlen bis 5 000 Objekte je Projekt ohne Wartezeit, bis 20 000 mit einigen Sekunden bei Sicherung und Export.
14. **Sicherheit:** Delegationsrückgabe wird gegen den gespeicherten Ausgangsstand geprüft, nicht gegen die Datei; ZIP- und XML-Grenzen; Zielordner dürfen nicht das Datenverzeichnis sein; Master-Datei wird vor dem Veröffentlichen geprüft; Beispieldateien überschreiben nie. Kein externer Penetrationstest.
15. **Screenshots:** `src/renderer/help/*.png`, aus der laufenden App erzeugt (`npm run help:screenshots`), im Handbuch enthalten.
16. **Neue Demoprojekte:** zwölf, `src/domain/v2/catalog.ts` (Ansicht „Beispiele & Vorlagen“ → „Demo-Katalog IT-Management“).
17. **Beispieldateien:** je Demo über „Beispieldateien speichern …“ erzeugbar (Master, leere Vorlage, Delegation, Bericht); keine eingecheckten Binärdateien. Rückläufer- und Konfliktbeispiele fehlen.
18. **Dokumentation:** `docs/v2/13` bis `30`; Hilfe in `src/renderer/help-content.ts`; Handbuch `npm run handbook`.
19. **Commits:** siehe `git log feature/v2-completion` (Commits mit „refs #5“).
20. **Pull Request:** #16 (`feature/v2-completion` → `main`, Entwurf). Die Stapel-Pull-Requests #6 bis #15 sind darin enthalten und werden nicht einzeln gemergt.
21. **Bekannte Einschränkungen:** `13-offene-punkte.md` Abschnitt 7 und `19-rest-roadmap.md`.
22. **Externe Abnahmeaufgaben:** manueller Excel-Praxistest (automatisierter Roundtrip in echtem Excel ist erfolgt, siehe `18-testbericht.md`), macOS, Store, Screenreader/Zoom/Tastatur (`15-abnahmekriterien.md`).
23. **Übernahme:** ein Merge von #16 nach `main` nach grünen Tests und Freigabe des Eigentümers; Nichts wurde gemergt.
24. **Release-Empfehlung:** **kein Release vor** Excel-Praxistest und macOS-Prüfung. Versionsnummer unverändert 0.9.2. Releases entstehen nur durch einen vom Eigentümer gesetzten Tag. Testpakete auf Abruf: `docs/release.md`.

## Soll-Ist-Matrix
`14-soll-ist-matrix.md`. Kennzahl daraus: 17 von 48 Prüfbedingungen sind implementiert und getestet, 21 von 48 mit „externe Prüfung offen“ eingerechnet. Issue #5 bleibt offen.

## Aktualisierung 07.12.2026 (zweiter Review)
Maßgeblich, wo ältere Abschnitte abweichen: `33-code-review-2.md` und `14-soll-ist-matrix.md` (Kennzahl dort: 21 von 48, mit externer Prüfung offen 25).
