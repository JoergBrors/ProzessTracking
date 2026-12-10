# ProzessTracking – Backup & Recovery Plus

## Quick-Win-Implementierung zur Verbesserung von Datensicherheit, Sicherungsverwaltung und Änderungshistorie

## 0. Repository und Arbeitsauftrag

Repository: https://github.com/JoergBrors/ProzessTracking

Referenzbranch: main

Referenzcommit der vorausgegangenen Quellcodeanalyse:

`b80f10010e7aefd92a433dc0f6861f3c736a0b45`

Vorgeschlagener Feature-Branch:

`feature/backup-recovery-plus`

Erstelle ein eigenes Epic beziehungsweise ein übergeordnetes GitHub-Issue für diese Weiterentwicklung und dokumentiere die einzelnen Anforderungen QW-01 bis QW-14.

Prüfe vor Beginn:

- Aktuellen Repository-Stand.
- Offene Pull Requests.
- Laufende Weiterentwicklungen.
- AGENTS.md und vorhandene Entwicklungsrichtlinien.
- Bestehende ADRs.
- Vorhandene Unit-, Integrations- und E2E-Tests.
- Bestehende Backup-, Restore- und Historienarchitektur.

Die nachfolgenden Quellcodeangaben beziehen sich auf die vorausgegangene Analyse von Main. Gleiche sie mit dem tatsächlichen Arbeitsstand ab.

Implementiere die Anforderungen vollständig, einschließlich Tests, Dokumentation und Benutzeroberfläche.

Erstelle abschließend einen Draft Pull Request.

Keine Veröffentlichung, kein automatischer Merge nach Main, keine Änderungen an Signierung, Store-Zertifizierung oder Release-Infrastruktur.

---

# 1. Zielsetzung

Ziel ist eine kurzfristig realisierbare und möglichst risikoarme Verbesserung der bestehenden Datensicherung von ProzessTracking.

Die vorhandene Architektur soll weiterverwendet werden.

Der Anwender soll:

- Automatische Sicherungen beim Programmstart erhalten.
- Während der Benutzung standardmäßig einmal pro Stunde automatisch sichern.
- Sicherungsintervalle selbst konfigurieren können.
- Unnötige Sicherungen bei unveränderten Daten vermeiden können.
- Sicherungsstände länger und gezielter aufbewahren können.
- Wichtige Sicherungen dauerhaft schützen können.
- Die vorhandene Änderungshistorie vollständig innerhalb der Sicherungen behalten können.
- Alte und neue Feldwerte vollständig einsehen können.
- Geeignete einzelne Änderungen sicher rückgängig machen können.
- Vor einer Wiederherstellung eine nachvollziehbare Vorschau erhalten.
- Den Sicherungsstatus und Speicherverbrauch erkennen können.

Diese Erweiterung bildet die Grundlage für eine spätere vollständige Time Machine.

Sie ist ausdrücklich noch keine vollständige granulare historische Rekonstruktion sämtlicher Projektzustände.

---

# 2. Abgrenzung des Entwicklungsumfangs

## 2.1 Bestehende Architektur beibehalten

Weiterhin verwenden:

- SQLite.
- Bestehende Repository-Schicht.
- Bestehenden AppService.
- Bestehende PTDB-Dateien.
- Bestehende Vollsicherungen.
- SQLite Online Backup API.
- Bestehende Excel-Sicherungen.
- Bestehende OneDrive-Spiegelung.
- Bestehendes Metadatenmodell.
- Bestehende zentrale Dateninterpretation.
- Bestehende Electron-IPC-Struktur.
- Bestehende Benutzeroberfläche.

## 2.2 Nicht Bestandteil dieser Ausbaustufe

Nicht implementieren:

- Vollständiges Event-Sourcing.
- Vollständige Time Machine für beliebige historische Projektzustände.
- Vollständige Snapshot- und Delta-Replay-Engine.
- Inkrementelle Sicherungsketten.
- Externe Historienarchive.
- Neue Datenbanktechnologie.
- Grundlegende Neustrukturierung der gesamten Repository-Schicht.
- Umfassendes Redesign der Anwendung.
- Cloud-Datenbank.
- Mehrbenutzer-Synchronisierung.

Vermeide nach Möglichkeit eine Datenbankschema-Migration.

Falls eine kleine Schemaerweiterung für nachweislich sichere Datenintegrität notwendig ist, begründe diese im ADR. Vermeide dagegen unsichere Metadaten-Konstruktionen allein zur Verhinderung einer Migration.

---

# 3. Bestehende Quellcodebefunde

## 3.1 src/main/main.ts

In der vorausgegangenen Analyse wurden folgende Funktionen festgestellt:

- Start-Flush nach 5 Sekunden.
- Periodischer Flush alle 10 Minuten.
- Behandlung von before-quit.
- Behandlung des Windows-Sitzungsendes.
- Weiterleitung von Servicefunktionen über IPC.
- Manuelle Sicherung über das Anwendungsmenü.

Relevanter Bereich: ungefähr Zeilen 348–380.

Aktuell:

```typescript
setTimeout(() => void service('flush').catch(() => {}), 5_000);

setInterval(() => void service('flush').catch(() => {}), 10 * 60_000);
```

Diese hartcodierte Sicherungssteuerung muss überprüft und durch eine konfigurierbare Lösung ersetzt beziehungsweise konsolidiert werden.

Fehler dürfen nicht ausschließlich durch leere catch()-Blöcke verborgen bleiben.

## 3.2 src/service/app-service.ts

Relevante Funktionen:

- settings()
- changed()
- cancel()
- backup()
- flush()
- mirror()
- setBackupRoot()
- restorePoints()
- backupFile()
- restoreMissing()
- restoreReplace()
- restoreSettings()
- history()
- log()
- update()
- setValue()

Relevante Bereiche der vorausgegangenen Analyse:

- Einstellungen ab Zeile 101.
- Sicherungsstatus ab Zeile 149.
- Wertänderungen ab Zeile 416.
- Historienverwaltung ab Zeile 515.
- Backup-Timer ab Zeile 911.
- Master-Excel-Timer ab Zeile 936.
- Backup-Warteschlange ab Zeile 1097.
- Flush ab Zeile 1145.
- Sicherungsordner ab Zeile 1163.
- Wiederherstellung ab Zeile 1212.
- RestoreSettings ab Zeile 1490.

changed() löst bisher verzögerte Sicherungen aus.

Die bisherige 60-Sekunden-Backup-Logik muss von der Master-Excel-Aktualisierung getrennt betrachtet werden.

## 3.3 src/service/backup.ts

Bestehende Funktionen:

- cutoffDay()
- listSets()
- rotate()
- purgeSets()
- publish()
- backupProject()
- backupAll()
- mirrorSet()
- purgeMirror()

backupAll() verwendet bereits die SQLite Online Backup API.

backupProject() erzeugt eine projektbezogene PTDB-Datei und eine Excel-Sicherung.

rotate() hält derzeit im Wesentlichen einen Stand pro Tag innerhalb des vorhandenen Aufbewahrungsfensters.

Diese vorhandenen Funktionen sollen gezielt erweitert und nicht vollständig ersetzt werden.

## 3.4 src/domain/v2/history.ts

Aktueller Befund:

```typescript
export const HISTORY_LIMIT = 2000;
```

Historische Werte werden bei der Erstellung auf 500 Zeichen gekürzt.

append() begrenzt die Historie auf die letzten 2000 Einträge.

parseHistory() begrenzt ebenfalls die Anzahl.

Die vorhandene Historie enthält:

- Revision.
- Zeitpunkt.
- Ereignis.
- Objekt.
- Feld.
- Vorher.
- Nachher.

Stabile Feld- und Objekt-IDs sind in diesem bisherigen HistoryEntry-Modell nicht durchgängig vorhanden.

Historische Einträge dürfen deshalb nicht ungeprüft als sichere Rollback-Grundlage verwendet werden.

## 3.5 src/service/repository.ts

Relevante Funktionen:

- Repository.create()
- Repository.replace()
- Repository.restore()
- Repository.setCells()
- addEvents()
- changedStatus()
- markBackup()
- setMeta()

setCells() unterstützt bereits die Ausführung ergänzender Schreiboperationen innerhalb derselben Transaktion.

Diese Möglichkeit soll für die atomare Dokumentation neuer Feldänderungen weiterverwendet werden.

Prüfe alle bestehenden Aufrufer hinsichtlich ihrer Transaktionsgrenzen.

## 3.6 src/service/ptdb.ts

Prüfe:

- Erstellung projektbezogener Sicherungsdateien.
- Übernahme projektbezogener Metadaten.
- Lesen älterer Sicherungen.
- Restore-Pfade.
- SQLite Authorizer.
- Schema- und Integritätsprüfung.

Insbesondere muss geprüft werden, ob die unter hist:<uuid> abgelegte Historie vollständig in projektbezogene PTDB-Sicherungen übernommen und bei einer Wiederherstellung tatsächlich wiederhergestellt wird.

