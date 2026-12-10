# ProzessTracking – NE4 Browser-PoC
Version 0.8 · 04.12.2026

## Desktop-App (Version 3.1.0)
macOS/Windows, offline, SQLite, mehrere Projekte, automatische Sicherungen. `npm ci && npm start`.
[Anwenderanleitung](docs/user-guide.md) · [Entwicklung](docs/development.md) · [Architektur](docs/architecture-desktop.md) ·
[Soll-Ist](docs/soll-ist.md) · [Testbericht](docs/test-report.md) · [Datenschutz](docs/privacy.md) · [Release](docs/release.md) ·
[Windows-Deployment](docs/windows-deployment.md) · [macOS-Signierung](docs/signing-macos.md) · [Abnahme-Checkliste](docs/abnahme-checkliste.md).
Hilfe in der App (F1), Demoprojekte, eigene Erklärungen je Projekt, Delegation als Excel mit Rückimport
([ADR 0016](docs/adr/0016-integrated-help-and-delegation.md)).
Neu in 3.1.0: Objekte löschen mit Papierkorb; neue Objekte per Excel erfassen lassen, auch beliebig viele Zeilen
([Beschreibung](docs/v3/delegation-objektverwaltung.md)); einstellbare Sicherungsstrategie und Zurücksetzen einzelner Werte
([Bericht](docs/v3/backup-abschlussbericht.md)).
Tag, Veröffentlichung und Store-Einreichung nur nach Freigabe des Eigentümers ([Release](docs/release.md)).

