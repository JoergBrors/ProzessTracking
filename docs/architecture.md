# Architektur – ProzessTracking PoC
## Ziel
Objektbezogene Prozesssteuerung im NE4-Ausbau, generisch aus einer Excel-Tabelle abgeleitet.
## Aufbau
```mermaid
flowchart TD
 A[XLSX Import] --> B[Spalten-Mapping]
 B --> C[Projektmodell]
 D[Template und Regeln] --> C
 C --> E[Regelprüfung und KPIs]
 E --> F[Objektübersicht und Detail]
 C --> G[localStorage]
 C --> H[XLSX Export]
 C --> I[JSON Backup]
```
Ein HTML-Artefakt enthält CSS, UI, Workflow-Logik, ZIP/XML-Codec. Keine Netzwerk-API. Keine Fremdbibliotheken. Modernes Chrome/Edge benötigt DecompressionStream deflate-raw für komprimierte XLSX-Eingaben. Datenmodell Version 1: headers (Array eindeutiger Spaltennamen), id/label (Spaltenindex), steps (col, required, deps), rows (Arrays von Textwerten). Abhängigkeiten bilden einen DAG. Status: Offen, In Bearbeitung, Erledigt, Nicht erforderlich. Letzterer nur für optionale Schritte. Vorhandene Inkonsistenzen werden angezeigt, neue Verletzungen durch Statusänderung verhindert. Pflichtfortschritt = erfüllte Pflichtschritte / Pflichtschritte; ohne Pflichtschritte alle Schritte. Blockiert heißt mindestens ein offenes Gate oder Regelverletzung, auch wenn andere Schritte ausführbar sind. Abgeschlossen hat Vorrang, wenn Pflichtumfang erfüllt und keine Verletzung. Stammdaten sind editierbar, IDs unveränderlich.
## Grenzen und Risiken
localStorage ist nicht verschlüsselt und kann gelöscht werden oder voll sein; Fehler werden angezeigt, JSON-Backup ist erforderlich. Ein Projekt pro Origin; keine Parallelbearbeitung. Keine produktiven Kundendaten im öffentlichen Repository oder bei Drittanbieter-Vorschauen. Keine Zertifizierung des XLSX-Parsers; ZIP- und Zeilenlimits, kein Ausführen von Formeln, Ausgabe als Inline-Text. Produktivlösung: getrennte Module/Tests, geprüfter Excel-Codec, IndexedDB, Rollen, Audit, zentraler Speicher und Datenschutzprüfung.

## Import-Assistent v0.2
Arbeitsmappe wird lokal geöffnet, ein Blatt ausgewählt und eine beliebige befüllte Kopfzeile oder keine Kopfzeile definiert. Nur befüllte Spalten ab dieser Zeile werden angeboten, Namen sind editierbar, leere/doppelte Namen werden eindeutig vorgeschlagen. Rollen werden auf kompakte Modellindizes abgebildet; ignorierte Spalten entfallen. Unverändertes Projektmodell v1.
