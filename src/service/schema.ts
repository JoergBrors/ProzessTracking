import { randomUUID } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';

export const APPLICATION_ID = 0x50544442; // "PTDB"
export const SCHEMA_VERSION = 2;

// Composite foreign keys carry project_uuid so that no reference can cross projects.
export const TABLES = [
  `CREATE TABLE project (uuid TEXT PRIMARY KEY, name TEXT NOT NULL, archived_at TEXT, revision INTEGER NOT NULL, created_at TEXT NOT NULL, updated_at TEXT NOT NULL, origin_uuid TEXT, id_position INTEGER NOT NULL, label_position INTEGER NOT NULL, last_backup_at TEXT, backup_revision INTEGER) STRICT`,
  `CREATE TABLE field (uuid TEXT PRIMARY KEY, project_uuid TEXT NOT NULL REFERENCES project(uuid) ON DELETE CASCADE, position INTEGER NOT NULL, name TEXT NOT NULL, excel_index INTEGER, excel_header TEXT, layout_position INTEGER, layout_group TEXT, layout_width TEXT, UNIQUE (project_uuid, position), UNIQUE (project_uuid, uuid)) STRICT`,
  `CREATE TABLE step (project_uuid TEXT NOT NULL, field_uuid TEXT NOT NULL, position INTEGER NOT NULL, required INTEGER NOT NULL, kind TEXT, has_gates INTEGER NOT NULL, PRIMARY KEY (project_uuid, field_uuid), FOREIGN KEY (project_uuid, field_uuid) REFERENCES field(project_uuid, uuid) ON DELETE CASCADE) STRICT`,
  `CREATE TABLE dependency (project_uuid TEXT NOT NULL, field_uuid TEXT NOT NULL, position INTEGER NOT NULL, depends_on TEXT NOT NULL, PRIMARY KEY (project_uuid, field_uuid, position), FOREIGN KEY (project_uuid, field_uuid) REFERENCES step(project_uuid, field_uuid) ON DELETE CASCADE, FOREIGN KEY (project_uuid, depends_on) REFERENCES step(project_uuid, field_uuid) ON DELETE CASCADE) STRICT`,
  `CREATE TABLE gate (project_uuid TEXT NOT NULL, field_uuid TEXT NOT NULL, position INTEGER NOT NULL, source_uuid TEXT NOT NULL, op TEXT NOT NULL, expected TEXT, compare_uuid TEXT, when_uuid TEXT, days INTEGER, PRIMARY KEY (project_uuid, field_uuid, position), FOREIGN KEY (project_uuid, field_uuid) REFERENCES step(project_uuid, field_uuid) ON DELETE CASCADE, FOREIGN KEY (project_uuid, source_uuid) REFERENCES field(project_uuid, uuid) ON DELETE CASCADE, FOREIGN KEY (project_uuid, compare_uuid) REFERENCES field(project_uuid, uuid), FOREIGN KEY (project_uuid, when_uuid) REFERENCES field(project_uuid, uuid)) STRICT`,
  `CREATE TABLE object (uuid TEXT PRIMARY KEY, project_uuid TEXT NOT NULL REFERENCES project(uuid) ON DELETE CASCADE, position INTEGER NOT NULL, external_id TEXT NOT NULL, UNIQUE (project_uuid, external_id), UNIQUE (project_uuid, position), UNIQUE (project_uuid, uuid)) STRICT`,
  `CREATE TABLE cell (project_uuid TEXT NOT NULL, object_uuid TEXT NOT NULL, field_uuid TEXT NOT NULL, value TEXT NOT NULL, PRIMARY KEY (object_uuid, field_uuid), FOREIGN KEY (project_uuid, object_uuid) REFERENCES object(project_uuid, uuid) ON DELETE CASCADE, FOREIGN KEY (project_uuid, field_uuid) REFERENCES field(project_uuid, uuid) ON DELETE CASCADE) STRICT`,
  `CREATE TABLE meta (key TEXT PRIMARY KEY, value TEXT NOT NULL) STRICT`,
  // since schema 2 (ADR 0022). No foreign key to project: a content replacement rewrites the project row and must not touch the events.
  `CREATE TABLE status_event (project_uuid TEXT NOT NULL, event_uuid TEXT NOT NULL, object_uuid TEXT, field_uuid TEXT, object TEXT NOT NULL, col INTEGER NOT NULL, before TEXT NOT NULL, after TEXT NOT NULL, at TEXT NOT NULL, revision INTEGER, source TEXT NOT NULL, PRIMARY KEY (project_uuid, event_uuid)) STRICT`,
];
/** Tables of each schema version; files of older versions stay readable. */
const tablesOf = (version: number) => (version === 1 ? TABLES.slice(0, -1) : TABLES);

