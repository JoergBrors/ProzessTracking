# ADR 0014 – Sicherheitsmodell
Status: angenommen · 05.12.2026

## Renderer
`nodeIntegration: false`, `contextIsolation: true`, `sandbox: true`. Inhalte aus dem App-Paket über ein eigenes
Protokoll, nicht `file://`. CSP `default-src 'none'` mit nur den benötigten `'self'`-Quellen, kein Inline-Skript.
Navigation, neue Fenster und Berechtigungsanfragen werden abgelehnt. Electron-Fuses: `RunAsNode` und
Node-Inspect aus, ASAR-Integrität an.

## IPC
Je Anwendungsfall ein Kanal, keine generischen Datei- oder SQL-Kanäle. Absender und Nutzdaten werden im
Main-Prozess geprüft. Dateipfade stammen nur aus nativen Dialogen und bleiben im Main-Prozess.

## Nicht vertrauenswürdige Dateien
XLSX wird im sandboxed Renderer gelesen (eigener Prozess ohne Node-Zugriff), JSON und `.ptdb` im Datendienst
(Utility-Prozess), jeweils mit Größenlimits.
Keine Formeln, Makros oder externen Verweise ausführen. XML ohne DTD und Entitäten.
Der Codec der PoC ist portiert und nutzt `DOMParser` des Renderers; keine zusätzliche Abhängigkeit.
Das Ergebnis wird im Datendienst erneut validiert.

## Datenschutz
Keine Netzwerkverbindungen der App, keine Telemetrie, kein Auto-Update im MVP. Keine Zellwerte in Logs.
Datenbank und Sicherungen sind unverschlüsselt; Schutz durch Benutzerkonto und Datenträgerverschlüsselung.
Beim Teilen wird auf personenbezogene Daten hingewiesen. Tests nur mit synthetischen Daten.