## 3.7 src/renderer/view-system.ts

Bestehende Funktionen:

- backupsView()
- settingsView()
- Sicherungsvorschau.
- Sicherungsvergleich.
- Wiederherstellung.
- Änderungshistorie.

Die Oberfläche zeigt derzeit nur die letzten 100 Änderungseinträge an.

Erweitere diese vorhandene Oberfläche.

Keine zusätzliche konkurrierende Einstellungs- oder Sicherungsanwendung entwickeln.

## 3.8 Weitere relevante Dateien

Prüfe bedarfsgerecht:

- src/preload/preload.cts
- src/service/process.ts
- src/service/schema.ts
- src/service/datadir.ts
- src/service/master-book.ts
- src/service/master-export.ts
- src/renderer/app.ts
- src/renderer/context.ts
- src/renderer/app.css
- src/renderer/help.ts
- src/renderer/help-content.ts

Neue Module nur dort erstellen, wo sie die bestehende Implementierung sinnvoll entlasten.

---

# 4. ADR – Architekturentscheidung

Erstelle einen ADR mit der nächsten freien Nummer.

Titel:

**Backup & Recovery Plus – Configurable Backup Policy and Safe History Recovery**

Berücksichtige insbesondere:

- ADR 0012 – SQLite Storage.
- ADR 0013 – Backup and File Format.
- ADR 0014 – Security.
- ADR 0018 – Stable IDs.
- ADR 0019 – Excel Format Contract.
- ADR 0020 – Migration and Compatibility.
- ADR 0022 – Event Table and Data Model.
- ADR 0023 – Central Data Interpretation.

Dokumentiere:

1. Bestehende Sicherungsarchitektur.
2. Identifizierte Einschränkungen.
3. Neue Sicherungsstrategie.
4. Unterschied zwischen Autosave, Historie und Backup.
5. Konfigurierbare Sicherungseinstellungen.
6. Neue Aufbewahrungsregeln.
7. Sicherheitsanforderungen bei Feld-Rollbacks.
8. Grenzen der bestehenden Historie.
9. Kompatibilität mit alten Sicherungen.
10. Vorbereitung einer späteren vollständigen Time Machine.

Dokumentiere ausdrücklich, welche Teile von ADR 0013 durch die neue Sicherungsstrategie ersetzt werden.

---

# 5. QW-01 – Automatische Sicherung beim Programmstart

Priorität: P0

## Anforderung

Beim Start von ProzessTracking soll automatisch eine Sicherung im Hintergrund erzeugt werden.

Standard: aktiviert.

## Umsetzung

- Nach erfolgreichem Öffnen und Validieren der Datenbank einen Sicherungsauftrag einplanen.
- Benutzeroberfläche möglichst früh verfügbar machen.
- Nicht unnötig auf die Fertigstellung einer normalen Start-Sicherung warten.
- Bestehende Online Backup API weiterverwenden.
- Eine vollständige Sicherung der Datenbank erstellen.
- Bestehende Projektsicherungen entsprechend ihrer Aktualität berücksichtigen.
- Vorhandene Migrationssicherungen nicht ersetzen.
- Keine parallele Sicherung starten.
- Sicherungsgrund „Programmstart“ dokumentieren.
- Zeitpunkt und Ergebnis speichern.

Eine Start-Sicherung soll auch dann durchgeführt werden, wenn seit der letzten Sitzung keine Änderungen erfolgt sind.

Bei mehreren unmittelbar aufeinanderfolgenden Programmstarts dürfen identische Startaufträge sinnvoll zusammengefasst werden, sofern ein nachweislich gültiger und identischer Sicherungsstand vorhanden ist.

## Fehlerbehandlung

Wenn eine Sicherung beim Start fehlschlägt:

- Anwendung grundsätzlich weiterhin verfügbar halten.
- Fehler sichtbar anzeigen.
- Letzte gültige Sicherung erhalten.
- Erneuten Sicherungsversuch ermöglichen.
- Keine Daten löschen.

Eine fehlgeschlagene obligatorische Migrationssicherung ist davon getrennt zu behandeln.

## Abnahme

- Start-Sicherung ist standardmäßig aktiviert.
- Start-Sicherung kann deaktiviert werden.
- Sicherung enthält den vollständigen konsistenten Datenstand.
- Start-Sicherung blockiert nicht unnötig die Benutzeroberfläche.
- Fehler sind für den Anwender sichtbar.

---

# 6. QW-02 – Konfigurierbares Sicherungsintervall

Priorität: P0

## Standardkonfiguration

60 Minuten.

## Verfügbare Einstellungen

- Deaktiviert.
- 15 Minuten.
- 30 Minuten.
- 60 Minuten.
- 120 Minuten.
- 240 Minuten.

Die Einstellung gilt für die laufende Anwendung.

Bei geschlossener Anwendung werden keine Sicherungen erzeugt.

## Umsetzung

Prüfe und konsolidiere:

- Start-Timer in main.ts.
- Periodischen Flush in main.ts.
- Backup-Timer in AppService.changed().
- Flush bei Projektwechsel.
- Flush bei Programmende.
- Bestehende Master-Excel-Timer.

Es darf nur eine zentrale zeitliche Steuerung automatischer Sicherungen geben.

Verwende nach Möglichkeit die vorhandene AppService- und Timer-Architektur.

Erstelle nur bei Bedarf ein kleines separates Modul, beispielsweise:

`src/service/backup-policy.ts`

Die vorhandene Backup-Warteschlange bleibt zentraler Ausführungspunkt.

## Verhalten bei geänderter Einstellung

Wird das Intervall geändert:

- Alten periodischen Timer beenden.
- Neuen Timer korrekt starten.
- Keine doppelten Timer erzeugen.
- Kein Neustart erforderlich.
- Einstellung dauerhaft speichern.
- Nächsten Sicherungszeitpunkt neu berechnen.

## Standby

Bei Wiederaufnahme nach einem Ruhezustand:

- Überfällige Sicherung erkennen.
- Höchstens einen notwendigen Nachholauftrag erzeugen.
- Keine Vielzahl verpasster Sicherungen gleichzeitig ausführen.

## Abnahme

- Standardmäßig alle 60 Minuten.
- Änderungen der Einstellung werden sofort übernommen.
- Keine konkurrierenden automatischen Sicherungs-Timer.
- Manuelle Sicherungen funktionieren weiterhin.
- Sicherheitsrelevante Sicherungen bleiben unabhängig vom Intervall aktiv.

---

# 7. QW-03 – Sicherung nur bei Änderungen

Priorität: P0

## Anforderung

Periodische Sicherungen sollen standardmäßig nur bei Änderungen durchgeführt werden.

Einstellung:

„Periodisch nur bei Änderungen sichern“

Standard: aktiviert.

## Bestehende Grundlage

Repository enthält bereits:

- revision.
- backupRevision.
- lastBackupAt.

Verwende diese Informationen für die bestehende projektbezogene Änderungserkennung.

## Vollsicherungen

Die Dirty-Erkennung einer Vollsicherung darf sich nicht ausschließlich auf Projekt-Revisionsnummern verlassen.

Berücksichtige auch relevante:

- Einstellungen.
- Neue Projekte.
- Gelöschte Projekte.
- Archivierungsänderungen.
- Sonstige gesicherte Metadaten.
- Änderungen der vorhandenen Historie.
- Weitere gesicherte Anwendungsdaten.

Verwende einen geeigneten zentralen Änderungsstand beziehungsweise einen konsistenten Zustandsfingerabdruck.

Rein technische Metadaten dürfen nicht dauerhaft neue Sicherungen auslösen.

Beispiele:

- Letzter Backup-Zeitpunkt.
- Fortschrittsanzeige.
- Letzter Timer-Lauf.
- Technischer Fehlerstatus.

## Änderungen während einer Sicherung

Eine Sicherung muss eindeutig dokumentieren, welchen Datenstand sie enthält.

Wenn während der Sicherung eine neue Änderung erfolgt:

- Darf diese Änderung nicht fälschlich als bereits gesichert markiert werden.
- Muss sie für den nächsten Sicherungslauf berücksichtigt werden.

markBackup() beziehungsweise vergleichbare Funktionen dürfen nur den tatsächlich gesicherten Stand markieren.

## Ausnahmen

Folgende Sicherungen dürfen unabhängig vom Dirty-Status ausgeführt werden:

- Manuelle Sicherung.
- Erforderliche Sicherheitssicherung.
- Start-Sicherung entsprechend Konfiguration.
- Migration.
- Ausdrücklich erzwungene Sicherung.

## Abnahme

- Keine periodischen Duplikate ohne Änderungen.
- Projekt- und globale Änderungen werden erkannt.
- Änderungen während laufender Sicherungen bleiben korrekt als ungesichert markiert.
- Technische Backup-Metadaten erzeugen keine Endlosschleife.

---

# 8. Trennung von Autosave, Master-Excel und Backup

