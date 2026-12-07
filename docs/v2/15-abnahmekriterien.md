# V2: Abnahmekriterien

Quelle: Abschnitte 61 und 62 des Auftrags (`14-chatgptprompt.md`). Die Einordnung je Prüfbedingung steht in `14-soll-ist-matrix.md`; dieses Dokument legt fest, **wie** geprüft wird und wer was auflösen muss.

## Eine Funktion gilt als fertig, wenn
1. Fachliche Anforderung und Domain-Logik (`src/domain`) umgesetzt sind.
2. Daten persistent gespeichert werden und nach Neustart da sind (`v2-persistence.test.mjs`, Backup- und Recovery-Tests).
3. Eine Oberfläche vorhanden ist (kein Platzhalter) und die Hilfe, die Tooltips, das Handbuch und die Screenshots mitgezogen wurden (`help.test.mjs`).
4. Die Excel-Abbildung und die Delegationsintegration umgesetzt sind, soweit relevant.
5. Validierung und Fehlerbehandlung vorhanden sind; bestehende Funktionen weiter laufen (`npm test`).
6. Die technischen Dokumente und die Soll-Ist-Matrix aktualisiert sind.

## Automatisierte Prüfung (lokal)
`npm test` führt `npm run test:unit` (node:test) und `npm run test:e2e` (Playwright gegen die echte Electron-App) aus. Nach Vorgabe des Eigentümers laufen GitHub Actions nur bei einem gepushten Tag `v*`; Pull Requests haben deshalb **keine** CI-Ergebnisse. Das Ergebnis des letzten Laufs steht in `18-testbericht.md`.

## Prüfungen, die nur Menschen oder andere Umgebungen leisten können
| Prüfung | Wer | Stand |
|---|---|---|
| Master-Excel, Delegationsdatei und Bericht in echtem Excel öffnen, Dropdowns, abhängige Auswahl, Datenprüfung, `REGEXTEST` ausprobieren, Datei bearbeiten und zurückholen | Eigentümer oder Testperson | **offen (Abnahmeblocker)**, Anleitung in `16-excel-kompatibilitaet.md` |
| Windows-Installer, macOS-Paket, Store-Zertifizierung | Eigentümer | offen (`docs/store-release.md`) |
| Screenreader, Zoom 200 %, Tastaturreihenfolge der V2-Ansichten | Testperson | offen (axe ist grün, ersetzt das nicht) |
| Visuelle Referenzbilder | CI-Runner | entstehen nur dort |
| Freigabe der Merge-Reihenfolge der gestapelten Pull Requests | Eigentümer | offen |

## Abnahmeblocker
- Praktische Excel-Kompatibilität nicht nachgewiesen.
- macOS nicht geprüft.
- Phase L (Delegationsmanagement) nur teilweise (Profile, Teams, mehrere Empfänger offen); Phasen M (Planung grafisch), N (agile Kennzahlen), O (Ressourcen, Budget, Vorlagen) nicht umgesetzt (`19-rest-roadmap.md`).
