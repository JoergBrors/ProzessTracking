# Allgemeine Zielarchitektur V2 (Entwurf)
Verbindlicher Auftrag und Abnahme: [#5](https://github.com/JoergBrors/ProzessTracking/issues/5). Kein Produktionscode vor Gate.

```mermaid
flowchart TD
 A[Adressaten: Management, PMO, Teams, Partner] --> B[Ansichten: Dashboard, Gantt, Kanban, Scrum, Tabellen]
 B --> C[Designer: Felder, Stammdaten, Regeln, Layout, Delegation, Adressaten]
 C --> D[Application: Import, Export, Planung, Delegation, Reporting]
 D --> E[Domain: typisierte Felder, Regeln, Nummernkreise, Formeln, Abhängigkeiten, Termine]
 E --> F[Repository: SQLite / Migration / Revision]
 D --> G[Master-XLSX: Daten + Metadaten + Historie]
 G <--> H[Excel-Delegation: Themenblöcke]
 H --> D
 F --> I[Backup / PTDB / optionaler Sync-Ordner]
```

## Verantwortlichkeiten
- Darstellung getrennt von Excel-Mapping; UI-Profile sind keine Berechtigungen.
- Feld-ID, Objekt-ID und Listeneintrags-ID stabil; fachliche IDs aus separaten Nummernkreisen.
- Typisierte Regeldefinition als gemeinsame Quelle; Excel-Compiler mit expliziter Kompatibilitätsmatrix. Eingaben niemals als Code ausführen; berechnete Werte neu bewerten, Regex mit Grenzen.
- SQLite autoritativ während App-Bearbeitung; XLSX ist vollständiges portables Abbild einer Revision. Externe Änderungen explizit importieren. Stabile IDs, eindeutige Version, Manifest/Hash, atomarer Export; veraltete oder gesperrte Master-Datei sichtbar melden.
- Delegationsmanifest lokal vertrauenswürdig aufbewahren; Baseline, Feld-/Objekt-IDs, Revision, Empfänger, erlaubter Umfang, Nummernreservierung, Dreiwege-Merge, Konflikte, atomare Übernahme, Audit. Keine versteckten vertraulichen Daten.
- Planungsgraph unterstützt EA/AA/EE/AE, Kalender, Versatz und Zyklenprüfung. Feste Zielmeilensteine von Prognosen trennen. Agile Iteration nicht mit Freigabezwang verwechseln.
- Methoden/Branchen über Vorlagen. Ziel Windows/macOS, Electron/TypeScript/SQLite aus #3, Offline, Sandbox, Accessibility, integrierte Hilfe, signierte Releases und CI.

## ADRs nach Freigabe
Metadaten und stabile IDs; sichere Regel-/Formelsprache; Excel-Formatvertrag und Kompatibilitätsprofile; Nummernkreise/Offline-Reservierung; Delegations-Trust-Modell; Graph/Terminrechnung; Migration und Recovery; Adressaten/Datenschutz. Abnahme per semantischem XLSX-Roundtrip, Regression NE4, Konflikt- und Missbrauchstests, echte Excel-Clients und OS-Tests.