Diese Anforderung ist verbindlich.

Die bisherige Architektur besitzt sowohl automatische Datensicherungen als auch Master-Excel-Aktualisierungen.

Die Änderung der Sicherungsintervalle darf die bestehende fachliche Speicherung nicht verzögern.

Es gelten folgende Verantwortlichkeiten:

| Funktion | Verhalten |
|---|---|
| Operative SQLite-Speicherung | Unmittelbar bei bestätigter Eingabe |
| Änderungshistorie | Unmittelbar bei dokumentierter Änderung |
| Master-Excel-Aktualisierung | Weiterhin entsprechend bisheriger Strategie |
| Periodisches Backup | Standardmäßig alle 60 Minuten |
| Startbackup | Entsprechend Einstellung |
| Sicherheitsbackup | Vor kritischen Operationen |

Insbesondere changed() und flush() müssen vollständig hinsichtlich ihrer bisherigen Mehrfachverantwortlichkeiten untersucht werden.

Falls notwendig, trenne kleine Hilfsfunktionen für:

- Markierung fachlicher Änderungen.
- Master-Excel-Aktualisierung.
- Automatische Sicherung.
- Spiegelungswiederholung.
- Sicherungsrotation.

Kein unnötiges Refactoring der übrigen Anwendungslogik.

---

# 9. Zusätzliche Sicherungsereignisse

## 9.1 Konfigurierbare Ereignisse

Implementiere:

- Beim Programmstart sichern: Standard aktiviert.
- Beim Programmende sichern: Standard aktiviert.
- Beim Projektwechsel sichern: Standard deaktiviert.
- Nur bei Änderungen sichern: Standard aktiviert.

## 9.2 Verpflichtende Sicherheitssicherungen

Unabhängig vom periodischen Intervall:

- Vor einem Rollback.
- Vor dem Löschen eines Projektes.
- Vor einer Datenbankmigration.
- Vor dem Ersetzen eines bestehenden Projektes.
- Vor einem destruktiven Excel-Import.
- Vor einem Master-Merge, sofern Daten überschrieben oder gelöscht werden.
- Vor vergleichbaren destruktiven Massenoperationen.

Bereits vorhandene Sicherheitsmechanismen erhalten.

Ein destruktiver Vorgang darf erst nach erfolgreicher und geprüfter Sicherheitssicherung durchgeführt werden.

Bei einem Sicherungsfehler:

- Vorgang abbrechen.
- Verständliche Fehlermeldung anzeigen.
- Aktuelle Daten unverändert erhalten.

## 9.3 Programmende

Verwende die vorhandene before-quit-Logik.

Berücksichtige:

- Laufende Sicherungen.
- Noch nicht gesicherte Änderungen.
- Konfiguration.
- Bereits erfolgreich abgeschlossene Sicherungsstände.
- Fehlerbehandlung.
- Windows-Sitzungsende.

Keine Endlosschleife beim Beenden.

Keine unbegründete Erfolgsmeldung, wenn eine Sicherung aufgrund eines erzwungenen Betriebssystemendes nicht abgeschlossen werden konnte.

---

# 10. QW-04 – Konfigurierbare Aufbewahrungsdauer

Priorität: P0

## Ziel

Die bisherige Rotation mit einem Sicherungsstand pro Tag erweitern.

Keine vollständige komplexe Archivierungsengine entwickeln.

## Standardwerte

| Sicherungskategorie | Aufbewahrung |
|---|---|
| Stündliche Sicherungen | 24 Stunden |
| Tagessicherungen | 7 Tage |
| Wochensicherungen | 4 Wochen |
| Monatssicherungen | 12 Monate |
| Manuelle Sicherungen | Unbegrenzt |
| Migrationssicherungen | Unbegrenzt |
| Geschützte Sicherheitssicherungen | Bis zur ausdrücklichen Freigabe |
| Letzte gültige Sicherung | Immer |

## Umsetzung

Erweitere in backup.ts:

- rotate().
- cutoffDay().
- Manifest-Auswertung.
- Ermittlung geschützter Sicherungen.

Die vorhandene Generationenverwaltung soll weiterverwendet werden.

Eine physische Sicherung kann mehreren Aufbewahrungskategorien entsprechen.

Beispiel:

Eine Sicherung vom Sonntag um 18:00 Uhr kann zugleich Tages- und Wochensicherung sein.

Keine physische Kopie allein aufgrund mehrfacher Kategorisierung erzeugen.

Es genügt, geeignete vorhandene Sicherungen durch die Rotation zu erhalten.

## Sicherheitsregeln

Automatische Rotation darf niemals:

- Die letzte gültige Sicherung löschen.
- Geschützte Sicherungen löschen.
- Manuelle Sicherungen ungefragt löschen.
- Migrationssicherungen löschen.
- Fremde Sicherungsdateien löschen.
- Manuell veränderte Dateien ungeprüft löschen.
- Frühere Sicherungsordner automatisch bereinigen.
- Die Historie der aktiven Datenbank löschen.

Archivierte und gelöschte Projekte behalten weiterhin mindestens ihre letzte gültige Sicherheitsreserve.

Erst nach erfolgreicher Validierung einer neuen Sicherung darf die Rotation ausgeführt werden.

## Konfigurationsänderung

Wird die Aufbewahrungsdauer verkürzt:

- Voraussichtlich betroffene Sicherungen anzeigen.
- Geschützte Sicherungen ausschließen.
- Letzte gültige Sicherung ausschließen.
- Irreversible Bereinigung ausdrücklich bestätigen lassen.

## Abwärtskompatibilität

Vorhandene Manifestdateien müssen weiterhin lesbar sein.

Wenn bei älteren Sicherungen der ursprüngliche Sicherungsgrund unbekannt ist, darf dies nicht zu einer unbeabsichtigten Löschung möglicherweise manuell erzeugter Sicherungen führen.

Kennzeichne solche Sicherungen gegebenenfalls als Legacy-Sicherungen und behandle sie konservativ.

---

# 11. QW-05 – Geschützte manuelle Sicherungen

Priorität: P0

## Anforderung

Der Anwender muss eine vorhandene Sicherung dauerhaft vor automatischer Rotation schützen können.

Manuell erstellte Sicherungen sind standardmäßig geschützt.

## Manifest-Erweiterung

Erweitere das bestehende Manifest abwärtskompatibel um geeignete optionale Angaben:

- backupId.
- reason.
- protected.
- protectedAt.
- description.
- Gegebenenfalls formatVersion.

Mögliche Sicherungsgründe:

- startup.
- periodic.
- shutdown.
- project-switch.
- manual.
- pre-rollback.
- pre-import.
- pre-delete.
- pre-replace.
- migration.
- legacy-unknown.

Vermeide eine inkompatible Änderung vorhandener Manifestformate.

## Benutzeroberfläche

In der Sicherungsübersicht:

- Sicherungsgrund anzeigen.
- Geschützte Sicherung kennzeichnen.
- Sicherung schützen.
- Schutz aufheben.
- Optionale Beschreibung bearbeiten.

Beispiele für Beschreibungen:

- „Projektabnahme“.
- „Vor Kundenimport“.
- „Abschluss Bauabschnitt 1“.
- „Vor Änderung der Prozessstruktur“.

## Sicherheitsregeln

Das Aufheben eines Schutzes darf nicht automatisch unmittelbar zur Löschung führen.

Eine endgültige Löschung muss separat nachvollziehbar sein.

Änderungen an Schutzinformationen müssen absturzsicher gespeichert werden.

Die Prüfsummen der gesicherten Nutzdaten müssen gültig bleiben.

---

# 12. QW-06 – Vollständige vorhandene Historie in Sicherungen

Priorität: P0

Dies ist eine zentrale Sicherheitsanforderung.

## Ausgangssituation

Die bestehende Änderungshistorie wird über AppService.history() und AppService.log() verwaltet.

Ablage:

`hist:<projekt-uuid>`

innerhalb des vorhandenen SQLite-Metadatenbereichs.

## Prüfung

Untersuche konkret:

- backupAll().
- backupProject().
- PTDB-Erzeugung.
- Repository.data().
- Repository.restore().
- restoreMissing().
- restoreReplace().
- Import als neues Projekt.
- Import als unabhängige Kopie.
- Master-Excel-Export.
- Wiederherstellung aus früheren Sicherungsordnern.

Erstelle einen automatisierten Test, der vor einer Sicherung mehrere Historieneinträge erzeugt und nach der Wiederherstellung deren vollständige Übereinstimmung prüft.

Falls die bisherige Implementierung die Historie bereits teilweise übernimmt, erweitere nur die fehlenden Pfade.

## Vollsicherungen

Eine Vollsicherung muss die vollständige zum Sicherungszeitpunkt vorhandene Historie aller enthaltenen Projekte besitzen.

Nutze weiterhin die bestehende SQLite Online Backup API.

Prüfe, dass keine zugehörigen Metadaten unbeabsichtigt ausgeschlossen werden.

