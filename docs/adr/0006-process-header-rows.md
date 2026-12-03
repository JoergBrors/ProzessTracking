# ADR-0006: Prozessdefinition aus Excel-Kopfzeilen
Status: angenommen für PoC v0.4
## Kontext
Die erste Excel-Zeile enthält die fachlichen Prozessschritte. Datenzeilen enthalten objektbezogene Statuswerte. Optional gibt es eine zweite Zeile mit Unterprozessen.
## Entscheidung
Erste befüllte Zeile standardmäßig als Prozessdefinition interpretieren, unabhängig vom Statusinhalt. Bekannte ID- und Stammdatenbezeichnungen als Ausnahmen vorschlagen; Rollen manuell editierbar. Optional zweite Kopfzeile auswählen, Gruppenüberschrift nach rechts bis zur nächsten nichtleeren Gruppenbezeichnung fortführen und Unterprozess mit `Gruppe / Schritt` benennen. Nur Zeilen nach der letzten Kopfzeile sind Objekte. Reihenfolge entspricht Excel-Spaltenfolge.
## Konsequenzen
Keine automatische Ablaufabhängigkeit durch die Reihenfolge. Gruppen sind Namenspräfixe, keine eigenen Workflow-Knoten. Kein formatgetreuer zweizeiliger Export, sondern eindeutige flache Kopfzeile. Heuristische Rollen müssen bestätigt werden. Projektmodell v1 bleibt kompatibel.

Ergänzt durch ADR-0007: Prozessrollen aus der Kopfzeile werden nur noch vorgeschlagen, nicht automatisch ausgewählt.
