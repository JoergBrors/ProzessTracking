# Anwenderanleitung
**Projekt anlegen:** Name eingeben, dann Excel importieren, ein JSON-Backup der Browser-Version übernehmen oder die Demo anlegen.
Beim Excel-Import Kopf- und erste Datenzeile prüfen, Prozessspalten ankreuzen und den Importbericht bestätigen.

**Arbeiten:** *Objekte* speichert jede Eingabe sofort. *Prozessvorlage* (Feldnamen, Spalten, Regeln) speichert per Knopf.
*Eingabelayout* ändert nur die Darstellung.

**Sichern:** Automatisch bei laufender App nach Änderungen, beim Projektwechsel, beim Beenden und einmal je Tag.
Aufbewahrt werden heute und vier Tage davor. Den Ordner wählen Sie unter *Einstellungen*; standardmäßig liegt er im
App-Datenverzeichnis auf demselben Datenträger und schützt dann nicht vor dessen Ausfall.

**Wiederherstellen:** *Sicherungen* → *Prüfen* → als Kopie importieren oder das Projekt ersetzen.

**Teilen:** *Sicherungen* → *Teilen als .ptdb* oder *Excel exportieren*.

**Tasten:** Strg/Cmd+1…7 Bereiche, Strg/Cmd+F Suche, Strg/Cmd+S sichern.

**Datenort:** Windows `%LOCALAPPDATA%ProzessTracking`, macOS `~/Library/Application Support/ProzessTracking`.
Ein Projekt behält im Zielordner seine Dateinamen, auch nach dem Umbenennen.
Daten einer früheren Windows-Testversion werden beim ersten Start übernommen; die alte Kopie unter
`%APPDATA%prozesstracking` bleibt liegen. Danach nicht mehr mit der alten Version arbeiten.

**„Zugriff verweigert“:** Datei in Excel schließen, Synchronisierung abwarten, Schreibrechte prüfen. Die App versucht
den Zielordner beim nächsten Sicherungslauf erneut. Dateien mit Endung `.bak` im Zielordner nicht von Hand löschen.

Siehe auch [Datenschutzgrenzen](privacy.md).