## Projektsicherungen

Eine projektbezogene PTDB-Sicherung muss enthalten:

- Aktuellen Projektzustand.
- Zugehörige Statusereignisse.
- Vollständige vorhandene Änderungshistorie des betreffenden Projektes.
- Gegebenenfalls neue stabile Historienreferenzen.
- Relevante Projektmetadaten.

Die Historie anderer Projekte darf nicht in einer projektbezogenen Sicherung enthalten sein.

## Wiederherstellung

Bei Wiederherstellung:

- Historie vollständig übernehmen.
- Projekt-UUID korrekt behandeln.
- Bei einer unabhängigen Kopie die neue Projektidentität berücksichtigen.
- Objekt- und Feldreferenzen gegebenenfalls sicher neu zuordnen.
- Nicht auflösbare Historienreferenzen kennzeichnen.
- Keine falschen Rollback-Zuordnungen erzeugen.

## Wichtig

„Vollständige Historie“ bedeutet innerhalb dieses Quick Wins:

Alle tatsächlich vorhandenen und aufbewahrten Historieneinträge zum Sicherungszeitpunkt.

Es bedeutet nicht, dass bereits durch frühere Begrenzungen oder Kürzungen verlorene Daten nachträglich rekonstruiert werden können.

Zeige diesen Unterschied in der Dokumentation und Benutzeroberfläche klar an.

## Abnahme

- Historie nach Vollbackup wieder vorhanden.
- Historie nach PTDB-Export und -Import wieder vorhanden.
- Vollständige vorhandene Historie in der Sicherung nachweisbar.
- Keine fremden Projekthistorien im Projektexport.
- Alte PTDB-Dateien weiterhin lesbar.
- Keine stillschweigende Kürzung beim Restore.

---

# 13. QW-07 – Vollständige historische Feldwerte speichern

Priorität: P0

## Ausgangssituation

In src/domain/v2/history.ts werden Vorher- und Nachher-Werte auf 500 Zeichen gekürzt.

Diese Kürzung verhindert eine sichere Wiederherstellung langer Texte.

## Anforderung

Neue Historieneinträge müssen die vollständigen kanonischen vorherigen und nachfolgenden Feldwerte speichern.

Entferne die bisherige zusätzliche Kürzung auf 500 Zeichen für Nutzwerte.

Bestehende fachliche Eingabe- und Sicherheitsgrenzen bleiben erhalten.

Keine unkontrolliert großen Eingaben durch die Historien-API ermöglichen.

## Anzeige

Lange Werte dürfen in der Oberfläche:

- Eingeklappt werden.
- Verkürzt dargestellt werden.
- Über eine Detailansicht vollständig geöffnet werden.

Die gespeicherten Werte dürfen dabei nicht verkürzt werden.

## Legacy-Historie

Bereits vorhandene Historieneinträge können gekürzt sein.

Diese Einträge dürfen nicht nachträglich als vollständig bestätigt werden.

Insbesondere bei genau 500 Zeichen langen Altwerten muss berücksichtigt werden, dass eine frühere Kürzung möglich ist.

Für neue Einträge geeignete Kennzeichnungen vorsehen, beispielsweise:

- historyFormatVersion.
- valuesComplete.
- stableReferencesAvailable.

Die konkreten Feldnamen an die vorhandene Architektur anpassen.

## Excel-Kompatibilität

Prüfe vorhandene:

- historyRows().
- historyFromRows().
- Master-Excel-Historie.
- Excel-Import.
- Excel-Export.

Excel besitzt eigene Zell- und Dateiformatgrenzen.

Wenn vollständige historische Werte nicht in das bisherige Excel-Format passen:

- Nicht stillschweigend abschneiden.
- Anwender informieren.
- Vollständige Werte weiterhin innerhalb der SQLite- beziehungsweise PTDB-Sicherung erhalten.

Excel-Historienimporte dürfen nicht automatisch als vertrauenswürdige Rollback-Grundlage gelten.

---

# 14. QW-08 – Konfigurierbare Historiengröße

Priorität: P1

## Ausgangssituation

HISTORY_LIMIT beträgt derzeit 2000.

Die vorhandene Historie wird als JSON in den Metadaten abgelegt.

Bei jeder Erweiterung kann daher eine erneute Verarbeitung und Speicherung der gesamten Historie notwendig sein.

Eine unbegrenzte Historie innerhalb dieses bestehenden JSON-Modells ist nicht Bestandteil des Quick Wins.

## Einstellungen

Maximale aufbewahrte Historieneinträge pro Projekt:

- 2000.
- 5000.
- 10000.
- 20000.

Vorgeschlagener neuer Standard: 10000.

Prüfe anhand von Performance-Messungen, ob dieser Standard ohne spürbare Verschlechterung vertretbar ist.

Falls nicht, verwende einen nachvollziehbar begründeten niedrigeren Standard.

## Umsetzung

Prüfe:

- HISTORY_LIMIT.
- append().
- parseHistory().
- historyFromRows().
- AppService.history().
- AppService.log().
- Excel-Import.
- PTDB-Import.
- Restore.

Die reine Lesefunktion parseHistory() darf bei einer Sicherungsvorschau oder Wiederherstellung nicht unbeabsichtigt vorhandene Einträge entfernen.

Trenne deshalb:

1. Validierung und Lesen.
2. Anzeige.
3. Aufbewahrungsbegrenzung bei fachlichen Schreiboperationen.

## Aufbewahrungsverhalten

Wenn durch Erreichen der konfigurierten Obergrenze ältere Einträge entfernt werden:

- Anwender transparent darüber informieren.
- Anzahl entfernter Einträge dokumentieren.
- Deutlich anzeigen, ab welchem Zeitpunkt Historie verfügbar ist.
- Sicherstellen, dass keine unbemerkte Kürzung während eines reinen Import- oder Lesevorgangs erfolgt.

Bei Reduzierung des eingestellten Limits:

- Betroffene Einträge ermitteln.
- Vorherige Sicherung anbieten beziehungsweise verbindlich erstellen.
- Ausdrückliche Bestätigung verlangen.
- Erst danach die Reduzierung anwenden.

## Spätere Migration

Neue Historieninformationen müssen so gestaltet werden, dass sie später in ein normalisiertes Versionsjournal übernommen werden können.

Keine unbeschränkte JSON-Historie einführen.

---

# 15. QW-09 – Erweiterte Historienansicht

Priorität: P1

## Ziel

Sämtliche vorhandenen Historieneinträge sollen innerhalb der Anwendung zugänglich sein.

Die bisherige Begrenzung auf 100 angezeigte Einträge ersetzen.

## Umsetzung

Erweitere backupsView() in:

`src/renderer/view-system.ts`

Implementiere eine einfache paginierte Darstellung.

Seitengrößen:

- 25.
- 50.
- 100.

Standard: 50.

Keine vollständige Darstellung mehrerer Tausend DOM-Elemente.

## Filter

- Zeitraum.
- Objekt.
- Feld.
- Ereignis.
- Revision.
- Suchbegriff.

## Tabelle

Spalten:

- Revision.
- Datum und Uhrzeit.
- Objekt.
- Feld.
- Ereignis.
- Vorher.
- Nachher.
- Wiederherstellbarkeit.
- Aktion.

## Detailansicht

Bei Auswahl eines Eintrags:

- Vollständigen alten Wert anzeigen.
- Vollständigen neuen Wert anzeigen.
- Aktuellen Wert anzeigen, falls eindeutig zuordenbar.
- Zeitpunkt anzeigen.
- Projektbezug anzeigen.
- Historienstatus anzeigen.
- Rollback-Verfügbarkeit anzeigen.
- Begründung anzeigen, falls kein sicherer Rollback möglich ist.

## Historienstatus

Unterscheide mindestens:

- Neue vollständige Historieninformation.
- Legacy-Historie.
- Nur dokumentierte Änderung.
- Nicht eindeutig zuordenbarer Eintrag.
- Für Feld-Rollback geeignet.
- Nicht für Feld-Rollback geeignet.

Ein nicht wiederherstellbarer Historieneintrag soll weiterhin angezeigt werden.

---

# 16. QW-10 – Sicheres Rückgängigmachen einzelner Feldänderungen

Priorität: P1

## Ziel

Einzelne geeignete Wertänderungen innerhalb des bestehenden Datenmodells sicher rückgängig machen.

Keine vollständige historische Projektrekonstruktion implementieren.

## 16.1 Erweiterung des bestehenden HistoryEntry-Modells

Prüfe eine abwärtskompatible Erweiterung um optionale Angaben:

- Eindeutige History-ID.
- Projekt-UUID.
- Objekt-UUID.
- Feld-UUID.
- Ereignistyp.
- Vollständigkeit des Wertes.
- Herkunft des Eintrags.
- Referenz auf eine vorherige rückgängig gemachte Änderung.

Diese Angaben sollen möglichst aus den bereits vorhandenen stabilen IDs des V2-Datenmodells übernommen werden.

