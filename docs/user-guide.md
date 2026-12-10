# Anwenderanleitung
Die vollständige, bebilderte Anleitung steht **in der Anwendung** unter „Hilfe & Anleitung“ (F1) und offline.
PDF, HTML, Schnellstart und FAQ entstehen aus derselben Quelle mit `npm run handbook` und liegen am Release-Entwurf.

Kapitel: Erste Schritte · Excel-Import · Prozessvorlage · Terminregeln · Eingabelayout · Objekte bearbeiten ·
Dashboard · Datensicherung und Aufbewahrung · Projekt weitergeben · Wiederherstellung · Darstellung und Tastatur ·
Eigene Erklärungen je Projekt · Objekte delegieren · Fehlerbehebung.

**Datenort:** Windows `%LOCALAPPDATA%\ProzessTracking`, macOS `~/Library/Application Support/ProzessTracking`.
Daten aus RC1 werden beim ersten Start kopiert; danach nicht mehr mit RC1 arbeiten.

Siehe auch [Datenschutzgrenzen](privacy.md).

## Objekte löschen und Papierkorb

Unter „Objekte“ löschen Sie ein Objekt („Objekt löschen …“), die angehakten oder alle. Vorher zeigt die App die Auswirkungen. Gelöschte Objekte liegen im „Papierkorb …“ des Projekts und lassen sich wiederherstellen oder endgültig löschen.

## Neue Objekte per Excel erfassen lassen

„Neue Objekte erfassen lassen …“ erzeugt eine Datei mit leeren Zeilen, auf Wunsch beliebig vielen (bei Nummernkreis: reservierte Nummern). „Delegation zurücklesen …“ zeigt neue Objekte, Änderungen, Dubletten und Konflikte zur Auswahl. Einzelheiten: `v3/delegation-objektverwaltung.md`.
