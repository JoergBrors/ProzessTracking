# ADR 0016 – Integrierte Hilfe, Projekterklärungen und Delegation
Status: angenommen · 06.12.2026

## Eine Quelle für die Anwenderhilfe
`src/renderer/help-content.ts` enthält Kapitel, Erklärzeichen, Einführung, Schnellstart und FAQ als reine Daten.
Daraus entstehen die Ansicht „Hilfe & Anleitung“ und, mit `npm run handbook`, HTML und PDF.
Bilder erzeugt `npm run help:screenshots` aus der laufenden Anwendung mit den Demodaten; angezeigte Pfade werden
durch Beispielpfade ersetzt. Die Bilder liegen im Repository und im Paket (offline). Sie zeigen die Windows-Darstellung.

**Regel:** Wer die Oberfläche ändert, aktualisiert Text und Bilder. Die Tests prüfen Ladefähigkeit und Anzahl, nicht,
ob ein Bild noch zur Oberfläche passt.

## Erklärungen je Projekt
`ProjectData.help` (Einleitung, je Feld Erklärung und Bedeutung der Werte). Gespeichert in der vorhandenen Tabelle
`meta` unter `help:<uuid>`: keine Schemaänderung, `.ptdb` bleibt in beide Richtungen lesbar. Ältere Versionen
übergehen die Erklärungen. Art, erlaubte Eingabe und Voraussetzungen werden aus den Regeln abgeleitet
(`src/domain/guide.ts`). Dieselben Texte stehen in der App und auf dem Deckblatt der Delegationsdatei.

## Delegation als Excel
Blätter „Deckblatt“ (Erklärungen, Beispiel), „Erfassung“ und das versteckte „_Ursprung“ (Projekt-ID, Ausgangswerte).
Nur Eingabezellen sind entsperrt; Statusfelder haben eine Auswahlliste. Der Blattschutz hat kein Kennwort: Er
verhindert Versehen und ist **kein Zugriffsschutz**. Zurückgegebene Dateien gelten als nicht vertrauenswürdig.

## Rückimport
Dreiwege-Vergleich je Zelle: nur beim Empfänger geändert → übernehmbar; beidseitig geändert → Konflikt (nicht
vorausgewählt); regelwidrig → abgewiesen mit Grund. Zugeordnet wird über Objekt-ID und Feldname, nur in das Projekt,
aus dem delegiert wurde. Vor dem Übernehmen wird gesichert. Das ist kein Mehrbenutzerbetrieb und keine automatische
Zusammenführung von Projektdateien (Issue #3): Jede Änderung wird angezeigt und bestätigt.

## Verworfen
Handbuch als getrennt gepflegtes Dokument (läuft auseinander); neue Tabellen für Erklärungen (bricht ältere
Versionen); Kennwortschutz (täuscht Sicherheit vor).
