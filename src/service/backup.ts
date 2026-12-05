import { createHash, randomUUID } from 'node:crypto';
import { closeSync, copyFileSync, existsSync, fsyncSync, mkdirSync, openSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { backup, DatabaseSync } from 'node:sqlite';
import { todayKey } from '../domain/values.js';
import { readPtdb, writePtdb } from './ptdb.js';
import type { Repository } from './repository.js';
import { checkDatabase } from './schema.js';
import { excelRows, verifyXlsx, xlsx } from './xlsx.js';

export interface Manifest {
  format: 1; kind: 'project' | 'full'; projectUuid: string | null; projectName: string | null; revision: number | null;
  createdAt: string; day: string; files: { name: string; sha256: string }[];
}
export interface BackupSet { path: string; manifest: Manifest; valid: boolean }

const KEEP_DAYS = 5;
const sha256 = (path: string) => createHash('sha256').update(readFileSync(path)).digest('hex');

function flush(path: string) {
  const fd = openSync(path, 'r+');
  try { fsyncSync(fd); } finally { closeSync(fd); }
}

/** Oldest day that is still kept: today and the four calendar days before it, local time. */
export function cutoffDay(now: Date): string {
  return todayKey(new Date(now.getFullYear(), now.getMonth(), now.getDate() - (KEEP_DAYS - 1), 12));
}

function isManifest(m: any): m is Manifest {
  return m?.format === 1 && ['project', 'full'].includes(m.kind) && typeof m.createdAt === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(m.day)
    && Array.isArray(m.files) && m.files.length > 0
    // Plain file names only: a manipulated manifest must not reach outside its folder.
    && m.files.every((f: any) => typeof f?.name === 'string' && /^[\w.-]+\.(ptdb|xlsx|db)$/.test(f.name) && typeof f.sha256 === 'string');
}

export function listSets(dir: string): BackupSet[] {
  if (!existsSync(dir)) return [];
  const sets: BackupSet[] = [];
  for (const name of readdirSync(dir).filter((n) => n.endsWith('.manifest.json'))) {
    try {
      const manifest = JSON.parse(readFileSync(join(dir, name), 'utf8'));
      if (!isManifest(manifest)) continue;
      const valid = manifest.files.every((f) => existsSync(join(dir, f.name)) && sha256(join(dir, f.name)) === f.sha256);
      sets.push({ path: join(dir, name), manifest, valid });
    } catch { /* unreadable manifests are left untouched */ }
  }
  return sets.sort((a, b) => b.manifest.createdAt.localeCompare(a.manifest.createdAt));
}

/** Cleanup must never turn a successful backup into a failed one. */
function tryCleanup(work: () => void): void {
  try { work(); } catch { /* e.g. open in Excel on Windows; retried or harmless */ }
}

/** Deletes the files of sets already marked as expired; the marker stays until all of them are gone. */
function removeExpired(dir: string): void {
  for (const name of readdirSync(dir).filter((n) => n.endsWith('.expired.json'))) {
    tryCleanup(() => {
      const manifest = JSON.parse(readFileSync(join(dir, name), 'utf8'));
      if (!isManifest(manifest)) return;
      for (const f of manifest.files) rmSync(join(dir, f.name), { force: true });
      rmSync(join(dir, name));
    });
  }
}

/** Keeps the newest valid set per day within the window. Touches only files named by its own intact manifests. */
export function rotate(dir: string, now = new Date()): void {
  const valid = listSets(dir).filter((s) => s.valid);
  const days = new Set<string>();
  valid.forEach((set, i) => {
    const day = set.manifest.day;
    const keep = i === 0 || (day >= cutoffDay(now) && !days.has(day));
    days.add(day);
    if (keep) return;
    // Marked first: a partly removed set is never listed, and a locked file is removed by a later run.
    tryCleanup(() => renameSync(set.path, set.path.replace(/\.manifest\.json$/, '.expired.json')));
  });
  tryCleanup(() => removeExpired(dir));
}

function stamp(now: Date) {
  return todayKey(now) + '_' + now.toTimeString().slice(0, 8).replaceAll(':', '') + '_' + randomUUID().slice(0, 8);
}

/** Writes temporaries, verifies, renames each file atomically and publishes the manifest last. */
async function publish(dir: string, base: string, manifest: Omit<Manifest, 'files'>, parts: { ext: string; write: (tmp: string) => void | Promise<unknown>; verify: (tmp: string) => void }[]) {
  mkdirSync(dir, { recursive: true });
  const created: string[] = [];
  try {
    const files: Manifest['files'] = [];
    for (const part of parts) {
      const tmp = join(dir, `${base}.tmp.${part.ext}`);
      created.push(tmp);
      await part.write(tmp);
      flush(tmp);
      part.verify(tmp);
      files.push({ name: `${base}.${part.ext}`, sha256: sha256(tmp) });
    }
    parts.forEach((part, i) => {
      const final = join(dir, files[i]!.name);
      renameSync(join(dir, `${base}.tmp.${part.ext}`), final);
      created.push(final);
    });
    const tmp = join(dir, `${base}.tmp.json`);
    created.push(tmp);
    writeFileSync(tmp, JSON.stringify({ ...manifest, files }, null, 2));
    flush(tmp);
    renameSync(tmp, join(dir, `${base}.manifest.json`));
  } catch (e) {
    for (const path of created) rmSync(path, { force: true });
    throw e;
  }
}

export const projectDir = (root: string, uuid: string) => join(root, 'projects', uuid);

export async function backupProject(repo: Repository, root: string, uuid: string, now = new Date()): Promise<void> {
  // Both reads happen synchronously, so .ptdb and .xlsx come from the same revision.
  const info = repo.info(uuid), data = repo.data(uuid);
  const rows = excelRows(data), sheet = xlsx(rows);
  const dir = projectDir(root, uuid);
  await publish(dir, stamp(now), { format: 1, kind: 'project', projectUuid: uuid, projectName: info.name, revision: info.revision, createdAt: now.toISOString(), day: todayKey(now) }, [
    { ext: 'ptdb', write: (tmp) => writePtdb(tmp, info, data), verify: (tmp) => void readPtdb(tmp) },
    { ext: 'xlsx', write: (tmp) => writeFileSync(tmp, sheet), verify: (tmp) => verifyXlsx(readFileSync(tmp), rows) },
  ]);
  repo.markBackup(uuid, info.revision, now.toISOString());
  rotate(dir, now);
}

/** All projects and settings via the SQLite online backup API. */
export async function backupAll(repo: Repository, root: string, now = new Date()): Promise<void> {
  const dir = join(root, 'full');
  await publish(dir, stamp(now), { format: 1, kind: 'full', projectUuid: null, projectName: null, revision: null, createdAt: now.toISOString(), day: todayKey(now) }, [
    { ext: 'db', write: (tmp) => backup(repo.db, tmp), verify: (tmp) => {
      const db = new DatabaseSync(tmp, { readOnly: true });
      try { checkDatabase(db); } finally { db.close(); }
    } },
  ]);
  rotate(dir, now);
}

/** File name stem that stays stable per project, so OneDrive keeps a version history. */
export function mirrorName(name: string, uuid: string): string {
  const safe = name.normalize('NFC').replace(/[^\p{L}\p{N} _-]/gu, '_').trim().slice(0, 60) || 'Projekt';
  return `${safe}_${uuid.slice(0, 8)}`;
}

const isIntact = (dir: string, manifest: string) => listSets(dir).some((s) => s.valid && s.path === join(dir, manifest));

/** Puts the safety copies back. Unchanged (possibly locked) files are not touched. */
function restorePrevious(paths: string[]): void {
  for (const path of paths) {
    const bak = path + '.bak';
    if (!existsSync(bak)) continue;
    if (existsSync(path) && sha256(path) === sha256(bak)) tryCleanup(() => rmSync(bak));
    else renameSync(bak, path);
  }
}

/**
 * Copies the newest valid local set (the staging copy) into a folder chosen by the user, e.g. a synced OneDrive folder.
 * The names are stable, so the set cannot be swapped atomically: the previous one is copied aside and restored if
 * any replacement fails, also on the next run after a crash.
 * Success means "written to the folder", never "synchronised".
 */
export function mirrorSet(localDir: string, target: string, projectName: string, uuid: string): void {
  const set = listSets(localDir).find((s) => s.valid);
  if (!set) throw Error('Keine gültige lokale Sicherung vorhanden.');
  if (!existsSync(target)) throw Error('Zielordner ist nicht erreichbar.');
  const stem = mirrorName(projectName, uuid);
  const manifestName = stem + '.manifest.json';
  const manifest = join(target, manifestName);
  const paths = [...set.manifest.files.map((f) => join(target, stem + f.name.slice(f.name.lastIndexOf('.')))), manifest];
  // Leftovers of an interrupted run: either the new set is complete, or the previous one comes back.
  if (isIntact(target, manifestName)) for (const path of paths) tryCleanup(() => rmSync(path + '.bak', { force: true }));
  else restorePrevious(paths);
  const temporaries: string[] = [];
  try {
    const files = set.manifest.files.map((f) => {
      const name = stem + f.name.slice(f.name.lastIndexOf('.'));
      const tmp = join(target, name + '.tmp');
      temporaries.push(tmp);
      copyFileSync(join(localDir, f.name), tmp);
      flush(tmp);
      if (sha256(tmp) !== f.sha256) throw Error('Kopie ist unvollständig.');
      return { name, sha256: f.sha256, tmp };
    });
    temporaries.push(manifest + '.tmp');
    writeFileSync(manifest + '.tmp', JSON.stringify({ ...set.manifest, files: files.map(({ name, sha256 }) => ({ name, sha256 })) }, null, 2));
    flush(manifest + '.tmp');
    // Copies, not renames: replacing the file under its own name keeps the OneDrive version history.
    if (isIntact(target, manifestName)) {
      for (const path of paths) {
        copyFileSync(path, path + '.bak');
        flush(path + '.bak');
      }
    }
    try {
      for (const f of files) renameSync(f.tmp, join(target, f.name));
      renameSync(manifest + '.tmp', manifest);
    } catch (e) {
      tryCleanup(() => restorePrevious(paths)); // if this fails too, the copies stay for the next run
      throw e;
    }
    for (const path of paths) tryCleanup(() => rmSync(path + '.bak', { force: true }));
  } finally {
    for (const tmp of temporaries) tryCleanup(() => rmSync(tmp, { force: true }));
  }
}
