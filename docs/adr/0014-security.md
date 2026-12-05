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
XLSX, JSON und `.ptdb` werden in einem eigenen Prozess mit Größen-, Eintrags- und Zeilenlimits gelesen.
Keine Formeln, Makros oder externen Verweise ausführen. XML ohne DTD und Entitäten.
Der eigene Codec wird portiert, damit sich der Export nicht ändert; der XML-Parser ist noch auszuwählen.

## Datenschutz
Keine Netzwerkverbindungen der App, keine Telemetrie, kein Auto-Update im MVP. Keine Zellwerte in Logs.
Datenbank und Sicherungen sind unverschlüsselt; Schutz durch Benutzerkonto und Datenträgerverschlüsselung.
Beim Teilen wird auf personenbezogene Daten hingewiesen. Tests nur mit synthetischen Daten.