export function transaction<T>(db: DatabaseSync, work: () => T): T {
  db.exec('BEGIN IMMEDIATE');
  try {
    const result = work();
    db.exec('COMMIT');
    return result;
  } catch (e) {
    if (db.isTransaction) db.exec('ROLLBACK'); // SQLite may already have rolled back (disk full)
    throw e;
  }
}

export interface Migration { to: number; up(db: DatabaseSync): void }
/** One entry per schema step. */
export const MIGRATIONS: Migration[] = [{
  to: 2,
  up(db) {
    db.exec(TABLES.at(-1)!);
    const put = db.prepare('INSERT INTO status_event VALUES (?,?,(SELECT uuid FROM object WHERE project_uuid = ? AND external_id = ?),(SELECT uuid FROM field WHERE project_uuid = ? AND position = ?),?,?,?,?,?,NULL,?)');
    for (const row of db.prepare("SELECT key, value FROM meta WHERE key LIKE 'rel:%'").all()) {
      const key = String(row['key']), p = key.slice(4), { statusLog, ...rel } = JSON.parse(String(row['value']));
      if (!statusLog) continue;
      for (const e of statusLog) put.run(p, randomUUID(), p, e.object, p, e.col, e.object, e.col, e.before, e.after, e.at, 'Bestand');
      db.prepare('UPDATE meta SET value = ? WHERE key = ?').run(JSON.stringify(rel), key);
    }
  },
}];

/** Runs pending steps in one transaction each, after the caller-supplied safety copy. */
export function migrate(db: DatabaseSync, beforeFirst: (from: number) => void, steps: Migration[] = MIGRATIONS, target = SCHEMA_VERSION): void {
  const version = () => Number(db.prepare('PRAGMA user_version').get()!['user_version']);
  const from = version();
  if (from < 1 || from >= target) return;
  beforeFirst(from);
  while (version() < target) {
    const next = version() + 1;
    const step = steps.find((m) => m.to === next);
    if (!step) throw Error('Migrationsschritt fehlt: ' + next);
    transaction(db, () => {
      step.up(db);
      db.exec('PRAGMA user_version = ' + next);
    });
  }
}

export function createSchema(db: DatabaseSync): void {
  transaction(db, () => {
    for (const sql of TABLES) db.exec(sql);
    db.exec(`PRAGMA application_id = ${APPLICATION_ID}; PRAGMA user_version = ${SCHEMA_VERSION}`);
  });
}

const pragma = (db: DatabaseSync, name: string) => Object.values(db.prepare('PRAGMA ' + name).get()!)[0];

/** Throws unless the database has exactly the expected tables and nothing else (no triggers, views or extra indexes). */
export function checkDatabase(db: DatabaseSync): void {
  if (pragma(db, 'application_id') !== APPLICATION_ID) throw Error('Keine ProzessTracking-Datenbank.');
  const version = pragma(db, 'user_version') as number;
  if (version > SCHEMA_VERSION) throw Error('Datenbank stammt aus einer neueren Programmversion.');
  if (version < 1) throw Error('Unbekannte Schemaversion.');
  const actual = db.prepare('SELECT sql FROM sqlite_schema WHERE sql IS NOT NULL').all().map((r) => String(r['sql']));
  if (JSON.stringify(actual.sort()) !== JSON.stringify([...tablesOf(version)].sort())) throw Error('Datenbankschema weicht ab.');
  if (pragma(db, 'quick_check') !== 'ok' || db.prepare('PRAGMA foreign_key_check').all().length) throw Error('Datenbank ist beschädigt.');
}
