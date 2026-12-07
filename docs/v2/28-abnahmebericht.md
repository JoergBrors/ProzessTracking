# V2: Abnahmebericht (Zwischenstand nach den Phasen I, J, K und P)

Das ist **kein** Schlussbericht: Die Phasen L bis O fehlen, und zwei Abnahmeblocker sind offen. Der Bericht folgt der Gliederung des Auftrags (Abschnitt 63) und nennt nur Belegtes.

1. **Zielarchitektur:** Electron-Desktop-App, Regelkern in `src/domain`, Dienstschicht `AppService`, SQLite ohne Schemaänderung, V2-Daten als JSON in `meta` (`21-datenmodell.md`, `25-ui-architektur.md`). Browser-PoC unverändert.
2. **Ausgangsstand:** Phasen A bis H (Pull Requests #6 bis #15, alle Entwürfe) plus Review-Befunde F01 bis F07.
3. **Branch:** `feature/v2-completion` (aufbauend auf `feature/v2-phase-h`).
4. **Implementiert:** F01 bis F07; Full-Roundtrip-Test; automatischer Master-Export; Merge externer Excel-Änderungen; Änderungshistorie; Stammdaten-Art; native Excel-Funktionen der Master-Datei mit Profilen; Navigation in fünf Gruppen; Demo-Katalog mit zwölf Demos und Beispieldateien; Performance-Messung; Tooltip-Prüfung; Dokumente 13 bis 28.
5. **Behobene Fehler** (zusätzlich zu F01 bis F07): Stapelüberlauf der Zyklenprüfung bei langen Abhängigkeitsketten; zwei quadratische Laufzeiten in der Abhängigkeitsvalidierung und der ID-Eindeutigkeitsprüfung, eine im Merge (`26-performance.md`); feste Ansichtsnummer für „Objekt suchen“.
6. **Architekturentscheidungen:** ADR 0018 bis 0021 (Phasen A bis B); in dieser Arbeit keine neue ADR. Entscheidungen im Text: Dreiwege-Merge mit gespeichertem Ausgangsstand; Excel-Version als Einstellung statt automatischer Erkennung; Dropdowns über Hilfsblatt und benannte Bereiche; Blattschutz bewusst nicht genutzt.
7. **Datenmodelländerungen:** nur neue `meta`-Schlüssel (`hist:`, `master_base:`, `master_origin:`, `excel_profile`), Feld `kind` an Listen (`21-datenmodell.md`).
8. **Migration:** keine nötig; ältere Projekte und Master-Dateien bleiben gültig (`27-migration-und-recovery.md`).
9. **Excel-Formatänderungen:** optionale Endspalten `Historie` (4), `Listen` (`Art`); Hilfsblatt `Auswahllisten`; native Zellformate und Datenüberprüfungen (`22-excel-formatvertrag.md`, `16-excel-kompatibilitaet.md`).
10. bis 12. **Tests:** `18-testbericht.md` (Befehle, Zahlen, Verlauf). Letzter Lauf `npm test`: Unit 184 bestanden / 1 übersprungen / 0 fehlgeschlagen; E2E 69 bestanden / 1 übersprungen.
13. **Performance:** `26-performance.md`; empfohlen bis 5 000 Objekte je Projekt ohne Wartezeit, bis 20 000 mit einigen Sekunden bei Sicherung und Export.
14. **Sicherheit:** Delegationsrückgabe wird gegen den gespeicherten Ausgangsstand geprüft, nicht gegen die Datei; ZIP- und XML-Grenzen; Zielordner dürfen nicht das Datenverzeichnis sein; Master-Datei wird vor dem Veröffentlichen geprüft; Beispieldateien überschreiben nie. Kein externer Penetrationstest.
15. **Screenshots:** `src/renderer/help/*.png`, aus der laufenden App erzeugt (`npm run help:screenshots`), im Handbuch enthalten.
16. **Neue Demoprojekte:** zwölf, `src/domain/v2/catalog.ts` (siehe Ansicht „Projekte“ → „Demo-Katalog IT-Management“).
17. **Beispieldateien:** je Demo über „Beispieldateien speichern …“ erzeugbar (Master, leere Vorlage, Delegation, Bericht); keine eingecheckten Binärdateien. Rückläufer- und Konfliktbeispiele fehlen.
18. **Dokumentation:** `docs/v2/13` bis `28`; Hilfe in `src/renderer/help-content.ts`; Handbuch `npm run handbook`.
19. **Commits:** siehe `git log feature/v2-completion` (Commits mit „refs #5“).
20. **Draft-Pull-Request:** für `feature/v2-completion` **nicht bestätigt**; die Pull Requests #6 bis #15 sind Entwürfe.
21. **Bekannte Einschränkungen:** `13-offene-punkte.md` Abschnitt 7 und `19-rest-roadmap.md`.
22. **Externe Abnahmeaufgaben:** Excel-Praxistest, macOS, Store, Screenreader/Zoom/Tastatur (`15-abnahmekriterien.md`).
23. **Merge-Reihenfolge (Vorschlag, nicht freigegeben):** #6 bis #15 von unten nach oben, danach `feature/v2-completion`; je Schritt `npm test`. Nichts wurde gemergt.
24. **Release-Empfehlung:** **kein Release.** Abnahmeblocker (Excel-Praxistest, macOS) und die Phasen L bis O sind offen. Versionsnummer unverändert 0.9.2. Releases entstehen nur durch einen vom Eigentümer gesetzten Tag `v*`.

## Soll-Ist-Matrix
`14-soll-ist-matrix.md`. Kennzahl daraus: 17 von 48 Prüfbedingungen sind implementiert und getestet, 21 von 48 mit „externe Prüfung offen“ eingerechnet. Issue #5 bleibt offen.
