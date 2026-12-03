# ADR 0009 – Eingabelayout unabhängig vom Excel-Schema
Status: akzeptiert für PoC 0.7 · 03.12.2026

## Kontext
Fachliche Feldnamen statt Excel-Buchstaben, frei wählbare erste Datenzeile und eine übersichtliche, anpassbare Eingabemaske. Eine kosmetische Änderung darf weder Excel-Spalten noch Prozessabhängigkeiten verändern.

## Entscheidung
- Die Kopfzeile (und optional Unterkopfzeile) und der Datenbeginn werden getrennt erfasst. Nur befüllte Zeilen ab Datenbeginn sind Objekte.
- Fachliche Namen sind primär sichtbar; der Excel-Buchstabe ist eine sekundäre Referenz.
- Das optionale Projektattribut layout enthält interne Spaltenindizes, Gruppennamen, Anzeigereihenfolge und Feldbreite (halb/ganz). Gleiche Gruppen werden zusammen dargestellt; die erste Gruppenposition bestimmt die Gruppenreihenfolge. Bedienung per Pfeiltasten-Schaltflächen; mobile Darstellung einspaltig.
- Das separate Attribut excelColumns speichert für neue Importe die ursprüngliche Spaltenposition und fachliche Überschrift unabhängig vom Anzeigenamen. Automatisch erzeugte IDs und neu angelegte Felder werden rechts angehängt. Ignorierte Spalten werden nicht übernommen; Lücken vor der letzten exportierten Spalte bleiben leer.
- Bestehende Projekte ohne Metadaten behalten ihr bisheriges Exportschema und erhalten ein Standardlayout. Beide Metadaten werden im lokalen Projekt und JSON-Backup gespeichert.
- Typen und Gates bleiben unabhängig; keine automatische Änderung von Pflichtregeln.

## Grenzen
Der Export bleibt eine neue flache XLSX mit Kopfzeile 1 und kompakten Daten ab Zeile 2. Hinweise vor Datenbeginn, ursprüngliche Formatierung, andere Blätter und Formeln werden nicht rekonstruiert. Historische Quellpositionen alter Projekte ohne Metadaten sind nicht wiederherstellbar. Vorlagen mit mehr als 250 physischen Spalten (inkl. Ergänzungen) werden abgewiesen. Keine echten Kundendaten in öffentlich gehosteten Vorschauen.

## Prüfung
Browser-Konsole: await window.prozessTrackingSelfTest(). Fünf neue Logiktests decken Datenbeginn, Originalspalten, Layout-Isolation, neue Felder und Altprojekte ab. Zusätzlich manuell: Import mit Hinweiszeilen, Layoutgruppen ändern, Felder verschieben, mobile Darstellung, Reload/JSON-Wiederherstellung, exportierte Spalten und Werte vergleichen.