## Sofort testen – kein Deployment
- [Browser-Vorschau (Drittanbieter, ausschließlich fiktive Daten)](https://htmlpreview.github.io/?https://github.com/JoergBrors/ProzessTracking/blob/main/index.html)
- [HTML-Datei auf GitHub](https://github.com/JoergBrors/ProzessTracking/blob/main/index.html): über Download raw file herunterladen und lokal in aktuellem Chrome/Edge öffnen. Kein Build, npm, Server, CDN oder Backend.
- Bei blockierter Dateispeicherung alternativ lokal im Repository `python -m http.server 8000` ausführen und http://localhost:8000 öffnen. Kein Deployment.
- Der externe Vorschau-Dienst kann ausfallen und teilt ggf. einen Origin mit fremden Vorschauen. Keine echten Kundendaten in der Vorschau; lokale Testdaten ebenfalls nur gemäß Datenschutzvorgaben. Keine echten Daten ins öffentliche Repository committen.

## Umfang
Excel-Datei (.xlsx, beliebiges ausgewähltes Blatt) einlesen, Objekt-ID/Name/Prozessspalten zuordnen, Pflichtschritte und mehrere Vorgänger definieren, Meilenstein-Gates modellieren, Objekte anlegen und Status bearbeiten, Dashboard und Filter, Browser-Speicherung, Excel-Export sowie JSON-Backup inkl. Regeln. Eine fiktive NE4-Demo und eine herunterladbare Muster-XLSX sind integriert.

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
- [Automatisierte Regressionstests](docs/testing.md)
- [Bestandsanalyse Desktop-App](docs/analysis-desktop.md) und ADR 0011–0015

## Grenzen
PoC, keine Produktionsfreigabe. Ein Projekt je Browser-Origin; lokale Speicherung begrenzt, kein Mehrbenutzerbetrieb, keine zentrale Sicherung. XLSX: auswählbares Tabellenblatt und Kopfzeile (auch ohne Kopfzeile), leere/doppelte Header werden automatisch benannt; ignorierte Spalten werden nicht exportiert; keine XLS/XLSM-Unterstützung, keine Formeln/Formatierung/Datumsformatierung/anderen Blätter im Export. Zahlen und Datumsserien werden als Rohwerte in Text gespeichert. Excel-Import normalisiert bekannte Statuswerte, unbekannte bleiben als Text erhalten; nur die definierten Status werden regeltechnisch bewertet. ID muss eindeutig sein. Maximal 10.000 Zeilen, 250 Spalten, 20 MB Eingabe; Browser-Speichergrenze kann früher erreicht sein. Für den PoC ist kein automatisiertes Deployment eingerichtet.

## Neu in v0.2 – flexible Excel-Spaltendefinition
Wähle Blatt und Kopfzeile, prüfe die automatisch vorgeschlagenen Namen und Rollen anhand der Beispielwerte. Eine vorhandene eindeutige Objekt-ID zuordnen oder automatische IDs erzeugen, optional Anzeigename, mindestens ein Prozessschritt. Ohne Anzeigename wird die ID angezeigt. Kopfbereich und ignorierte Spalten werden nicht exportiert. Bei Fehlern mit IDs nennt der Assistent die tatsächliche Excel-Zeile. [ADR-0004](docs/adr/0004-flexible-import.md).

## Neu in v0.3 – vollständig eigene Spalten
Excel definiert das Template, keine vorgegebenen NE4-Spalten. Beliebige Überschriften, auch zunächst leere benannte Spalten, werden übernommen, sofern nicht ignoriert. Ohne ID-Spalte erzeugt der Assistent eine eindeutige Tracking-ID anhand der Excel-Zeilennummer; eine vorhandene Spalte bleibt erhalten, bei Namenskollision wird die neue ID eindeutig benannt. Die erzeugte ID wird exportiert. Im Abschnitt Eigene Spalten im Template ergänzen können nach dem Import Stammdaten und Prozessschritte hinzugefügt werden; neue Schritte starten Offen und sind zunächst Pflicht. Neue Spalten sind bei allen Objekten und im XLSX-/JSON-Export verfügbar. Statuswerte bleiben im PoC standardisiert; freie Textinformationen als Stammdaten zuordnen. [ADR-0005](docs/adr/0005-dynamic-schema.md).

## Neu in v0.4 – Prozesszeile als Vorlage
Standardmäßig definiert die erste befüllte Excel-Zeile die Prozessschritte, auch wenn ihre Statuswerte leer oder unbekannt sind. Jede folgende Zeile entspricht einem Objekt. Erkennbare ID-/Namens-/Stammdatenfelder werden als Ausnahmen vorgeschlagen; alle Rollen bleiben editierbar. Optional zweite Kopfzeile für Unterprozesse wählen: übergeordnete Bezeichnungen werden bei leeren Folgezellen nach rechts fortgeführt und mit Unterprozessnamen als `Gruppe / Schritt` verbunden. Die zweite Kopfzeile wird nicht als Objekt übernommen. Die Reihenfolge der Schritte entspricht der Excel-Spaltenreihenfolge; Abhängigkeiten werden manuell konfiguriert. Export verwendet eine flache Kopfzeile. [ADR-0006](docs/adr/0006-process-header-rows.md).

## Neu in v0.5 – Prozessspalten gezielt auswählen
Nach Auswahl des Blatts und der Kopfzeile sind standardmäßig keine Prozessspalten markiert. Setze pro Spalte die Checkbox Als Prozessschritt; die Rolle wird synchronisiert. Die Schaltflächen wählen Vorschläge, alle verfügbaren Stammdaten oder heben die Auswahl auf. ID, Anzeigename und ignorierte Spalten bleiben geschützt. Nicht ausgewählte Spalten bleiben als Stammdaten mit unveränderten Werten erhalten. Die Vorschau zeigt gewählte Schritte in Excel-Reihenfolge; mindestens einer ist erforderlich. [ADR-0007](docs/adr/0007-explicit-process-selection.md).

## Neu in v0.6 – echte Werte und bedingte Regeln
Prozessspalten können Status, Text/Kennung, Zahl, Datum, Ja/Nein oder Freigabe (nur Ja erfüllt) enthalten. Eingabetyp beim Import oder im Regeltemplate wählen. Wertschritte gelten bei gültigem Wert als erledigt (Freigabe nur bei Ja), ohne zusätzlichen manuellen Status. Das XLSX enthält die echten Werte; das JSON enthält auch Regeln und Typen. Vorgänger und Wertregeln (gefüllt, entspricht, erledigt, positive Zahl, Datumsreihenfolge) sind unabhängig. Wertregeln können immer oder ab N Kalendertagen vor einem Datum gelten, einschließlich überfälliger Termine. Fehlendes Bedingungsdatum aktiviert die Fristregel nicht. Ein bereits eingetragener Termin wird bei späterem Eintritt der Bedingung als Konflikt erkannt. Keine Hintergrundbenachrichtigung; Prüfung beim Rendern/Ändern. Mobile Regelkarten statt Mehrfachauswahl. Altprojekte bleiben kompatibel, jedoch können vorher als Status normalisierte Werte (z.B. 1) nicht automatisch rekonstruiert werden. [ADR-0008](docs/adr/0008-typed-values-and-conditional-gates.md).

## Neu in v0.7 – Eingabemaske gestalten und Datenbeginn wählen
Beim Import sind die fachlichen Überschriften primär, Excel-Buchstaben sekundär sichtbar. Kopfzeile, optionale Unterkopfzeile und erste Datenzeile separat angeben (z.B. Kopfzeile 1, Datenbeginn 5). Unter **Eingabemaske gestalten** Felder per Auf-/Ab-Schaltflächen verschieben, Anzeigegruppen frei benennen und halbe/ganze Feldbreite wählen. Auf kleinen Displays wird einspaltig dargestellt. Layoutänderungen werden lokal und im JSON-Backup gespeichert und ändern keine Excel-Spalten oder Prozessregeln. Für neu importierte Projekte speichert die Anwendung ursprüngliche Spaltenposition und Überschrift separat vom Anzeigenamen; ergänzte Felder und erzeugte IDs stehen rechts im Export. Ignorierte Felder bleiben ausgeschlossen; Export weiterhin flach ab Zeile 1, ohne Formatierung. Alte Projekte behalten ihr bisheriges Exportschema. [ADR-0009](docs/adr/0009-independent-entry-layout.md).

## Neu in v0.8 – Fachliche Feldnamen nachträglich ändern
Direkt in der Prozesskonfiguration am jeweiligen Schritt **Umbenennen** wählen oder im Template **Feldnamen bearbeiten** öffnen. Alle Feldnamen lassen sich ohne Neuimport korrigieren, z. B. „Spalte B“ zu „Straße“. Namen werden in Eingabemaske, Regeln, Vorgängerlisten, Auswahlfeldern und Fehlermeldungen verwendet. Bestehende Werte, Prozessabhängigkeiten, individuell gespeichertes Layout sowie bisherige Excel-Exportüberschriften und -positionen bleiben unverändert. Auch noch nicht gespeicherte Regeländerungen bleiben beim Umbenennen im Formular bestehen. Bei Altprojekten wird das bisherige Exportschema eingefroren; unbekannte historische Quellpositionen sind nicht rekonstruierbar. [ADR-0010](docs/adr/0010-editable-field-names.md).