Keine Zuordnung allein anhand sichtbarer Feldnamen oder Spaltennummern.

## 16.2 Atomare Speicherung

Nutze nach Möglichkeit die bestehende Repository.setCells()-Transaktion einschließlich ihres also()-Callbacks.

Fachliche Wertänderung und zugehöriger neuer Historieneintrag müssen gemeinsam gespeichert werden.

Ein Fehler bei der Historienerstellung darf nicht zu einer unvollständig dokumentierten, als erfolgreich gemeldeten Rollback-Operation führen.

## 16.3 Voraussetzungen für einen Feld-Rollback

Ein Rollback darf nur angeboten werden, wenn:

- Der Historieneintrag aus einer vertrauenswürdigen lokalen Änderung stammt.
- Der vorherige Wert vollständig gespeichert wurde.
- Das ursprüngliche Objekt eindeutig identifiziert werden kann.
- Das ursprüngliche Feld eindeutig identifiziert werden kann.
- Objekt und Feld aktuell noch existieren.
- Der Feldtyp mit dem alten Wert kompatibel ist.
- Die aktuelle fachliche Validierung erfolgreich ist.
- Berechnete Felder nicht direkt manipuliert werden.
- Keine unzulässigen Änderungen an Nummernkreisen erfolgen.
- Keine geschützten Delegationsinformationen verändert werden.
- Keine zwischenzeitlichen Konflikte unbemerkt überschrieben werden.

Wenn die aktuelle Architektur eine Voraussetzung nicht zuverlässig überprüfen kann, muss der Rollback für den betroffenen Eintrag deaktiviert sein.

## 16.4 Legacy-Historie

Alte Historieneinträge ohne stabile IDs oder garantierte vollständige Werte grundsätzlich nicht automatisch für einen Feld-Rollback freigeben.

Sie bleiben für die Dokumentation und manuelle Einsicht verfügbar.

Keine automatische Zuordnung aufgrund zufällig gleicher Feld- oder Objektnamen.

## 16.5 Rollback-Vorschau

Vor der Ausführung anzeigen:

- Projekt.
- Objekt.
- Feld.
- Historische Revision.
- Zeitpunkt der Änderung.
- Aktuellen Wert.
- Wiederherzustellenden Wert.
- Ergebnis der Validierung.
- Betroffene berechnete Werte, soweit bestimmbar.
- Mögliche Regelkonflikte.
- Hinweis auf vorherige Sicherheitssicherung.

Beispiel:

Revision 128:

Montagestatus wurde von „Offen“ auf „Erledigt“ geändert.

Aktueller Wert: Erledigt.

Vorgeschlagener Wiederherstellungswert: Offen.

## 16.6 Konfliktprüfung

Vor Ausführung:

- Aktuelle Projekt-Revision prüfen.
- Aktuelles Objekt und Feld prüfen.
- Aktuellen Wert prüfen.
- Prüfen, ob seit dem ausgewählten Historieneintrag weitere Änderungen an diesem Feld vorgenommen wurden.

Nicht allein auf Wertgleichheit vertrauen.

Beispiel:

Offen → Erledigt → Offen → Erledigt.

Der aktuelle Wert entspricht möglicherweise dem Wert eines älteren Historieneintrags, obwohl zwischenzeitlich mehrere weitere Änderungen erfolgt sind.

Falls die vorhandenen Informationen keine sichere Konfliktprüfung erlauben, keinen automatischen Rollback durchführen.

## 16.7 Ausführung

Ablauf:

1. Historieneintrag auswählen.
2. Rollback-Eignung prüfen.
3. Vorschau erstellen.
4. Anwender bestätigen lassen.
5. Geprüfte Sicherheitssicherung erzeugen.
6. Erwartete Projekt-Revision erneut prüfen.
7. Bestehende zentrale Wertänderungslogik verwenden.
8. Formeln und Regeln entsprechend der aktuellen fachlichen Logik behandeln.
9. Neue Historieninformation atomar speichern.
10. Projektansicht aktualisieren.
11. Ergebnis anzeigen.

Keine direkte ungeprüfte SQL-Änderung einzelner Feldwerte.

Verwende den bestehenden zentralen Eingabe- und Validierungspfad, beispielsweise setValue() beziehungsweise eine daraus gemeinsam genutzte interne Funktion.

## 16.8 Neue Revision

Ein Rollback ist eine neue fachliche Änderung.

Beispiel:

Revision 128: Offen → Erledigt.

Revision 129: Andere Änderung.

Revision 130: Erledigt → Offen, Grund „Rollback von Revision 128“.

Die ursprünglichen Historieneinträge bleiben erhalten, soweit sie innerhalb der konfigurierten Aufbewahrung liegen.

## 16.9 Begrenzung

In dieser Ausbaustufe nicht anbieten:

- Vollständiger Objekt-Rollback.
- Vollständiger Projekt-Rollback auf eine beliebige Eingaberevision.
- Historische Rekonstruktion gelöschter Felddefinitionen.
- Rückgängigmachen komplexer Nummernkreisänderungen.
- Wiederaktivierung abgeschlossener Delegationen.

Die vorhandenen projektbezogenen Sicherungs- und Restore-Funktionen bleiben weiterhin verfügbar.

---

# 17. QW-11 – Sicherungsvorschau erweitern

Priorität: P1

Die bestehende Sicherungsvorschau soll weiterverwendet werden.

Keine vollständige Time-Machine-Rekonstruktion implementieren.

## Bei Auswahl einer Sicherung anzeigen

- Projektname.
- Sicherungsdatum.
- Sicherungszeitpunkt.
- Projekt-Revision.
- Sicherungsgrund.
- Dateigröße.
- Integritätsstatus.
- Anzahl vorhandener Historieneinträge.
- Ältester vorhandener Historieneintrag.
- Neuester vorhandener Historieneintrag.
- Schutzstatus.
- Speicherort.

## Vergleich mit aktuellem Projekt

Erweitere den bestehenden Sicherungsvergleich um geeignete Angaben:

- Anzahl geänderter Felder.
- Anzahl betroffener Objekte.
- Anzahl neu hinzugekommener Objekte.
- Anzahl nicht mehr vorhandener Objekte.
- Alter und aktueller Feldwert.
- Relevante Strukturabweichungen, sofern bereits sicher ermittelbar.

Stabile IDs für Vergleiche bevorzugen.

## Historie innerhalb einer Sicherung

Der Anwender soll die in der Sicherung vorhandene Änderungshistorie ansehen können, ohne die Sicherung vorher vollständig wiederherzustellen.

Dazu:

- Sicherungsdatei sicher öffnen.
- Historie schreibgeschützt auslesen.
- Paginierte Ansicht bereitstellen.
- Quelle klar kennzeichnen.
- Aktive Datenbank unverändert lassen.

## Wichtige Einschränkung

Die Anzeige einzelner Historieneinträge aus einer Sicherung bedeutet nicht automatisch, dass der gesamte Projektzustand zu jeder einzelnen Revision rekonstruiert werden kann.

Biete nur solche Vorschau- und Wiederherstellungsfunktionen an, die die vorhandenen Daten zuverlässig unterstützen.

---

# 18. QW-12 – Optionale Komprimierung

Priorität: P2

## Ziel

Speicherbedarf der Sicherungen reduzieren, sofern dies ohne unverhältnismäßige Änderungen möglich ist.

## Umsetzung

Prüfe zunächst vorhandene ZIP- beziehungsweise Komprimierungsfunktionen im Repository.

Verwende möglichst bestehende Bibliotheken.

Eine optionale Komprimierung darf nur implementiert werden, wenn die Sicherung anschließend:

- Vollständig lesbar ist.
- Direkt oder über kontrolliertes Entpacken geprüft werden kann.
- Die bestehende Vorschaufunktion unterstützt.
- Vollständig wiederherstellbar ist.
- Die ursprünglichen Prüfsummen beziehungsweise geeignete neue Prüfsummen besitzt.

Alte DB- und PTDB-Sicherungen müssen weiterhin lesbar sein.

## Sicherheitsregeln

- Keine unkontrollierten Archivpfade.
- Schutz vor Path Traversal.
- Begrenzung entpackter Dateigrößen.
- Kontrollierte temporäre Verzeichnisse.
- Keine Veränderung der Originaldatei während der Vorschau.
- Keine Löschung der Original-Sicherung, bevor die komprimierte Sicherung vollständig geprüft wurde.

## Abgrenzung

Keine inkrementelle Sicherung implementieren.

Falls die Komprimierung eine umfangreiche Änderung des vorhandenen Dateiformats erfordert, verschiebe QW-12 ausdrücklich in die nächste Ausbaustufe.

Dokumentiere diesen Fall im Abschlussbericht.

Die übrigen Sicherheitsanforderungen dürfen dadurch nicht verzögert werden.

---

# 19. QW-13 – Sicherungsstatus und Speicherübersicht

Priorität: P1

## 19.1 Statusanzeige

