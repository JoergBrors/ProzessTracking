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

## Regression v0.2
- Titel in Zeile 1, Überschriften in Zeile 5: Kopfzeile wählen, nur folgende Zeilen importieren.
- Leere und doppelte Header: eindeutige Vorschläge; manuelle Umbenennung; absichtlich doppelte Namen ablehnen.
- Mehrere Tabellenblätter: zweites Blatt auswählen.
- Ohne Kopfzeile: erste Datenzeile erhalten.
- Rollen setzen und Spalte ignorieren: korrekte Indexzuordnung, ignorierte Spalte fehlt im Export.
- Fehlende/doppelte ID: Fehler mit originaler Excel-Zeilennummer; keine Daten überschreiben.
- Alte JSON-Backups weiterhin kompatibel.

## Regression v0.3
- Fremdes Schema ohne NE4-Bezeichnungen importieren, alle Werte prüfen.
- Keine vorhandene eindeutige ID: automatische ID einschalten; auch bei doppelten Fremdschlüsseln eindeutige Tracking-IDs erhalten.
- Vorhandene Tracking-ID als Stammdatum behalten; neue ID erhält kollisionsfreien Namen.
- Neue Stammdaten- und Prozessspalten ergänzen; bestehende Zeilen/Regeln bleiben unverändert, Export enthält neue Spalten.
- Doppelte neue Spaltennamen ablehnen. Automatische ID und gleichzeitig zugeordnete ID ablehnen.

## Regression v0.4
- Erste Zeile mit frei gewählten Prozessnamen, auch leerer Statusspalte und unbekanntem Status: alle als Schritte vorgeschlagen; erste Zeile nicht als Objekt.
- ID, Adresse und Ort als Stammdaten-Ausnahmen prüfen; Rollen manuell ändern.
- Optionale Unterprozesszeile wählen, z.B. Planung / Prüfung, Planung / Freigabe; keine Kopfzeile als Objekt importieren.
- Ungültige Kopfzeilenreihenfolge ablehnen. Excel-Export enthält flache Schrittüberschriften. Browserintegration noch zu prüfen.

## Regression v0.5
- Eigene Excel-Datei importieren: alle Prozesscheckboxen zunächst leer; ID/Anzeigename bleiben gesondert.
- Zwei beliebige nicht benachbarte Spalten auswählen; Vorschau und Template enthalten genau diese Schritte in Excel-Reihenfolge.
- Auswahl über Rolle und Checkbox synchron, Abwahl stellt Stammdatum wieder her; Originalwerte bleiben erhalten.
- Alle / Vorschläge / Auswahl aufheben prüfen; ID, Anzeigename und Ignorieren werden nicht überschrieben.
- Ohne Prozessauswahl ist Übernahme gesperrt; Datenmodell weist leere Auswahl ebenfalls ab.
- Browser- und Excel-Integrationstest noch offen.

## Regression v0.6
- Team-Kennung 001 unverändert importieren/ändern/exportieren; Montagetermin als Datum, Freigabe Ja/Nein, Status als Status.
- Termin >2 Tage ohne Team erlaubt, Termin <=2 Tage ohne Team gesperrt, mit Team erlaubt.
- Montage nur mit Team und Freigabe Ja; bereits eingetragener Termin wird bei Fristablauf zum Konflikt.
- Datumsreihenfolge, positive Zahl, Pflichtfelder, ungültige Daten und optionale Schritte prüfen.
- Typänderung eines bestehenden Schritts und altes JSON-Backup prüfen. Vorher verlorene Werte ggf. aus Original-XLSX neu importieren.
- Mobil: Regelkarten, Checkbox-Vorgänger, mehrere Wertregeln und Werteingabe auf Safari/Chrome testen. Browser-/Excel-Roundtrip noch nicht bestätigt.
