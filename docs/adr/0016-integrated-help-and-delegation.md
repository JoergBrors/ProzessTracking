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

## Tabelleneingabe
Neben dem Formular gibt es die Tabelle: Zellen speichern einzeln über denselben Weg wie das Formular (`setValue`), die
Regeln gelten also unverändert; was nicht zulässig ist, bleibt stehen und wird gemeldet. Einfügen aus Excel schreibt
Zelle für Zelle, ebenfalls einzeln geprüft. Während der Bearbeitung behalten die Zeilen ihre Reihenfolge, auch wenn
sie Filter oder Sortierung nicht mehr entsprechen. `ProjectData.entry` (Standardansicht, Spalten in Reihenfolge) liegt wie
die Hilfetexte in `meta` (`entry:<uuid>`), ohne Schemaänderung. Die Wahl des Benutzers (Ansicht, Spalten) liegt im
lokalen Speicher des Rechners und hat Vorrang vor dem Eingabelayout.

## Karten
Dritte Ansicht neben Formular und Tabelle, für kleine Bildschirme und Touch: eine Karte je Objekt mit dem nächsten
Pflichtschritt in Prozessreihenfolge (`nextStep`) und einer Schnellaktion, die nur erscheint, wenn die Regeln sie jetzt
erlauben, und über denselben Speicherweg läuft wie Formular und Tabelle. Bei schmalem Fenster (unter 760 px) ist sie
Standard, solange der Benutzer nichts gewählt hat und das Eingabelayout es nicht ausschließt (`narrowCards`). Auch bei
200 % Zoom wird das Fenster schmal; die eigene Wahl des Benutzers hat deshalb immer Vorrang.

## Ansicht von Liste und Details
Die Ansicht der Objektliste (Formular, Tabelle, Karten) und die der Details (Gruppen, Feldliste) sind unabhängig
wählbar, jeweils mit Standard im Eingabelayout (`entry.detail`) und eigener Wahl je Computer. Der Prozessverlauf steht
oben im Detail und bleibt beim Scrollen sichtbar (`position: sticky`, auf niedrigen Fenstern abgeschaltet); eingeklappt
bleibt eine Kurzleiste der Schritte außerhalb der Überschrift, damit keine bedienbaren Elemente in der Überschrift stehen.

## Verworfen
Handbuch als getrennt gepflegtes Dokument (läuft auseinander); neue Tabellen für Erklärungen (bricht ältere
Versionen); Kennwortschutz (täuscht Sicherheit vor).