Erweitere die bestehende Statusanzeige in:

- AppService.
- src/renderer/app.ts.
- src/renderer/view-system.ts.

Anzuzeigende Zustände:

- Daten gespeichert.
- Änderungen noch nicht gesichert.
- Sicherung läuft.
- Sicherung erfolgreich.
- Sicherung fehlgeschlagen.
- Automatische Sicherung deaktiviert.
- Externer Sicherungsordner nicht erreichbar.
- OneDrive-Spiegelung ausstehend.

Anzuzeigende Informationen:

- Letzte erfolgreiche Sicherung.
- Nächste geplante periodische Sicherung.
- Aktuelles Sicherungsintervall.
- Sicherungsziel.
- Letzter Fehler.
- Anzahl noch nicht gesicherter Projekte.

Autosave und Backup-Erfolg müssen klar unterschieden werden.

## 19.2 Speicherübersicht

Zeige mindestens:

- Größe der SQLite-Datenbank.
- Größe vorhandener WAL-Dateien, sofern relevant.
- Gesamtgröße der lokalen Sicherungen.
- Anzahl der Sicherungsstände.
- Anzahl geschützter Sicherungsstände.
- Anzahl vorhandener Historieneinträge des ausgewählten Projektes.
- Größe der gespeicherten Historie, soweit mit vertretbarem Aufwand messbar.
- Freien Speicher am Sicherungsziel, soweit verfügbar.

Die JSON-Nutzdatenlänge darf nicht als exakte physische SQLite-Speicherbelegung ausgegeben werden.

Kennzeichne solche Werte als Schätzung.

## 19.3 Speicherwarnung

Konfigurierbare Warnschwellen:

- 1 GB.
- 2 GB.
- 5 GB.
- 10 GB.
- Deaktiviert.

Standard: 2 GB für den verwalteten Sicherungsbestand.

Zusätzliche Warnung bei unzureichendem freiem Speicher am Sicherungsziel.

Eine Warnung darf keine automatische irreversible Löschung auslösen.

## 19.4 Manueller Sicherungsauftrag

Biete getrennte Aktionen an:

- Aktuelles Projekt sichern.
- Alle Projekte und Einstellungen sichern.

Eine manuelle Sicherung muss entsprechend ihrer tatsächlichen Ausführung eindeutig als Projekt- oder Vollsicherung gekennzeichnet sein.

---

# 20. Benutzeroberfläche – Einstellungen

Erweitere settingsView() in:

`src/renderer/view-system.ts`

Neuer Abschnitt:

**Datensicherung & Wiederherstellung**

## Gruppe A – Automatische Sicherungen

- Beim Programmstart sichern.
- Sicherungsintervall.
- Periodisch nur bei Änderungen sichern.
- Beim Programmende sichern.
- Beim Projektwechsel sichern.

## Gruppe B – Aufbewahrung

- Stündliche Sicherungen in Stunden.
- Tagessicherungen in Tagen.
- Wochensicherungen in Wochen.
- Monatssicherungen in Monaten.
- Manuelle Sicherungen automatisch schützen.

Verbindliche Schutzregeln sichtbar erklären:

- Letzte gültige Sicherung bleibt immer erhalten.
- Migrationssicherungen sind geschützt.
- Kritische Sicherheitssicherungen bleiben geschützt.

## Gruppe C – Änderungshistorie

- Maximale Historieneinträge pro Projekt.
- Anzahl aktuell gespeicherter Einträge.
- Ältester vorhandener Eintrag.
- Neuester vorhandener Eintrag.
- Hinweis auf vollständige Speicherung neuer Werte.
- Hinweis auf eingeschränkte Wiederherstellbarkeit alter Einträge.

## Gruppe D – Speicher und Sicherungsorte

- Lokaler Sicherungsordner.
- Bestehender Spiegelordner.
- Speicherverbrauch.
- Speicherwarnung.
- Optionale Komprimierung, sofern vollständig implementiert.

## Gruppe E – Status und Aktionen

- Letzte erfolgreiche Sicherung.
- Nächste geplante Sicherung.
- Aktueller Sicherungsstatus.
- Jetzt sichern.
- Sicherungsübersicht öffnen.
- Standardeinstellungen wiederherstellen.

Das Wiederherstellen von Standardeinstellungen darf keine bestehenden Sicherungen löschen.

## Gestaltung

Bestehendes Designsystem weiterverwenden.

Berücksichtige:

- Hellmodus.
- Dunkelmodus.
- Schriftgrößeneinstellungen.
- Einfache Ansicht.
- Tastaturbedienung.
- Screenreader.
- Kleine Fenstergrößen.
- Bestehende CSS-Klassen.

Kein Redesign anderer Anwendungsteile.

---

# 21. Speicherung der Einstellungen

Verwende das vorhandene SQLite-Metadatenmodell, sofern geeignet.

Beispielsweise eine gemeinsame versionierte Konfiguration unter:

`backup_policy`

Vorgeschlagene Struktur:

```json
{
  "version": 1,
  "backupOnStart": true,
  "intervalMinutes": 60,
  "onlyIfChanged": true,
  "backupOnExit": true,
  "backupOnProjectSwitch": false,
  "retention": {
    "hourlyHours": 24,
    "dailyDays": 7,
    "weeklyWeeks": 4,
    "monthlyMonths": 12
  },
  "protectManualBackups": true,
  "historyLimit": 10000,
  "storageWarningMB": 2000,
  "compressionEnabled": false
}
```

Die Struktur ist ein Vorschlag.

Passe sie an die bestehende Architektur und Namenskonvention an.

## Validierung

- Nur erlaubte Sicherungsintervalle akzeptieren.
- Keine negativen Aufbewahrungswerte.
- Keine ungültigen oder unkontrolliert großen Historienlimits.
- Fehlende Eigenschaften durch geeignete Standardwerte ergänzen.
- Unbekannte oder beschädigte Konfiguration kontrolliert behandeln.
- Konfiguration auch auf Serviceebene validieren.

Keine ausschließliche Speicherung im Renderer oder Browser-LocalStorage.

## Wiederherstellung

Die Einstellungen müssen:

- Neustarts überstehen.
- In Vollsicherungen enthalten sein.
- Selektiv wiederhergestellt werden können.
- Auf anderen Computern sicher übernommen werden können.

Nicht vorhandene Pfade müssen weiterhin erkannt und entsprechend der vorhandenen RestoreSettings-Logik behandelt werden.

---

# 22. API und IPC

Erweitere bestehende Freigaben in:

- src/main/main.ts.
- src/preload/preload.cts.
- src/service/process.ts, falls erforderlich.
- Renderer-Context.

Vorgeschlagene zusätzliche Funktionen:

- getBackupSettings()
- setBackupSettings()
- getBackupStatus()
- getStorageUsage()
- backupNow()
- protectBackup()
- unprotectBackup()
- listHistory()
- getHistoryEntry()
- previewHistoryRollback()
- executeHistoryRollback()
- previewBackupHistory()

Prüfe, welche bestehenden Funktionen erweitert statt neu eingeführt werden können.

Alle Parameter server- beziehungsweise serviceseitig validieren.

Keine generische SQL-Ausführung über IPC ermöglichen.

Keine ungeprüften beliebigen Dateipfade zulassen.

Manipulierte Sicherungsdateien dürfen keinen Schreibzugriff auf die aktive Datenbank erhalten.

Bestehende Authorizer- und Sicherheitsmechanismen erhalten.

---

# 23. Hintergrundverarbeitung und Ausfallsicherheit

Nutze die vorhandene Backup-Warteschlange.

Es darf maximal ein automatischer beziehungsweise manueller Sicherungsauftrag gleichzeitig ausgeführt werden.

Redundante Aufträge sinnvoll zusammenfassen.

Sicherheitssicherungen müssen kontrolliert priorisiert werden.

Prüfe die tatsächliche Service-Prozessarchitektur.

Untersuche insbesondere, ob synchron ausgeführte PTDB-Erzeugung, Excel-Export, Hashberechnung oder Dateiverifikation normale Eingaben blockieren.

Ein Promise allein garantiert keine nebenläufige Verarbeitung.

Im Quick Win keine umfangreiche Worker-Infrastruktur erzwingen.

Falls größere Arbeiten nachweislich blockieren:

- Bestehende Service-Prozessmöglichkeiten verwenden.
- Engpass gezielt beheben.
- Performance vor und nach der Änderung messen.
- Nicht erreichte Anforderungen klar dokumentieren.

Eine automatische Sicherung darf keine beschädigte oder unvollständige Datei als erfolgreich veröffentlichen.

Bestehende temporäre Dateien, Manifest- und Prüfsummenlogik weiterverwenden.

Bei einem Fehler:

- Vorherige gültige Sicherung erhalten.
- Fehlerstatus speichern.
- Anwender verständlich informieren.
- Wiederholung ermöglichen.

---

# 24. OneDrive und externe Sicherungsordner

