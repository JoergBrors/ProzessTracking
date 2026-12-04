# ADR 0010 – Fachliche Feldnamen nachträglich bearbeiten
Status: akzeptiert für PoC 0.8 · 04.12.2026

## Kontext
Bereits importierte Projekte können technische Platzhalter wie „Spalte B“ enthalten. Anwender benötigen eindeutige fachliche Namen wie „Straße“, auch in der Prozess- und Regelkonfiguration. Neuimport darf nicht erforderlich sein.

## Entscheidung
- Die fachlichen Anzeigenamen in headers sind editierbar, über „Umbenennen“ direkt am Prozessschritt oder „Feldnamen bearbeiten“ im Template. Der Dialog unterstützt einzelne und mehrere Änderungen in einem Vorgang.
- Excel-Position und bisherige Exportüberschrift werden als sekundäre Informationen angezeigt. Bei neuen Importen sind die ursprünglichen Kopfzeilen weiterhin die Namensquelle. Leere/mehrdeutige Namen müssen geprüft werden; keine automatische Zuordnung nach einem NE4-spezifischen Buchstaben-Mapping.
- Spaltenindizes sind die Identität; rows, id, label, steps, deps, gates und bestehendes individuelles layout werden nicht umgeordnet oder verändert. Alle Regeloptionen und Vorgängerbeschriftungen werden in den bereits vorhandenen DOM-Elementen aktualisiert; noch nicht gespeicherte Regeländerungen werden dabei nicht verworfen.
- Bei Altprojekten ohne excelColumns wird das bisherige Exportschema beim ersten tatsächlichen Umbenennen eingefroren. Bei neuen Projekten bleiben die bereits gespeicherten Quellpositionen und Exportüberschriften unverändert.
- Leere und (ohne Beachtung der Groß-/Kleinschreibung) doppelte Namen werden vor dem Speichern abgewiesen. Die Änderung wird mit dem bestehenden Projekt im Browser sowie im JSON-Backup gespeichert.

## Grenzen
Historische Quellpositionen und ursprüngliche Überschriften können bei Altprojekten ohne Metadaten nicht rekonstruiert werden. Umbenennung ändert absichtlich nicht die Excel-Exportüberschrift. Automatisch erzeugte Anzeigegruppen können bei neu benannten Feldern neu erkannt werden, ein explizit gespeichertes Layout bleibt erhalten. Der PoC bleibt browserlokal.

## Prüfung
Neun zusätzliche Logiktests prüfen Altprojekte, Originalexport, Werte und Regeln, generische Namen, Validierung, Backup und Regelbeschreibung. Browserprüfung: vorhandenes Projekt mit „Spalte B“ öffnen, einen noch nicht gespeicherten Regelentwurf anlegen, Feld umbenennen, aktualisierte Regeloptionen und erhaltenen Entwurf kontrollieren, Regeln speichern, Seite neu laden und Export vergleichen. Testdaten verwenden.
