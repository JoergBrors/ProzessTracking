# Datenschutzgrenzen
- Datenbank, Sicherungen und Exporte sind **unverschlüsselt**. Konto und Datenträgerverschlüsselung schützen sie.
- Die App sendet keine Telemetrie. Ohne eingerichteten Assistenten stellt sie keine Netzwerkverbindungen her.
- **Assistent (freiwillig):** Nach Einrichtung und Zustimmung überträgt er bei „Verbindung prüfen“ erfundene Testdaten und bei „Fragen“ die Frage, den Gesprächsverlauf und die dafür gelesenen Projektdaten an den gewählten Anbieter (Microsoft Foundry, OpenAI oder Google). Es gelten dessen Bedingungen. Der Schlüssel liegt vom Betriebssystem verschlüsselt in `ai.json` im Datenverzeichnis, nicht in Datenbank, Sicherungen oder Exporten. Gespräche werden lokal gespeichert (siehe unten). Vor jeder Übertragung an einen neuen Empfänger ist eine Einwilligung nötig (ADR 0027); die Erklärung für Anwender steht in [privacy-policy.md](privacy-policy.md).
- „Als ZIP speichern“ bei einer gesicherten Version schreibt Projektdatei und Excel-Tabelle unverschlüsselt an den gewählten Ort; die App fragt vorher nach.
- Ein gewählter OneDrive-Ordner wird von OneDrive übertragen; Aufbewahrung und Versionen regelt der Tenant.
- Gelöschte Projekte bleiben in vorhandenen Sicherungen enthalten, bis diese rotiert oder von Hand gelöscht werden.
  Für gelöschte Projekte läuft keine Rotation. Kopien im Zielordner werden nicht automatisch entfernt.
- Gelöschte Objekte liegen im Papierkorb des Projekts und damit auch in `.ptdb`-Dateien und Sicherungen. „Endgültig löschen“
  entfernt ihre Werte aus dem Papierkorb, nicht aus Änderungshistorie, früheren Sicherungen oder weitergegebenen Dateien.
- Keine echten Kundendaten in dieses öffentliche Repository, in Issues oder in Testdaten.
- Unter Windows liegen die Daten je PC in `%LOCALAPPDATA%`; sie wandern nicht mit servergespeicherten Profilen.
- Delegationsdateien enthalten die gewählten Werte unverschlüsselt, auch im versteckten Blatt „_Ursprung“. Der
  Blattschutz ist kein Zugriffsschutz.
- Gelöschte Projekte behalten ihre letzte gültige Sicherung, bis sie endgültig gelöscht wird.
- Kein Mehrbenutzerbetrieb.

## Gespräche mit dem Assistenten
Ein Anhang wird nur mit der Frage übertragen, für die er gewählt wurde; im gespeicherten Gespräch steht nur sein Dateiname.
Die 30 neuesten Gespräche, einschließlich der dafür gelesenen Projektdaten, werden unverschlüsselt in der Datenbank gespeichert und sind Teil der Gesamtsicherung. Sie lassen sich einzeln löschen; ältere Sicherungen behalten sie. Das Löschen eines Projekts entfernt keine Gespräche.

## Internetrecherche
Nur nach Auswahl „Im Internet suchen“ und nur über Microsoft Foundry. Gesendet wird allein die Frage. Laut Microsoft können dabei Kosten entstehen und Daten außerhalb der Azure-Compliance-Grenze verarbeitet werden.

## Externe MCP-Server
Nur wenn der Benutzer einen Server einträgt und die Antwortart „Externe MCP-Server fragen“ wählt. An KI-Anbieter und Server gehen die Frage bzw. daraus gebildete Suchanfragen, keine Anhänge. Ohne „@“ keine Projektdaten und vom Verlauf nur das in dieser Antwortart Gesagte. Mit „@Server“ liest das Modell Projekte und Verlauf; sobald das geschehen ist, wartet jeder Aufruf mit Angaben an einen externen Server auf Bestätigung. Als „nur lesen“ gekennzeichnete Werkzeuge laufen direkt (die Kennzeichnung stammt vom Server), alle anderen erst nach Bestätigung des angezeigten Inhalts, als löschend gekennzeichnete nur bei mit „@“ genannten Servern und nach zusätzlicher Bestätigung. Token liegen vom Betriebssystem geschützt in `mcp.json` im Datenordner, nicht in Sicherungen.

Anforderungsdialoge des Assistenten (Fragen, Antworten, Entwurfsrevisionen) werden wie die Gespräche unverschlüsselt in der Datenbank und der Gesamtsicherung gespeichert. Mit dem Gespräch wird auch sein Dialog gelöscht, solange daraus kein Projekt entstanden ist; sonst bleibt er als Nachweis der Anforderungen beim Projekt. Beim endgültigen Löschen eines gelöschten Projekts entfällt auch sein Dialog. Sehr lange Gespräche werden gekürzt gespeichert. Aus älteren Sicherungen verschwindet nichts. Eine exportierte `.ptdb` enthält Fragen und Antworten des Anforderungsdialogs ihres Projekts (ohne Entwurfsstände).