Bestehende OneDrive-Spiegelung vollständig erhalten.

Keine operative SQLite-Datenbank in ein synchronisiertes OneDrive-Verzeichnis verschieben.

Nur geprüfte, konsistente Sicherungsdateien spiegeln.

Die vorhandene Logik stabiler Dateinamen und des Schutzes neuerer externer Stände darf nicht verloren gehen.

Falls ein externer Ordner nicht erreichbar ist:

- Aktive Datenbank bleibt verfügbar.
- Fehler verständlich anzeigen.
- Bereits gültige lokale Sicherungen erhalten.
- Erneute Spiegelung ermöglichen.
- Keine neuere externe Sicherung ungeprüft überschreiben.

Unterscheide:

1. Lokale Daten gespeichert.
2. Lokale Sicherung erfolgreich.
3. Sicherung in den Spiegelordner kopiert.
4. Tatsächlicher Cloud-Synchronisierungsstatus unbekannt beziehungsweise nicht verifiziert.

Keine erfolgreiche OneDrive-Cloud-Synchronisierung behaupten, wenn lediglich eine Datei in den lokalen OneDrive-Ordner kopiert wurde.

---

# 25. Automatisierte Tests

QW-14 umfasst ADR, Dokumentation und die nachfolgenden Regressionstests.

Priorität: P0.

Erweitere insbesondere:

- tests/unit/service.test.mjs
- tests/unit/history.test.mjs
- tests/unit/retention.test.mjs
- tests/unit/recovery.test.mjs
- tests/unit/migration-files.test.mjs
- tests/unit/robustness.test.mjs
- tests/unit/capacity.test.mjs
- tests/unit/scale.test.mjs
- tests/unit/v2-persistence.test.mjs
- tests/unit/v2-roundtrip.test.mjs
- tests/unit/master-merge.test.mjs
- tests/unit/master-export.test.mjs
- tests/unit/architecture.test.mjs
- tests/e2e/app.spec.cjs
- tests/e2e/performance.spec.cjs

Erstelle zusätzliche Testdateien nur bei Bedarf.

## 25.1 Backup-Tests

- Startbackup standardmäßig aktiviert.
- Startbackup kann deaktiviert werden.
- Standardintervall 60 Minuten.
- Konfigurierbare Intervalle funktionieren.
- Änderung des Intervalls während des Betriebs.
- Keine doppelten Timer.
- Kein periodisches Backup ohne Änderungen, wenn aktiviert.
- Periodisches Backup mit Änderungen.
- Globale Metadatenänderungen werden berücksichtigt.
- Neue Änderungen während einer Sicherung werden korrekt erkannt.
- Manuelles Backup funktioniert unabhängig vom Intervall.
- Programmende entsprechend Konfiguration.
- Projektwechsel entsprechend Konfiguration.
- Standby und Wiederaufnahme.
- Fehlgeschlagene Sicherung wird sichtbar angezeigt.

Verwende kontrollierbare Testuhren und Fake-Timer.

Tests dürfen nicht tatsächlich 60 Minuten warten.

## 25.2 Aufbewahrungstests

- Mehrere stündliche Sicherungen bleiben erhalten.
- Tagessicherungen bleiben entsprechend Einstellung erhalten.
- Wochensicherungen bleiben erhalten.
- Monatssicherungen bleiben erhalten.
- Manuelle Sicherungen bleiben geschützt.
- Migrationssicherungen bleiben geschützt.
- Letzte gültige Sicherung bleibt immer erhalten.
- Fremde Dateien werden nicht gelöscht.
- Frühere Sicherungsordner werden nicht automatisch bereinigt.
- Archivierte und gelöschte Projekte behalten ihre Sicherheitsreserve.
- Fehlgeschlagene neue Sicherung führt nicht zum Verlust der letzten gültigen Sicherung.
- Alte Manifestformate werden korrekt behandelt.

## 25.3 Historientests

- Neue Vorher-/Nachher-Werte mit mehr als 500 Zeichen bleiben vollständig erhalten.
- Bestehende Legacy-Historie bleibt lesbar.
- Historienlimit ist konfigurierbar.
- Keine stille Kürzung beim Lesen.
- Keine stille Kürzung beim Importieren einer Sicherung.
- Bestehende Historie bleibt nach Neustart vorhanden.
- Alte Historieneinträge ohne sichere Referenzen werden nicht automatisch für Rollback freigegeben.
- Historienfilter funktionieren.
- Paginierung funktioniert.

## 25.4 Backup- und Restore-Historientests

- Vollsicherung enthält sämtliche vorhandenen Historieneinträge.
- Projektsicherung enthält sämtliche zugehörigen Historieneinträge.
- Projektsicherung enthält keine fremde Projekthistorie.
- Wiederherstellung übernimmt die Historie vollständig.
- Wiederherstellung nach Projektlöschung.
- Import als unabhängige Kopie.
- Stabile Referenzen bleiben korrekt oder werden sicher neu zugeordnet.
- Alte PTDB-Dateien bleiben lesbar.
- Manipulierte Sicherungsdateien werden abgewiesen.
- Vorschau verändert die aktive Datenbank nicht.

## 25.5 Feld-Rollback-Tests

- Geeigneter neuer Historieneintrag kann rückgängig gemacht werden.
- Rollback erzeugt eine neue Revision.
- Ursprüngliche Historieneinträge bleiben erhalten.
- Stabile Objekt-ID wird verwendet.
- Stabile Feld-ID wird verwendet.
- Feldumbenennung führt nicht zu falscher Zuordnung.
- Spaltenverschiebung führt nicht zu falscher Zuordnung.
- Gelöschtes Objekt wird nicht falsch zugeordnet.
- Gelöschtes Feld wird nicht falsch zugeordnet.
- Unvollständige Legacy-Historie ist nicht rollbackfähig.
- Ungültiger alter Wert wird abgewiesen.
- Zwischenzeitliche Änderungen werden erkannt.
- Veraltete Rollback-Vorschau wird abgewiesen.
- Fehlgeschlagene Sicherheitssicherung verhindert Rollback.
- Fehlgeschlagene Historienoperation hinterlässt keine teilweise ausgeführte Rollback-Änderung.
- Berechnete Felder werden nicht ungeprüft direkt geändert.
- Geschützte Nummernkreise und Delegationen bleiben unverändert.

## 25.6 Regressionstests

Unverändert funktionsfähig:

- Projekt anlegen.
- Objekt anlegen.
- Feldwert ändern.
- Prozessstatus ändern.
- Regeln bearbeiten.
- Excel importieren.
- Master-Excel exportieren.
- Master-Merge.
- Delegationen.
- Archivierung.
- Projektlöschung.
- Projektwiederherstellung.
- Bestehende Sicherungsordner.
- OneDrive-Spiegelung.
- Integrierte Hilfe.

## 25.7 Fehlerszenarien

Teste mindestens:

- Datenträger voll.
- Fehlende Schreibrechte.
- Sicherungsordner nicht erreichbar.
- Beschädigte Sicherung.
- Falsche Prüfsumme.
- Abbruch während Veröffentlichung.
- Abbruch während Rotation.
- Fehler beim Wiederherstellen.
- Gleichzeitig eingehende Backup-Anforderungen.

---

# 26. Performance- und Speichermessung

Für diesen Quick Win sind keine vollständigen Time-Machine-Stresstests mit zehn Millionen Änderungen erforderlich.

Führe jedoch nachvollziehbare Benchmarks durch.

## Szenarien

| Szenario | Objekte | Felder | Historieneinträge |
|---|---:|---:|---:|
| Klein | 100 | 30 | 2000 |
| Mittel | 1000 | 50 | 5000 |
| Groß | 10000 | 50 | 10000 |
| Historien-Stresstest | 10000 | 50 | 20000 |

Zusätzlich mindestens ein Szenario mit langen Freitextwerten.

## Messwerte

- Datenbankgröße.
- Größe der Historiennutzdaten.
- Dauer einer normalen Eingabe.
- Dauer einer Eingabe mit maximaler Historie.
- Dauer einer Projektsicherung.
- Dauer einer Vollsicherung.
- Dauer der Historienanzeige.
- Eingabelatenz während einer Sicherung.
- Speicherverbrauch.
- Falls umgesetzt: Komprimierungsrate.

## Bewertung

Vergleiche den bestehenden Stand mit der neuen Implementierung.

Besonders kritisch ist das vorhandene JSON-Historienmodell, da größere Historien bei jeder Änderung zusätzlichen Verarbeitungsaufwand erzeugen können.

Falls 10000 oder 20000 Einträge zu nicht vertretbaren Verzögerungen führen:

- Ursache dokumentieren.
- Standardlimit anpassen.
- Geeignete obere Grenze begründen.
- Normalisierte Versionshistorie als spätere Architekturmaßnahme festhalten.

Keine erfundenen Messwerte.

Nicht ausgeführte Benchmarks ausdrücklich kennzeichnen.

---

# 27. Dokumentation und integrierte Hilfe

