# ProzessTracking – NE4 Browser-PoC
Version 0.1 · 03.12.2026

## Sofort testen – kein Deployment
- [Browser-Vorschau (Drittanbieter, ausschließlich fiktive Daten)](https://htmlpreview.github.io/?https://github.com/JoergBrors/ProzessTracking/blob/poc/browser-workflow/index.html)
- [HTML-Datei auf GitHub](https://github.com/JoergBrors/ProzessTracking/blob/poc/browser-workflow/index.html): über Download raw file herunterladen und lokal in aktuellem Chrome/Edge öffnen. Kein Build, npm, Server, CDN oder Backend.
- Bei blockierter Dateispeicherung alternativ lokal im Repository `python -m http.server 8000` ausführen und http://localhost:8000 öffnen. Kein Deployment.
- Der externe Vorschau-Dienst kann ausfallen und teilt ggf. einen Origin mit fremden Vorschauen. Keine echten Kundendaten in der Vorschau; lokale Testdaten ebenfalls nur gemäß Datenschutzvorgaben. Keine echten Daten ins öffentliche Repository committen.

## Umfang
Excel-Datei (.xlsx, erstes Blatt) einlesen, Objekt-ID/Name/Prozessspalten zuordnen, Pflichtschritte und mehrere Vorgänger definieren, Meilenstein-Gates modellieren, Objekte anlegen und Status bearbeiten, Dashboard und Filter, Browser-Speicherung, Excel-Export sowie JSON-Backup inkl. Regeln. Eine fiktive NE4-Demo und eine herunterladbare Muster-XLSX sind integriert.

## Schnellstart
1. Demo öffnen; Montage vor Planung ist gesperrt.
2. Planung abschließen, Montage starten/abschließen, Fotodoku und Abnahme erledigen.
3. Im Template Vorgänger und Pflichtschritte konfigurieren; zyklische Regeln werden abgewiesen.
4. Muster-XLSX herunterladen, importieren, ID/Anzeigename und Prozessspalten prüfen, Regeln neu konfigurieren.
5. Excel exportieren; für vollständige Wiederherstellung JSON sichern. Excel enthält Werte, nicht Regeln.
6. Seite neu laden und Speicherung kontrollieren.

## Architektur und Doku
- [Architektur](docs/architecture.md)
- [ADR 0001 – Browser-first](docs/adr/0001-browser-first.md)
- [ADR 0002 – Prozessmodell](docs/adr/0002-process-model.md)
- [ADR 0003 – Excel-Roundtrip](docs/adr/0003-excel-roundtrip.md)
- [Testplan](docs/test-plan.md)

## Grenzen
PoC, keine Produktionsfreigabe. Ein Projekt je Browser-Origin; lokale Speicherung begrenzt, kein Mehrbenutzerbetrieb, keine zentrale Sicherung. XLSX nur erstes Arbeitsblatt, erste befüllte Zeile als Header; keine XLS/XLSM-Unterstützung, keine Formeln/Formatierung/Datumsformatierung/anderen Blätter im Export. Zahlen und Datumsserien werden als Rohwerte in Text gespeichert. Excel-Import normalisiert bekannte Statuswerte, unbekannte bleiben als Text erhalten; nur die definierten Status werden regeltechnisch bewertet. ID muss eindeutig sein. Maximal 10.000 Zeilen, 250 Spalten, 20 MB Eingabe; Browser-Speichergrenze kann früher erreicht sein. Für den PoC ist kein automatisiertes Deployment eingerichtet.
