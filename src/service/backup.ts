import { createHash, randomUUID } from 'node:crypto';
import { closeSync, copyFileSync, existsSync, fsyncSync, mkdirSync, openSync, readdirSync, readFileSync, renameSync, rmdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { backup, DatabaseSync } from 'node:sqlite';
import { DEFAULT_POLICY, keptSets, protectedByDefault, type BackupPolicy, type BackupReason, type Retention } from '../domain/backup-policy.js';
import { todayKey } from '../domain/values.js';
import { readPtdb, writePtdb } from './ptdb.js';
import type { Repository } from './repository.js';
import { checkDatabase } from './schema.js';
import { excelRows, verifyXlsx, xlsx } from './xlsx.js';

export interface Manifest {
  format: 1; kind: 'project' | 'full'; projectUuid: string | null; projectName: string | null; revision: number | null;
  createdAt: string; day: string; files: { name: string; sha256: string }[];
  /** Optional, absent in sets of earlier versions. */
  backupId?: string; reason?: BackupReason; protected?: boolean; protectedAt?: string; description?: string;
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
      // A file changed since the backup is no longer ours to delete.
      for (const f of manifest.files) if (hashOf(join(dir, f.name)) === f.sha256) rmSync(join(dir, f.name));
      rmSync(join(dir, name));
    });
  }
}

/** Sets that a rotation would remove. Without `retention` (archived and deleted projects) one set per day of the last five days stays. */
export function expiring(dir: string, now = new Date(), retention?: Retention): BackupSet[] {
  const valid = listSets(dir).filter((s) => s.valid);
  if (retention) {
    const kept = keptSets(valid.map((s) => s.manifest), retention, now);
    return valid.filter((_, i) => !kept[i]);
  }
  const days = new Set<string>();
  return valid.filter((set, i) => {
    const day = set.manifest.day;
    const keep = i === 0 || !!set.manifest.protected || (day >= cutoffDay(now) && !days.has(day));
    days.add(day);
    return !keep;
  });
}

/** Removes expired sets. Touches only files named by its own intact manifests. */
export function rotate(dir: string, now = new Date(), retention?: Retention): void {
  // Marked first: a partly removed set is never listed, and a locked file is removed by a later run.
  for (const set of expiring(dir, now, retention)) tryCleanup(() => renameSync(set.path, set.path.replace(/\.manifest\.json$/, '.expired.json')));
  tryCleanup(() => removeExpired(dir));
}

/** Sets or releases the protection and the note of one set. The backed up files and their checksums stay as they are. */
export function protectSet(dir: string, createdAt: string, on: boolean, description: string, now = new Date()): void {
  const set = listSets(dir).find((s) => s.manifest.createdAt === createdAt);
  if (!set?.valid) throw Error('Sicherung fehlt oder ist beschädigt.');
  const { protectedAt, description: _former, ...rest } = set.manifest;
  const tmp = set.path + '.tmp';
  writeFileSync(tmp, JSON.stringify({ ...rest, protected: on, ...(on ? { protectedAt: protectedAt ?? now.toISOString() } : {}), ...(description ? { description } : {}) }, null, 2));
  flush(tmp);
  renameSync(tmp, set.path);
}

const marks = (reason: BackupReason, policy: BackupPolicy, now: Date) => ({ backupId: randomUUID(), reason, ...(protectedByDefault(reason, policy) ? { protected: true, protectedAt: now.toISOString() } : {}) });

/**
 * Removes every set of one project folder, on explicit request only. Files that were changed since their backup and
 * files the app did not write stay; their number is returned.
 */
export function purgeSets(dir: string): number {
  if (!existsSync(dir)) return 0;
  for (const set of listSets(dir)) tryCleanup(() => renameSync(set.path, set.path.replace(/\.manifest\.json$/, '.expired.json')));
  tryCleanup(() => removeExpired(dir));
  const left = readdirSync(dir).length;
  if (!left) tryCleanup(() => rmdirSync(dir));
  return left;
}

