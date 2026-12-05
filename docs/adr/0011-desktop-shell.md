# ADR 0011 – Desktop-Hülle: Electron und TypeScript
Status: angenommen · 05.12.2026

## Kontext
Issue #3: installierbare, offlinefähige App für macOS und Windows mit gleicher Oberfläche. Die PoC ist HTML/JavaScript.

## Entscheidung
Electron mit TypeScript. Schichten mit einseitigen Abhängigkeiten:
```mermaid
flowchart LR
  UI[Renderer: UI] -->|typisierte IPC| P[Preload]
  P --> M[Main: Anwendungsdienste]
  M --> R[Repository: SQLite]
  M --> B[Backup-Dienst]
  M --> X[Import/Export-Prozess]
  UI --> D[Domäne: rein, ohne E/A]
  M --> D
  X --> D
```
Die Domäne ist die einzige Quelle der Regellogik. Main prüft jede Änderung erneut. `index.html` bleibt unverändert als Referenz.
Exakt gepinnte Versionen, Lockfile, automatisierte Lizenzprüfung. Stand heute: Electron 45.6.1.

## Alternativen
- **Tauri:** kleinere Pakete, aber verschiedene WebViews (WKWebView/WebView2) und Rust als zweite Sprache.
- **Nativ (Swift und .NET):** zwei Oberflächen und zwei Regelimplementierungen.
- **PWA:** kein verlässlicher Dateisystemzugriff für automatische Sicherungen.

## Folgen
Große Installer. Electron- und Chromium-Updates sind laufende Pflicht (nur unterstützte Major-Versionen ausliefern).