Aktualisiere:

- ADR-Übersicht.
- Bestehende Backup-Dokumentation.
- Anwenderhandbuch.
- Integrierte Hilfe.
- FAQ.
- Changelog.
- Gegebenenfalls Architekturübersicht.

Dokumentiere die neue Standardkonfiguration.

Erkläre dem Anwender insbesondere:

- Wo die Sicherungseinstellungen liegen.
- Wann automatisch gesichert wird.
- Was bei einem Sicherungsfehler passiert.
- Wie man eine manuelle Sicherung erstellt.
- Wie man wichtige Sicherungen schützt.
- Wie die Aufbewahrungsregeln funktionieren.
- Wie die Änderungshistorie angezeigt wird.
- Wie ein geeigneter Feldwert zurückgesetzt wird.
- Warum ältere Historieneinträge möglicherweise nicht rollbackfähig sind.
- Wie eine Sicherung auf einem anderen Computer wiederhergestellt wird.
- Welche Daten innerhalb der Sicherung enthalten sind.

Unterscheide klar:

**Autosave:** Aktuelle Eingaben werden gespeichert.

**Historie:** Aufbewahrte Änderungen werden dokumentiert.

**Backup:** Konsistente Kopie eines Datenstandes.

**Feld-Rollback:** Wiederherstellung eines geeigneten einzelnen historischen Wertes als neue Änderung.

**Time Machine:** Vollständige Rekonstruktion beliebiger historischer Projektzustände; noch nicht Bestandteil dieser Ausbaustufe.

Erkläre den angestrebten maximalen Datenverlust von etwa 60 Minuten bei vollständigem Verlust der lokalen Datenbank und erfolgreichen regelmäßigen Sicherungen.

Bei fehlgeschlagenen oder verspäteten Sicherungen kann dieser Zeitraum größer sein.

---

# 28. Verbindliche Abnahmekriterien

## P0 – Sicherheit und Grundfunktion

- [ ] QW-01: Automatische Hintergrundsicherung beim Start.
- [ ] QW-02: Standardintervall 60 Minuten.
- [ ] QW-02: Intervall konfigurierbar.
- [ ] QW-03: Periodisch nur bei Änderungen.
- [ ] QW-03: Änderungen während laufender Sicherungen korrekt behandelt.
- [ ] QW-04: Konfigurierbare Sicherungsrotation.
- [ ] QW-04: Letzte gültige Sicherung bleibt immer erhalten.
- [ ] QW-05: Manuelle Sicherungen sind geschützt.
- [ ] QW-05: Schutz einzelner Sicherungen konfigurierbar.
- [ ] QW-06: Vollsicherung enthält vollständige vorhandene Historie.
- [ ] QW-06: Projektsicherung enthält vollständige zugehörige Historie.
- [ ] QW-06: Historie wird bei Wiederherstellung übernommen.
- [ ] QW-07: Keine zusätzliche Kürzung neuer historischer Werte auf 500 Zeichen.
- [ ] Sicherheitssicherungen vor kritischen Operationen funktionieren.
- [ ] Keine konkurrierenden automatischen Sicherungsaufträge.
- [ ] Keine unbemerkte Löschung bestehender Sicherungen.
- [ ] Master-Excel-Aktualisierung bleibt unabhängig funktionsfähig.
- [ ] Bestehende Sicherungen bleiben lesbar.
- [ ] QW-14: ADR erstellt.
- [ ] QW-14: Dokumentation aktualisiert.
- [ ] QW-14: Relevante Regressionstests bestanden.

## P1 – Funktionale Erweiterungen

- [ ] QW-08: Konfigurierbare Historiengröße.
- [ ] QW-09: Paginierte Historienansicht.
- [ ] QW-09: Filter und vollständige Wertanzeige.
- [ ] QW-10: Sicherer Feld-Rollback für geeignete Einträge.
- [ ] QW-10: Rollback erzeugt eine neue Änderung.
- [ ] QW-10: Unsichere Legacy-Einträge werden nicht automatisch zurückgesetzt.
- [ ] QW-11: Erweiterte Sicherungsvorschau.
- [ ] QW-11: Historie einer Sicherung direkt einsehbar.
- [ ] QW-13: Sicherungsstatus sichtbar.
- [ ] QW-13: Speicherübersicht vorhanden.
- [ ] QW-13: Speicherwarnung konfigurierbar.

## P2 – Optionale Optimierung

- [ ] QW-12: Komprimierte Sicherungen, sofern vollständig implementiert und getestet.

Eine nicht vollständig implementierte P2-Funktion darf nicht als verfügbar angezeigt werden.

Falls einzelne P1-Funktionen mit der bestehenden Architektur nicht sicher realisierbar sind, müssen sie ausdrücklich als offen dokumentiert werden. Keine unsicheren Ersatzimplementierungen.

---

# 29. Implementierungsreihenfolge

## Arbeitspaket 1 – Grundlagen

- Ausgangsstand dokumentieren.
- Backup- und Restore-Pfade prüfen.
- Bestehende Tests ausführen.
- ADR erstellen.
- Konfigurationsmodell ergänzen.

## Arbeitspaket 2 – Sicherungssteuerung

- Startbackup.
- Sicherungsintervall.
- Dirty-Erkennung.
- Timer konsolidieren.
- Programmende.
- Projektwechsel.
- Statusanzeige.

## Arbeitspaket 3 – Sicherungsintegrität

- Historie in Projektsicherungen prüfen und ergänzen.
- Wiederherstellung prüfen.
- Manifeste erweitern.
- Geschützte Sicherungen.
- Aufbewahrungsstrategie.
- Fehlerszenarien testen.

## Arbeitspaket 4 – Historie

- Neue historische Werte vollständig speichern.
- Stabile Referenzen für neue Einträge ergänzen.
- Historienlimit konfigurieren.
- Paginierte Anzeige.
- Sicherungshistorie anzeigen.

## Arbeitspaket 5 – Feld-Rollback

- Eignungsprüfung.
- Vorschau.
- Validierung.
- Konfliktprüfung.
- Sicherheitssicherung.
- Transaktionssichere Ausführung.

## Arbeitspaket 6 – Abschluss

- Speicherübersicht.
- Optionale Komprimierung.
- Regressionstests.
- Performance-Messung.
- Anwenderdokumentation.
- Abschlussbericht.
- Draft Pull Request.

Die P0-Arbeitspakete haben Vorrang.

Erweitere den Quick Win nicht eigenständig zu einer vollständigen Time Machine.

---

# 30. Abschluss- und Abnahmebericht

Erstelle einen nachvollziehbaren Bericht mit:

1. Ausgangscommit.
2. Zielcommit.
3. Feature-Branch.
4. GitHub-Issue beziehungsweise Epic.
5. Pull Request.
6. ADR-Nummer.
7. Geänderte Dateien.
8. Neu erstellte Dateien.
9. Ersetzte Timer und Funktionen.
10. Neue Standardkonfiguration.
11. Beschreibung der Sicherungsstrategie.
12. Beschreibung der Historienerweiterung.
13. Beschreibung des Feld-Rollbacks.
14. Grenzen der Rollback-Funktion.
15. Tatsächlich ausgeführte Tests.
16. Tatsächliche Testresultate.
17. Tatsächliche Performance-Messungen.
18. Screenshots der Einstellungen.
19. Screenshots der Sicherungsansicht.
20. Screenshots der Rollback-Vorschau.
21. Bekannte Einschränkungen.
22. Verbleibende Risiken.
23. Gegebenenfalls notwendige Datenbankmigration.
24. Rückfallstrategie.
25. Empfehlungen für die spätere vollständige Time Machine.

Erstelle zusätzlich eine Traceability-Matrix für QW-01 bis QW-14.

Pro Anforderung dokumentieren:

- Status.
- Betroffene Dateien.
- Implementierte Funktion.
- Testnachweis.
- Offene Einschränkungen.

Keine Anforderungen allein deshalb als abgeschlossen markieren, weil die Benutzeroberfläche vorhanden ist.

Die fachliche Funktion muss nachweislich implementiert und getestet sein.

---

# 31. Übergeordnete Entwicklungsregel

Bestehende funktionierende Komponenten gezielt erweitern.

Keine unnötige Neuentwicklung.

Keine unkontrollierte Datenbankmigration.

Keine stille Kürzung vorhandener Historieninformationen.

Keine unsichere Wiederherstellung historischer Werte.

Keine Löschung der letzten gültigen Sicherung.

Keine Beeinträchtigung der zentralen Dateninterpretation.

Keine unbeabsichtigte Änderung des Master-Excel-Verhaltens.

Datensicherheit, Datenintegrität, Wiederherstellbarkeit und Abwärtskompatibilität haben Vorrang vor kosmetischen Verbesserungen.

Der Quick Win soll kurzfristig einen messbaren Sicherheitsgewinn liefern und zugleich eine stabile Grundlage für die spätere vollständige Time Machine schaffen.