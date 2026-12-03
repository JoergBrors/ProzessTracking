# Abnahmetest PoC
## Integrierter Selbsttest
Browser-Entwicklertools öffnen und `console.table(await prozessTrackingSelfTest())` ausführen. Acht Prüfungen: Sperre vor Vorgänger, erlaubter Abschluss, Rücknahme-Sperre, Pflichtstatus, Abschlussquote, Zyklus, doppelte IDs, XLSX-Roundtrip. Dieser Testplan wurde angelegt; ein tatsächlicher Browserlauf ist noch nicht bestätigt.
## Manuelle Tests
| Test | Erwartung |
|---|---|
| Demo öffnen | Vier fiktive Objekte, KPIs sichtbar |
| Montage vor Planung | In Bearbeitung und Erledigt nicht wählbar |
| Planung abschließen | Montage freigegeben |
| Abnahme ohne Fotodoku | Gesperrt |
| Zyklus in Vorlage | Speichern abgewiesen |
| Import der Muster-XLSX | Zuordnung und vier Zeilen |
| Export und in Excel öffnen | Echte XLSX, gleiche Spalten und aktualisierte Werte |
| JSON-Backup und Restore | Regeln, Spalten und Status wiederhergestellt |
| Browser neu laden nach Statusänderung | Bearbeitungsstand bleibt erhalten, falls Speicher verfügbar |
| Doppelte ID / leere Header | Verständlicher Fehler |
| Unbekannter Status | Rohstatus sichtbar, nicht als erledigt gewertet |
| Speicher voll / deaktiviert | Warnung, JSON-Backup möglich |
| Externe Vorschau | Nur fiktive Daten, keine Verfügbarkeit garantiert |
