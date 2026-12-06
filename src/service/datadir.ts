import { cpSync, existsSync, mkdirSync, renameSync, rmSync } from 'node:fs';
import { join, resolve, sep } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

const DB = 'prozesstracking.db';

/**
 * Copies database and default backups from the former data directory. The source stays untouched.
 * The database appears under its final name last, so an interrupted run is simply repeated.
 */
export function migrateDataDir(target: string, source: string): boolean {
  const db = join(target, DB), old = join(source, DB);
  if (existsSync(db) || !existsSync(old)) return false;
  mkdirSync(target, { recursive: true });
  const backups = join(source, 'Backups');
  if (existsSync(backups)) cpSync(backups, join(target, 'Backups'), { recursive: true });
  const tmp = db + '.migration';
  rmSync(tmp, { force: true });
  const from = new DatabaseSync(old);
  try {
    from.prepare('VACUUM INTO ?').run(tmp); // consistent, including data still in the WAL file
  } finally {
    from.close();
  }
  const copy = new DatabaseSync(tmp);
  try {
    if (copy.prepare('PRAGMA quick_check').get()!['quick_check'] !== 'ok') throw Error('Die bisherige Datenbank ist beschädigt.');
    // A backup folder chosen inside the old data directory moves with it.
    const root = copy.prepare("SELECT value FROM meta WHERE key = 'backup_root'").get()?.['value'] as string | undefined;
    if (root && (resolve(root) + sep).startsWith(resolve(backups) + sep)) {
      copy.prepare("UPDATE meta SET value = ? WHERE key = 'backup_root'").run(join(target, 'Backups') + resolve(root).slice(resolve(backups).length));
    }
  } finally {
    copy.close();
  }
  renameSync(tmp, db);
  return true;
}
