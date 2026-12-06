# Phase H: Adressaten, Berichte, Risiken, Portfolio

**Profile (Adressaten)** (`rel.audiences`, kein Schemawechsel): Name, Umfang (ganzes Projekt oder ein Themenblock samt Unterblöcken), Abschnitte (Kennzahlen, Objekte, Termine, Meilensteine, Sprints, Board, Risiken) und Felder der Objektliste (Objekt-ID und Name immer dabei). **Risiken** (`rel.risks`): Wahrscheinlichkeit und Auswirkung Niedrig/Mittel/Hoch (wie in der Fixture), Stufe aus dem Produkt (hoch ab 6, mittel ab 3).

**Bericht** (`reporting.ts`, rein): `reportOf` erzeugt nur die gewählten Blätter mit den gewählten Feldern und den Objekten des Umfangs; Abschnitte ohne Daten (keine Planung, keine Sprints) entfallen. Die Übersicht enthält Stand und den Hinweis, dass der Bericht **keine Zugriffsbeschränkung** ist. Der Dienst schreibt ihn atomar (`exportReport`); die Oberfläche fragt vorher den Datenschutzhinweis ab. Test: Felder und Objekte außerhalb des Profils kommen in der Datei nicht vor.

**Portfolio:** `portfolio()` berechnet je aktivem Projekt (archivierte fehlen) Methode, Objekte, Fortschritt Ø, Blockierte, berechnetes Projektende, kritische Objekte, hohe Risiken, laufende Sprints und Planungshinweise — bei jedem Aufruf neu, nichts wird gespeichert. Ansicht „Portfolio“ (ohne geöffnetes Projekt) und Excel-Export.

**Excel:** Blätter `Adressaten` (Scope `Projekt` oder `Themenblock=<id>`, optional `; Felder=A|B`) und `Risiken` aus dem Vertrag werden geschrieben und importiert; `checkMaster` prüft Risikostufen, eindeutige Profile/Risiken, vorhandene Themenblöcke und Felder. Ein Scope, den die App nicht versteht (zum Beispiel „Backend-Team“ in der Fixture), wird **nie** zu „ganzes Projekt“ erweitert: das Profil wird nicht importiert, `checkMaster` meldet eine Warnung. Die Oberfläche nennt die übersprungenen Profile nach dem Import beim Namen. Die optionale vierte Spalte `ID` erhält die Profil-Kennungen über Export und Import.

**Nebenbei behoben:** Das Menü „Hilfe & Anleitung“ öffnete seit Phase B die falsche Ansicht (feste Nummer 7); jetzt richtet es sich nach der Zahl der Ansichten.

## Nicht umgesetzt / nicht geprüft
- **Keine Berechtigungen:** Profile und Berichte steuern nur den Inhalt erzeugter Dateien. Es gibt keine Benutzer, Anmeldung oder Verschlüsselung; die App bleibt Einzelplatz.
- Kein Budget- und Kostenreporting, keine Ressourcen, keine Diagramme und kein PDF; Berichte sind Excel-Tabellen. Keine zeitgesteuerte oder automatische Erzeugung.
- Beim Import fallen Profile mit unbekanntem Scope ohne Hinweis in der Oberfläche weg (nur die Warnung in `checkMaster`); die Oberfläche zeigt sie nicht an.
- Das Portfolio hat keine Gruppierung nach Programm/Portfolio-Ebene, keine Ampel-Schwellen und keine projektübergreifenden Abhängigkeiten.
- Berichte sind nicht in echtem Excel geöffnet worden.
