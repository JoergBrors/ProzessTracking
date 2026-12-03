# ADR-0001: Browser-first ohne Deployment
Status: angenommen für PoC · 03.12.2026
## Kontext
Schneller Test ohne Backend, Build oder Deployment; lokale Datenhaltung.
## Entscheidung
Eine standalone index.html mit Vanilla JavaScript und CSS. localStorage mit versioniertem Schlüssel; JSON-Backup/Restore. HTML-Preview optional für synthetische Daten, lokaler Download bevorzugt.
## Alternativen
React/TypeScript mit Build, IndexedDB, GitHub Pages, serverseitige API.
## Konsequenzen
Sofort lokal lauffähig, geringe Komplexität. localStorage ist synchron, begrenzt und origin-abhängig; file:// Verhalten browserabhängig. Keine garantierte Persistenz oder Mehrbenutzerfähigkeit. Bei größerer Datenmenge auf IndexedDB migrieren. Drittanbieter-Vorschau ist kein vertrauenswürdiger Datenraum.
