# V2: Oberflächen-Architektur

Electron (`src/main`, `src/preload`, `src/renderer`) mit abgeschottetem Renderer (kein Node-Zugriff); alle Operationen laufen über eine feste Liste von IPC-Namen (`forward` in `src/main/main.ts` und dieselbe Liste in `src/preload/preload.cts`). Die Dienstschicht (`AppService`) prüft jede Eingabe erneut.

## Ansichten und Navigation
`src/domain/views.ts` ist die einzige Liste (`VIEW_DEFS`: ID, Name, Hilfekapitel, Projektpflicht, Gruppe). Navigation, Menü, Tastenkürzel (`Strg+1` … in Reihenfolge), Einführung, Hilfe und Seitenwechsel verwenden IDs (`viewIndex('help')`), keine Nummern. Die Navigation ist in fünf Gruppen gegliedert:
- **Übersicht:** Projekte, Beispiele & Vorlagen, Dashboard, Portfolio
- **Projektarbeit:** Objekte, Struktur, Termine, Agil
- **Steuerung:** Berichte, Ressourcen, Delegationen
- **Konfiguration:** Prozessvorlage, Eingabelayout, Felddefinitionen
- **System:** Sicherungen, Einstellungen, Hilfe & Anleitung

Offen: Konfigurierbarkeit der sichtbaren Bereiche je Projekt und Adressatenprofil (Auftrag Abschnitt 41); weitere Gruppeneinträge (Ressourcen, Budget) entstehen mit ihren Phasen. `Strg+10` und höher sind nicht verlässlich.

## Hilfe
Eine Quelle, `src/renderer/help-content.ts`: Kapitel (Ziel, Voraussetzungen, Schritte, Beispiel, Ergebnis, typische Fehler, Screenshots mit nummerierten Markierungen), Schnellstart, FAQ, Einführung (Tour), Tooltips (`TIPS`). Daraus entstehen die Hilfeansicht, die Tooltips, das HTML- und das PDF-Handbuch (`npm run handbook`). Screenshots entstehen aus der laufenden App (`npm run help:screenshots`).
Absicherung: `tests/unit/help.test.mjs` – jeder in der Hilfe genannte Knopf- oder Feldname kommt im Quelltext vor; jede Ansicht hat ein Kapitel mit vorhandenem Bild; jeder Tooltip wird verwendet, hat Titel, vollständigen Text und ein vorhandenes Kapitel.

## Barrierefreiheit
axe (WCAG 2.0 bis 2.2 A/AA, hell und dunkel) prüft die Ansichten mit gefüllten Daten (e2e). Tastatur: alle Aktionen sind Schaltflächen oder Formularelemente; Fokus geht nach dem Seitenwechsel auf den Titel. Nicht ersetzt: Screenreader-Test, Zoom 200 % in allen V2-Ansichten, Prüfung der Tabulatorreihenfolge.
