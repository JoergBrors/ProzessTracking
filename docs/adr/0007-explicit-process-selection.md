# ADR-0007: Explizite Auswahl der Prozessspalten
Status: angenommen für PoC v0.5
## Kontext
Excel-Kopfzeilen enthalten sowohl Stammdaten als auch Prozessschritte. Eine automatische Klassifikation kann fachliche Felder falsch behandeln.
## Entscheidung
Standardmäßig keine Prozessspalte aktivieren. Checkbox je Spalte, mit Rollen-Auswahl synchronisiert. Auswahlvorschläge und Mehrfachaktionen optional. ID, Anzeigename und ignorierte Spalten sind bei Mehrfachaktionen geschützt. Erst bei Import werden ausgewählte Schritte in das Workflow-Modell überführt; ungewählte Spalten bleiben Stammdaten. Mindestens ein Schritt muss gewählt werden.
## Konsequenzen
Explizite fachliche Kontrolle, keine automatische Statusnormalisierung von Stammdaten. Ein zusätzlicher Auswahlschritt beim Import. Auswahl wird mit dem Projekt gespeichert; erneuter Import erfordert neue Zuordnung. Kein Datenmodellwechsel.
