# ADR 0029 – Backup & Recovery Plus: einstellbare Sicherungsstrategie und vollständige Historie

Status: vorgeschlagen · 10.12.2026 · Titel laut Auftrag: *Backup & Recovery Plus – Configurable Backup Policy and Safe History Recovery* (Epic #39, `docs/v3/backup.md`)

## Ausgangslage
ADR 0013: Sicherung 60 s nach Änderungen, bei Projektwechsel, Beenden und als Tagesstand; behalten werden fünf Tage.
Zwei Zeitgeber im Hauptprozess (5 s, 10 Minuten) mit verschluckten Fehlern. Die Änderungshistorie (`hist:<uuid>`) stand
nur in der Vollsicherung; `.ptdb` und beide Wiederherstellungswege ließen sie weg. Werte wurden bei 500 Zeichen gekürzt.

## Entscheidung
**Begriffe.** Autosave: jede bestätigte Eingabe steht sofort in SQLite. Historie: Protokoll der Änderungen. Backup:
geprüfte Kopie eines Standes. Master-Excel bleibt davon unabhängig.

**Zeitpunkte.** Eine Uhr: der Hauptprozess ruft einmal je Minute `tick()`, die Regeln liegen im Dienst.
- Geänderte Projekte weiterhin nach spätestens 60 s (Entscheidung des Eigentümers: nicht abschwächen).
- Vollbackup nicht mehr 60 s nach jeder Änderung, sondern im Intervall (Standard 60 Minuten), beim Start, beim Beenden
  und als Tagesstand. Änderungen werden an einem Fingerabdruck über Projekte und Metadaten erkannt; Buchführung über
  Sicherungen und Exporte zählt nicht, der Fingerabdruck wird vor dem Kopieren genommen.
- Nach Standby wird höchstens einmal nachgeholt. Vor Löschen, Ersetzen und Übernehmen wird immer gesichert.

**Einstellungen** (`meta.backup_policy`, Regeln in `src/domain/backup-policy.ts`): Start, Intervall, nur bei Änderungen,
Ende, Projektwechsel (Standard aus), Aufbewahrung 24 h / 7 Tage / 4 Wochen / 12 Monate, Schutz manueller Stände.
Mindestens fünf Tagesstände, damit nie weniger bleibt als bisher.

**Aufbewahrung.** Aktive Projekte und Vollbackups: je Stunde, Tag, Woche, Monat der neueste Stand. Immer erhalten: der
neueste gültige, geschützte, und Stände ohne gespeicherten Anlass (ältere Version). Archivierte und gelöschte Projekte:
unverändert nach ADR 0013, zusätzlich bleiben geschützte Stände. Das Manifest erhält optional `backupId`, `reason`,
`protected`, `protectedAt`, `description`; `format` bleibt 1.

**Historie.** `.ptdb` enthält `meta['hist:<uuid>']` des eigenen Projekts. Kopie und Wiederherstellung übernehmen sie;
beim Ersetzen werden beide Historien vereinigt. Neue Einträge sind ungekürzt und mit `full` markiert. Lesen kürzt nie;
die Grenze von 2000 Einträgen gilt nur beim Schreiben. Keine Schema-Migration.

## Ersetzt aus ADR 0013
„Zeitpunkte und Aufbewahrung“ und die Zeile „aktiv“ der Tabelle „Aufbewahrung“. Dateiformat, Veröffentlichung,
OneDrive, endgültiges Löschen und Import gelten weiter.

## Folgen und Grenzen
- Mehr Speicherbedarf: bis zu rund 47 Generationen je Ordner plus geschützte, die nie von selbst verschwinden.
- Daten gelöschter Projekte bleiben in **Vollbackups** bis zu 12 Monate (bisher fünf Tage).
- Eine weitergegebene `.ptdb` enthält jetzt frühere Werte.
- Einstellungen, Gespräche und Dialoge können im Vollbackup bis zu einem Intervall zurückliegen.
- Gekürzte Alteinträge lassen sich nicht rekonstruieren. Einträge ohne `full` und ohne stabile IDs taugen nicht für
  einen Rückgängig-Schritt.

## Später
Feld-Rollback (QW-10) braucht Objekt- und Feld-UUIDs je Eintrag. Für eine Time Machine gehört die Historie in eine
eigene Tabelle statt in ein JSON-Feld.
