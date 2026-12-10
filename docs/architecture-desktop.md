# Architektur und Datenmodell der Desktop-App
```mermaid
flowchart LR
  subgraph Renderer[Renderer, Sandbox]
    UI[Ansichten] --> D1[Domäne]
    XR[XLSX-Leser] --> UI
  end
  UI -->|pt.* je Anwendungsfall| PL[Preload]
  PL --> M[Main: Fenster, Dialoge, Menü, IPC-Prüfung]
  M -->|Nachrichten| S[Utility-Prozess: AppService]
  S --> R[Repository] --> DB[(prozesstracking.db)]
  S --> B[Backup / ptdb / XLSX-Schreiber] --> F[(Sicherungsordner)]
  B --> O[(optionaler Zielordner)]
```
| Verzeichnis | Inhalt |
|---|---|
| `src/domain` | reine Logik: Werte, Regeln, Validierung, Import-Zuordnung, Vorlagenoperationen |
| `src/service` | SQLite, Sicherung, Dateiformat |
| `src/main`, `src/preload` | Electron-Hülle |
| `src/renderer` | Oberfläche |

## Datenmodell
```mermaid
erDiagram
  project ||--o{ field : hat
  project ||--o{ object : hat
  field ||--o| step : ist
  step ||--o{ dependency : braucht
  step ||--o{ gate : prueft
  object ||--o{ cell : hat
  field ||--o{ cell : hat
  meta
```
Die Tabellen stehen in `src/service/schema.ts`. `meta` enthält Einstellungen (lokal) bzw. Exportangaben (`.ptdb`).
Strukturänderungen schreiben das Projekt in einer Transaktion neu; Werteingaben ändern eine Zelle.

## Messwerte
`npm run perf`, 10.000 Objekte × 30 Spalten, MacBook arm64, 05.12.2026: Import 0,6 s, Übersicht 0,2 s,
Öffnen 0,2 s, eine Eingabe 0,17 s, Feld umbenennen 1,6 s, Sicherung 1,1 s. 250 Spalten wurden nicht gemessen.

## Objektverwaltung und Delegation (ADR 0030)

Löschen, Wiederherstellen und der Papierkorb: `src/domain/trash.ts`, Oberfläche `src/renderer/view-trash.ts`. Neue Objekte aus Delegationen laufen durch denselben Vergleich wie Änderungen (`src/domain/delegation.ts`).
