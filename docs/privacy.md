# Datenschutzgrenzen
- Datenbank, Sicherungen und Exporte sind **unverschlüsselt**. Konto und Datenträgerverschlüsselung schützen sie.
- Die App stellt keine Netzwerkverbindungen her und sendet keine Telemetrie.
- Ein gewählter OneDrive-Ordner wird von OneDrive übertragen; Aufbewahrung und Versionen regelt der Tenant.
- Gelöschte Projekte bleiben in vorhandenen Sicherungen enthalten, bis diese rotiert oder von Hand gelöscht werden.
  Für gelöschte Projekte läuft keine Rotation. Kopien im Zielordner werden nicht automatisch entfernt.
- Keine echten Kundendaten in dieses öffentliche Repository, in Issues oder in Testdaten.
- Unter Windows liegen die Daten je PC in `%LOCALAPPDATA%`; sie wandern nicht mit servergespeicherten Profilen.
- Delegationsdateien enthalten die gewählten Werte unverschlüsselt, auch im versteckten Blatt „_Ursprung“. Der
  Blattschutz ist kein Zugriffsschutz.
- Gelöschte Projekte behalten ihre letzte gültige Sicherung, bis sie endgültig gelöscht wird.
- Kein Mehrbenutzerbetrieb.