/** Removes the files of one project from the target folder, on explicit request only. */
export function purgeMirror(target: string, uuid: string): number {
  const stem = existingStem(target, uuid);
  if (!stem) return 0;
  const manifest = join(target, stem + '.manifest.json');
  const own = readManifest(manifest);
  if (!own) return 0;
  let left = 0;
  for (const f of own.files) {
    const path = join(target, f.name);
    if (hashOf(path) === f.sha256) rmSync(path);
    else if (existsSync(path)) left++;
  }
  rmSync(manifest);
  return left;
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
    for (const path of created) tryCleanup(() => rmSync(path, { force: true }));
    throw e;
  }
}

export const projectDir = (root: string, uuid: string) => join(root, 'projects', uuid);

export async function backupProject(repo: Repository, root: string, uuid: string, now = new Date(), reason: BackupReason = 'change', policy: BackupPolicy = DEFAULT_POLICY): Promise<void> {
  // Both reads happen synchronously, so .ptdb and .xlsx come from the same revision.
  const info = repo.info(uuid), data = repo.data(uuid), history = repo.meta('hist:' + uuid) || undefined;
  const rows = excelRows(data), sheet = xlsx(rows);
  const dir = projectDir(root, uuid);
  await publish(dir, stamp(now), { format: 1, kind: 'project', projectUuid: uuid, projectName: info.name, revision: info.revision, createdAt: now.toISOString(), day: todayKey(now), ...marks(reason, policy, now) }, [
    { ext: 'ptdb', write: (tmp) => writePtdb(tmp, info, data, undefined, history), verify: (tmp) => void readPtdb(tmp) },
    { ext: 'xlsx', write: (tmp) => writeFileSync(tmp, sheet), verify: (tmp) => verifyXlsx(readFileSync(tmp), rows) },
  ]);
  repo.markBackup(uuid, info.revision, now.toISOString());
  rotate(dir, now, info.archivedAt ? undefined : policy.retention);
}

/** All projects and settings via the SQLite online backup API. */
export async function backupAll(repo: Repository, root: string, now = new Date(), reason: BackupReason = 'change', policy: BackupPolicy = DEFAULT_POLICY): Promise<void> {
  const dir = join(root, 'full');
  // Taken before the copy starts: whatever changes meanwhile counts as not backed up yet.
  const state = repo.fingerprint();
  await publish(dir, stamp(now), { format: 1, kind: 'full', projectUuid: null, projectName: null, revision: null, createdAt: now.toISOString(), day: todayKey(now), ...marks(reason, policy, now) }, [
    { ext: 'db', write: (tmp) => backup(repo.db, tmp), verify: (tmp) => {
      const db = new DatabaseSync(tmp, { readOnly: true });
      try { checkDatabase(db); } finally { db.close(); }
    } },
  ]);
  repo.setMeta('full_fingerprint', state);
  rotate(dir, now, policy.retention);
}

/** File name stem that stays stable per project, so OneDrive keeps a version history. */
export function mirrorName(name: string, uuid: string): string {
  const safe = name.normalize('NFC').replace(/[^\p{L}\p{N} _-]/gu, '_').trim().slice(0, 60) || 'Projekt';
  return `${safe}_${uuid.slice(0, 8)}`;
}

/** Manifest at this path, or null if absent or unparsable. Read errors propagate: "unreadable" is not "invalid". */
function readManifest(path: string): Manifest | null {
  if (!existsSync(path)) return null;
  const text = readFileSync(path, 'utf8');
  try {
    const manifest = JSON.parse(text);
    return isManifest(manifest) ? manifest : null;
  } catch {
    return null;
  }
}
const hashOf = (path: string) => (existsSync(path) ? sha256(path) : null);

/** Called before every step that changes the target folder; tests use it to interrupt there. */
export type Probe = (step: string) => void;

/**
 * Brings the mirrored set back to a complete state after a failed or interrupted replacement and returns its manifest.
 * Safety copies are removed only once a complete set is in place; if that cannot be reached they are all kept.
 * Safe to run repeatedly, also after being interrupted itself.
 */
