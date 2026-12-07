# ADR 0020: V2, Migration und Kompatibilität

Status: Entwurf (Phase A, 06.12.2026), zur Abnahme. Epic #5. Details: `docs/v2/01-datenmodell-und-migration.md`.

## Entscheidung
- `SCHEMA_VERSION` steigt auf 2 erst mit der ersten Umsetzung (Phase B), nicht in Phase A. Die App-Version ändert sich durch Phase A nicht; Versionen legen wir nach der Basisabnahme fest.
- Migration über das vorhandene Gerüst: Sicherungskopie, ein Schritt je Version in einer Transaktion, danach exakte Schemaprüfung. Keine Werte werden verändert oder gelöscht. Rückweg nur über die Sicherungskopie.
- v1 bleibt voll lesbar (Datenbank, `.ptdb`, JSON-Backup). Der Browser-PoC bleibt unverändert; NE4 und die Spaltenzuordnung bleiben Regressionsreferenz.
- V2-Funktionen sind Zusätze, die ein Projekt ausdrücklich einschaltet.
- Die Sicherung wird nicht geschwächt: `recovery.test.mjs` und `retention.test.mjs` bleiben grün.

## Verworfen
- Neue Datenbank neben der alten: verdoppelt Sicherung und Wiederherstellung.
- Wertumwandlung beim Migrieren: Datenverlustrisiko ohne Nutzen, da Zellwerte Text bleiben.

## Folgen
Jede Umsetzungsphase braucht Migrationstests mit allen v1-Demos und den Fixtures.
