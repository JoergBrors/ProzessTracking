# ADR-0004: Flexibler Import-Assistent
Status: angenommen für PoC v0.2 · 03.12.2026
## Kontext
Reale Excel-Listen haben Titelzeilen, leere und doppelte Überschriften und mehrere Tabellenblätter. Der bisherige Import lehnt diese ab.
## Entscheidung
Zweistufiger Import: Blatt und Kopfzeile auswählen, danach pro befüllter Spalte Name und Rolle definieren. Automatische eindeutige Namen sind Vorschläge. Rollen: ID, Anzeigename, Stammdatum, Prozessschritt, ignorieren. Anzeigename optional, ID eindeutig, mindestens ein Prozessschritt. Modell v1 bleibt unverändert.
## Konsequenzen
Keine feste Excel-Struktur nötig. Kopfbereich und ignorierte Spalten entfallen im Export. Keine automatische fachliche Interpretation unbekannter Status oder Zusammenführung mehrerer Blätter; keine formatgetreue Excel-Reproduktion. Vorschläge müssen geprüft werden.

Ergänzt durch ADR-0005: automatische ID als Alternative zur vorhandenen ID-Spalte und dynamische Schemaerweiterung.