export function recoverMirror(target: string, stem: string, probe: Probe = () => {}): Manifest | null {
  const manifest = join(target, stem + '.manifest.json');
  const current = readManifest(manifest);
  const copies = ['.ptdb', '.xlsx', '.manifest.json'].map((ext) => join(target, stem + ext + '.bak'));
  const discard = () => {
    for (const copy of copies) {
      probe('discard ' + copy.slice(target.length + 1));
      tryCleanup(() => rmSync(copy, { force: true }));
    }
  };
  if (current && current.files.every((f) => hashOf(join(target, f.name)) === f.sha256)) {
    discard();
    return current;
  }
  const previous = readManifest(manifest + '.bak') ?? current;
  if (!previous || !copies.some((copy) => existsSync(copy))) return null;
  // Every file of the previous set must be available, either as copy or still in place.
  const restore: string[] = [];
  for (const f of previous.files) {
    const path = join(target, f.name);
    if (hashOf(path) === f.sha256) continue;
    if (hashOf(path + '.bak') !== f.sha256) return null;
    restore.push(path);
  }
  if (existsSync(manifest + '.bak')) restore.push(manifest);
  for (const path of restore) {
    probe('restore ' + path.slice(target.length + 1));
    // Identical content needs no write, which matters if the file is locked.
    if (hashOf(path) !== hashOf(path + '.bak')) renameSync(path + '.bak', path);
  }
  discard();
  return previous;
}

/**
 * The names a project already has in the target folder. They are kept after a rename, because OneDrive ties the
 * version history to the file name.
 */
function existingStem(target: string, uuid: string): string | null {
  const suffix = `_${uuid.slice(0, 8)}.manifest.json`;
  const own = readdirSync(target).filter((n) => n.endsWith(suffix) || n.endsWith(suffix + '.bak'))
    .map((n) => ({ stem: n.replace(/\.manifest\.json(\.bak)?$/, ''), manifest: readManifest(join(target, n)) }))
    .filter((c) => c.manifest?.projectUuid === uuid)
    .sort((a, b) => b.manifest!.createdAt.localeCompare(a.manifest!.createdAt));
  return own[0]?.stem ?? null;
}

/**
 * Copies the newest valid local set (the staging copy) into a folder chosen by the user, e.g. a synced OneDrive folder.
 * The names are stable, so the set cannot be swapped atomically: the previous one is copied aside first.
 * Success means "written to the folder", never "synchronised".
 */
export function mirrorSet(localDir: string, target: string, projectName: string, uuid: string, probe: Probe = () => {}): void {
  const set = listSets(localDir).find((s) => s.valid);
  if (!set) throw Error('Keine gültige lokale Sicherung vorhanden.');
  if (!existsSync(target)) throw Error('Zielordner ist nicht erreichbar.');
  const stem = existingStem(target, uuid) ?? mirrorName(projectName, uuid);
  const manifest = join(target, stem + '.manifest.json');
  const previous = recoverMirror(target, stem, probe);
  if (previous && previous.revision! > set.manifest.revision!) {
    throw Error(`Im Zielordner liegt ein neuerer Stand (Revision ${previous.revision}, lokal ${set.manifest.revision}). Er wurde nicht überschrieben.`);
  }
  const files = set.manifest.files.map((f) => ({ source: f.name, name: stem + f.name.slice(f.name.lastIndexOf('.')), sha256: f.sha256 }));
  const paths = [...files.map((f) => join(target, f.name)), manifest];
  const label = (step: string, path: string) => step + ' ' + path.slice(target.length + 1);
  try {
    files.forEach((f, i) => {
      const tmp = paths[i]! + '.tmp';
      probe(label('write', tmp));
      copyFileSync(join(localDir, f.source), tmp);
      flush(tmp);
      if (sha256(tmp) !== f.sha256) throw Error('Kopie ist unvollständig.');
    });
    probe(label('write', manifest + '.tmp'));
    writeFileSync(manifest + '.tmp', JSON.stringify({ ...set.manifest, files: files.map(({ name, sha256 }) => ({ name, sha256 })) }, null, 2));
    flush(manifest + '.tmp');
    // Copies, not renames: replacing the file under its own name keeps the OneDrive version history.
    if (previous) {
      for (const path of paths) {
        probe(label('keep', path));
        copyFileSync(path, path + '.bak');
        flush(path + '.bak');
      }
    }
    for (const path of paths) { // the manifest last
      probe(label('replace', path));
      renameSync(path + '.tmp', path);
    }
    recoverMirror(target, stem, probe); // verifies the new set and drops the copies
  } catch (e) {
    tryCleanup(() => void recoverMirror(target, stem)); // if this fails too, the copies stay for the next run
    throw e;
  } finally {
    for (const path of paths) tryCleanup(() => rmSync(path + '.tmp', { force: true }));
  }
}
