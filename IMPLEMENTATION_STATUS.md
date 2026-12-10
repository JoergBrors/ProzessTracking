# Implementierungsstatus
Stand 10.12.2026 · Version 3.1.0 (Tag `v3.1.0` gesetzt, Release als Entwurf; Veröffentlichung steht aus)

[Soll-Ist](docs/soll-ist.md) · [Testbericht](docs/test-report.md) · [Checkliste](docs/abnahme-checkliste.md)

## Neu in 3.1.0
- **Objektverwaltung (ADR 0030):** Löschen einzeln, per Auswahl oder alle, mit Anzeige der Auswirkungen; Papierkorb je Projekt; alte Dateien legen Gelöschtes nicht neu an.
- **Delegation:** neue Objekte über leere oder beliebig viele Zeilen; wiederholtes Zurücklesen ohne Dubletten; Profil speichern behoben.
- **Sicherung (ADR 0029):** einstellbare Zeitpunkte und Aufbewahrung, vollständige Änderungshistorie mit Filter und Zurücksetzen einzelner Werte.
- Grenzen: [Delegation und Objektverwaltung](docs/v3/delegation-objektverwaltung.md), [Sicherung](docs/v3/backup-abschlussbericht.md).

## Neu in 3.0.2
- **Datumseingabe:** Datumsfelder sind Textfelder mit `TT.MM.JJJJ` (auch `11.10.26`, `111026`, `11.10.`); zusätzlich Datumspicker über das Kalendersymbol oder F4. Gespeichert wird ISO.
- **Sicherungen:** Projektfilter; „Version ansehen“ öffnet ein Seitenfenster mit dem Verlauf aller gespeicherten Stände des Projekts, dem Vergleich mit dem aktuellen Stand, „Daten ansehen“ (Overlay, höchstens 200 Zeilen) und „Als ZIP speichern“. Die Aufbewahrung (heute und vier Tage davor) ist unverändert; Zwischenrevisionen werden nicht als Datei gesichert.
- **Einführung:** Der in Schritt 2 geöffnete Übungsimport bleibt in Schritt 3 erhalten.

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
