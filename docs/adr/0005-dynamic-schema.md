# ADR-0005: Excel als dynamisches Schema
Status: angenommen für PoC v0.3
## Kontext
NE4 ist ein Demo-Anwendungsfall; reale Excel-Listen haben beliebige eigene Spalten und nicht zwingend einen eindeutigen Schlüssel.
## Entscheidung
Importierte Spalten definieren das Schema. Kein festes fachliches Feld wird verlangt; ID kann aus Excel zugeordnet oder lokal als Tracking-ID erzeugt werden. Der Anwender ordnet mindestens einen Prozessschritt zu. Nach Import können Stammdaten und Prozessschritte angehängt werden; bestehende Indizes und Regeln bleiben erhalten. Neue Prozessschritte starten Offen und sind zunächst Pflicht. IDs sind unveränderlich. Erzeugte und ergänzte Spalten werden mitexportiert.
## Konsequenzen
Keine Codeänderung für neue Excel-Layouts. Einfache Schemaerweiterung ohne Migration. Keine freie Statuswertdefinition, automatische Verknüpfung von Reimporten, Spaltenlöschung oder Typkonvertierung in dieser Version. Generierte IDs sind innerhalb eines Imports eindeutig, nicht über veränderte Reimporte hinweg stabil.
