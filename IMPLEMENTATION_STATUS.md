# Implementierungsstatus
Stand 06.12.2026 · Branch `feature/desktop-app` (PR #4, nicht gemergt) · Version 0.9.0-rc.6

[Soll-Ist](docs/soll-ist.md) · [Testbericht](docs/test-report.md) · [Checkliste](docs/abnahme-checkliste.md)

## Seit RC3 (in RC5 enthalten)
- Frühere Sicherungsordner wiederherstellbar; Aufbewahrung für archivierte und gelöschte Projekte; endgültiges Löschen.
- Demoprojekte A und B, Musterarbeitsmappe C, zurücksetzbar.
- Hilfe in der App mit 16 Bildern, F1, Erklärzeichen, geführte Einführung, Handbuch/Schnellstart/FAQ.
- Eigene Erklärungen je Projekt.
- **Kartenansicht für kleine Bildschirme:** je Objekt eine Karte mit Stand, Feldern aus dem Eingabelayout, nächstem Schritt und großer Schaltfläche (beginnen, erledigt setzen, heute eintragen, Ja); automatisch bei schmalem Fenster, außer der Benutzer wählt selbst.
- **Tabelleneingabe wie in Excel:** Ansicht „Tabelle“ in „Objekte“ mit direkt bearbeitbaren Zellen (Eingabetaste, Strg+D, Esc, Einfügen von Excel-Blöcken), Regelprüfung je Zelle, Farbe nach Stand des Schritts; „Wert für Auswahl setzen“ für viele Objekte. Standardansicht und Tabellenspalten werden im Eingabelayout festgelegt.
- Objektliste einklappbar wie die Eingabegruppen.
- Objektliste: Spaltenüberschriften sortieren (aufsteigend, absteigend, zurück; Zahlen, Termine und Text passend, Leeres zuletzt).
- Objektliste: Filter nach beliebigen Feldern und Schrittständen, frei wählbare Spalten (je Projekt gemerkt), Zeilenzahl frei einstellbar und selbstanpassend.
- Prozessverlauf anklickbar: zeigt, was fehlt, springt zum fehlenden Feld und setzt Statusschritte auf „In Bearbeitung“; Zahl der sichtbaren Listenzeilen einstellbar.
- Abhängigkeiten sichtbar: Diagramm und Tabelle in der Prozessvorlage, Prozessverlauf je Objekt mit Stand, „Braucht/Danach“ an jedem Feld.
- Objektliste: ID und Name in einer Zeile, Nachladen in Hunderterschritten, Sprung per Eingabetaste; Eingabegruppen einklappbar.
- Demo D: Praxisprojekt aus der Prozessvorlage „dokumentierter NE4 Ausbau“ mit rund 300 Wohneinheiten (erfundene Daten).
- Objekte als geschützte Excel-Datei delegieren und mit Vorschau zurückführen.
- Test mit echtem vollem Datenträger, Upgrade-Test von RC3.

## Offen
| Punkt | Braucht |
|---|---|
| Signierung Windows und macOS-Notarisierung | zurückgestellt (Entscheidung des Eigentümers) |
| OneDrive, Screenreader, Anwendertest der Hilfe | manuelle Prüfung |
| Intune, FSLogix, AVD, mehrere Monitore, Intel-Mac | Testumgebung |
| Delegation: neue Objekte oder Fotos zurückgeben | nicht vorgesehen |
| 11 mittlere npm-Meldungen in Build-Werkzeugen | neuere electron-builder-Version |
