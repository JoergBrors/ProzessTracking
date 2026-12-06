import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import { AppService } from '../../dist/service/app-service.js';
import { backupProject, listSets, projectDir } from '../../dist/service/backup.js';
import { readMeta, readPtdb } from '../../dist/service/ptdb.js';
import { tempDir } from './helpers.mjs';

const version = JSON.parse(readFileSync(new URL('../../package.json', import.meta.url), 'utf8')).version;
function setup(t) {
  const service = new AppService(tempDir());
  t.after(() => service.close());
  return service;
}
const day = (n) => new Date(2026, 2, n, 12);

test('.ptdb nennt die App-Version; Dateien ohne diese Angabe bleiben lesbar', (t) => {
  const service = setup(t);
  const a = service.createDemo('A'), file = join(tempDir(), 'a.ptdb');
  service.exportProject(a, file, 'ptdb');
  assert.equal(readMeta(file).get('app_version'), version);
  // Files written by RC1 and RC2 have no app_version row.
  const db = new DatabaseSync(file);
  db.exec("DELETE FROM meta WHERE key = 'app_version'");
  db.close();
  assert.equal(readPtdb(file).info.name, 'A');
  assert.ok(service.importCopy(file));
});

test('Wiederherstellen aus dem Vollbackup ist wiederholbar und behält die Projekt-ID', async (t) => {
  const service = setup(t);
  const a = service.createDemo('A'), b = service.createDemo('B');
  await service.backup('full');
  const at = service.restorePoints().full[0].createdAt;
  await service.remove(a);
  await service.remove(b);
  // As after an interrupted restore: one project is already back.
  assert.equal(service.restoreMissing(at), 2);
  service.repo.remove(b);
  assert.equal(service.restoreMissing(at), 1);
  assert.equal(service.restoreMissing(at), 0);
  assert.deepEqual(service.overview().projects.map((p) => p.uuid).sort(), [a, b].sort());
});

test('Umbenennen behält die Dateinamen im Zielordner (Versionshistorie)', async (t) => {
  const service = setup(t);
  const a = service.createDemo('Alt'), target = tempDir();
  await service.setMirrorRoot(target);
  const before = readdirSync(target).sort();
  service.rename(a, 'Neu');
  await service.backup(a);
  assert.deepEqual(readdirSync(target).sort(), before);
  const [set] = listSets(target);
  assert.equal(set.valid, true);
  assert.equal(set.manifest.projectName, 'Neu');
});

test('Rotation löscht keine inzwischen veränderten Dateien', async (t) => {
  const service = setup(t);
  const a = service.createDemo('A'), dir = projectDir(service.backupRoot, a);
  await backupProject(service.repo, service.backupRoot, a, day(1));
  const edited = join(dir, listSets(dir)[0].manifest.files.find((f) => f.name.endsWith('.xlsx')).name);
  // A set that expired while its workbook could not be deleted, and was edited by the user afterwards.
  const manifest = listSets(dir)[0].path;
  writeFileSync(manifest.replace('.manifest.json', '.expired.json'), readFileSync(manifest));
  writeFileSync(edited, 'eigene Notizen');
  await backupProject(service.repo, service.backupRoot, a, day(2));
  await backupProject(service.repo, service.backupRoot, a, day(20));
  assert.equal(readFileSync(edited, 'utf8'), 'eigene Notizen');
});

test('Export überschreibt keine fremde .tmp-Datei', (t) => {
  const service = setup(t);
  const a = service.createDemo('A'), out = join(tempDir(), 'x.xlsx');
  writeFileSync(out + '.tmp', 'fremd');
  service.exportProject(a, out, 'xlsx');
  assert.equal(readFileSync(out + '.tmp', 'utf8'), 'fremd');
  assert.ok(existsSync(out));
});

test('archivierte und gelöschte Projekte: ohne neue Sicherung wird nichts entfernt', async (t) => {
  const service = setup(t);
  const a = service.createDemo('Archiv'), b = service.createDemo('Weg');
  for (const uuid of [a, b]) for (const n of [1, 2]) await backupProject(service.repo, service.backupRoot, uuid, day(n));
  service.archive(a, true);
  await service.backup(a); // today, long after the old generations: only the newest of the window remains
  assert.equal(listSets(projectDir(service.backupRoot, a)).length, 1);
  service.repo.remove(b);
  await service.flush();
  await service.flush();
  assert.equal(listSets(projectDir(service.backupRoot, b)).length, 2);
});
