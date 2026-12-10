import { copyFileSync, mkdtempSync, readFileSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { constants, DatabaseSync } from 'node:sqlite';
import type { ProjectData } from '../domain/model.js';
import { parseHistory, type HistoryEntry } from '../domain/v2/history.js';
import { checkDatabase, createSchema, SCHEMA_VERSION, TABLES, transaction } from './schema.js';
import { insertProject, readData, readInfo, type ProjectInfo } from './repository.js';

const MAX_BYTES = 200_000_000;
const APP_VERSION = String(JSON.parse(readFileSync(new URL('../../package.json', import.meta.url), 'utf8')).version);

/** Builds a new single-project database; never copies the live file. */
export function writePtdb(path: string, info: ProjectInfo, data: ProjectData, requirements?: string, history?: string): void {
  const db = new DatabaseSync(path);
  try {
    db.exec('PRAGMA foreign_keys = ON');
    createSchema(db);
    transaction(db, () => {
      insertProject(db, { ...info, lastBackupAt: null, backupRevision: null }, data);
      const meta = db.prepare('INSERT INTO meta VALUES (?,?)');
      for (const [k, v] of Object.entries({ project_uuid: info.uuid, revision: String(info.revision), origin_uuid: info.originUuid ?? '', schema_version: String(SCHEMA_VERSION), app_version: APP_VERSION, exported_at: new Date().toISOString(), ...(requirements ? { requirements } : {}), ...(history ? { ['hist:' + info.uuid]: history } : {}) })) meta.run(k, v);
    });
  } finally {
    db.close();
  }
}

export interface ImportedProject { info: ProjectInfo; data: ProjectData }

/** Reads an untrusted database: private copy, read-only, defensive, read access to known tables only. */
export function readUntrusted(path: string): ImportedProject[] {
  return inspect(path, (db) => db.prepare('SELECT uuid FROM project').all().map((row) => {
    const uuid = String(row['uuid']);
    if (!/^[0-9a-f-]{36}$/.test(uuid)) throw Error('Ungültige Projekt-ID.');
    return { info: readInfo(db, uuid), data: readData(db, uuid) };
  }));
}

/** The change history a stored file holds for one project; empty for files of earlier versions. */
export function storedHistory(meta: Map<string, string>, uuid: string): HistoryEntry[] {
  try { return parseHistory(JSON.parse(meta.get('hist:' + uuid) || '[]')); } catch { return []; }
}

export function readMeta(path: string): Map<string, string> {
  return inspect(path, (db) => new Map(db.prepare('SELECT key, value FROM meta').all().map((r) => [String(r['key']), String(r['value'])])));
}

function inspect<T>(path: string, read: (db: DatabaseSync) => T): T {
  const stat = statSync(path);
  if (!stat.isFile() || stat.size > MAX_BYTES) throw Error('Datei ist keine Datei oder zu groß.');
  const dir = mkdtempSync(join(tmpdir(), 'ptdb-'));
  try {
    const copy = join(dir, 'import.ptdb');
    copyFileSync(path, copy);
    // Writable only so that a WAL-mode file (full backup) can be opened; the authorizer forbids all writes.
    const db = new DatabaseSync(copy, { allowExtension: false });
    try {
      db.enableDefensive(true);
      db.exec('PRAGMA trusted_schema = OFF');
      const known = new Set(['sqlite_schema', 'sqlite_master', ...TABLES.map((sql) => sql.split(' ')[2]!)]);
      db.setAuthorizer((action, a) => {
        if (action === constants.SQLITE_SELECT || action === constants.SQLITE_FUNCTION) return constants.SQLITE_OK;
        if (action === constants.SQLITE_READ) return known.has(a!) || a!.startsWith('pragma_') ? constants.SQLITE_OK : constants.SQLITE_DENY;
        if (action === constants.SQLITE_PRAGMA) return ['application_id', 'user_version', 'quick_check', 'foreign_key_check'].includes(a!) ? constants.SQLITE_OK : constants.SQLITE_DENY;
        return constants.SQLITE_DENY;
      });
      checkDatabase(db);
      return read(db);
    } finally {
      db.close();
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

export function readPtdb(path: string): ImportedProject {
  const projects = readUntrusted(path);
  if (projects.length !== 1) throw Error('Datei muss genau ein Projekt enthalten.');
  return projects[0]!;
}
