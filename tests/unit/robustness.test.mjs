import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import { demoData } from '../../dist/domain/demo.js';
import { AppService } from '../../dist/service/app-service.js';
import { listSets, mirrorSet, projectDir } from '../../dist/service/backup.js';
import { Repository } from '../../dist/service/repository.js';
import { createSchema, migrate } from '../../dist/service/schema.js';
import { readBack, verifyXlsx, xlsx } from '../../dist/service/xlsx.js';
import { lockFile, tempDir } from './helpers.mjs';

const until = async (condition, ms = 5000) => {
  for (const end = Date.now() + ms; !condition(); await new Promise((r) => setTimeout(r, 20))) if (Date.now() > end) throw Error('timeout');
};

test('XLSX-Prüfung liest erneut und erkennt Beschädigung', () => {
  const rows = [['a & <b>', ''], ['"1"', 'x\ny']];
  const file = xlsx(rows);
  assert.deepEqual(readBack(file), rows);
  const broken = Buffer.from(file);
  broken[broken.indexOf('a &amp;')] = 0x62;
  assert.throws(() => verifyXlsx(broken, rows), /XLSX-Prüfung/);
  assert.throws(() => verifyXlsx(file, [['anders']]), /weichen ab/);
});

test('Migration: Sicherheitskopie, Schritte in Reihenfolge, Abbruch rollt zurück', () => {
  const db = new DatabaseSync(join(tempDir(), 'm.db'));
  createSchema(db);
  const version = () => db.prepare('PRAGMA user_version').get().user_version;
  let copies = 0;
  const ok = { to: 2, up: (d) => d.exec('CREATE TABLE two (x)') };
  const failing = { to: 3, up: (d) => { d.exec('CREATE TABLE three (x)'); throw Error('Abbruch'); } };
  assert.throws(() => migrate(db, () => copies++, [ok, failing], 3), /Abbruch/);
  assert.equal(version(), 2);
  assert.equal(copies, 1);
  assert.equal(db.prepare("SELECT count(*) n FROM sqlite_schema WHERE name = 'three'").get().n, 0);
  assert.throws(() => migrate(db, () => {}, [], 3), /fehlt/);
  db.close();
});

test('Sicherung folgt der ersten Änderung zeitgesteuert, auch bei fortlaufenden Eingaben', async (t) => {
  const service = new AppService(tempDir(), 150);
  t.after(() => service.close());
  const a = service.createDemo('A');
  const typing = setInterval(() => service.setValue(a, 0, 2, 'x' + Date.now()), 40);
  t.after(() => clearInterval(typing));
  await until(() => listSets(projectDir(service.backupRoot, a)).length > 0, 2000);
  clearInterval(typing);
});

test('Fehlermeldung bleibt nach Neustart sichtbar und verschwindet nach Erfolg', async (t) => {
  const dir = tempDir();
  let service = new AppService(dir);
  const a = service.createDemo('A');
  service.repo.setMeta('backup_root', join(dir, 'prozesstracking.db')); // a file cannot hold folders
  await assert.rejects(service.backup(a));
  service.close();
  service = new AppService(dir);
  t.after(() => service.close());
  assert.match(service.overview().projects[0].backupError, /fehlgeschlagen/);
  service.repo.setMeta('backup_root', join(dir, 'Backups'));
  await service.backup(a);
  assert.equal(service.overview().projects[0].backupError, null);
});

test('Einstellungen aus dem Vollbackup auf anderem Rechner wiederherstellen', async (t) => {
  const service = new AppService(tempDir());
  t.after(() => service.close());
  const target = join(tempDir(), 'ziel');
  mkdirSync(target);
  service.setAppearance('dark', 150);
  await service.setMirrorRoot(target);
  await service.backup('full');
  const at = service.restorePoints().full[0].createdAt;
  service.setAppearance('light', 100);
  await service.setMirrorRoot(null);
  assert.deepEqual(service.restoreSettings(at), []);
  assert.equal(service.settings().theme, 'dark');
  assert.equal(service.settings().fontScale, 150);
  assert.equal(service.settings().mirrorRoot, target);
});

test('gesperrte Zieldatei: Fehler sichtbar, lokale Sicherung gültig, Wiederholung gelingt', async (t) => {
  const service = new AppService(tempDir());
  t.after(() => service.close());
  const a = service.createDemo('A'), target = tempDir();
  await service.setMirrorRoot(target);
  const name = readdirSync(target).find((n) => n.endsWith('.ptdb'));
  // A directory in place of the temporary file makes the copy fail on every OS.
  mkdirSync(join(target, name + '.tmp', 'x'), { recursive: true });
  service.setValue(a, 0, 2, 'Neu');
  await service.backup(a).catch(() => {});
  assert.match(service.overview().projects[0].mirrorState, /Neuer Versuch/);
  assert.equal(listSets(projectDir(service.backupRoot, a))[0].valid, true);
});

test('Prozessabbruch während des Schreibens: Datenbank bleibt konsistent', { timeout: 60000 }, async () => {
  const dir = tempDir();
  const setup = new AppService(dir);
  const data = demoData();
  data.rows = Array.from({ length: 400 }, (_, i) => data.rows[0].map((v, c) => (c ? v : 'ID' + i)));
  const uuid = setup.createFromImport('Absturz', data);
  setup.close();
  for (let round = 0; round < 6; round++) {
    const child = spawn(process.execPath, [fileURLToPath(new URL('crash-writer.mjs', import.meta.url)), dir, uuid], { stdio: ['ignore', 'pipe', 'inherit'] });
    await new Promise((resolve, reject) => { child.stdout.once('data', resolve); child.once('exit', () => reject(Error('child exited'))); });
    await new Promise((r) => setTimeout(r, 40 + round * 37));
    child.removeAllListeners('exit');
    const gone = new Promise((r) => child.once('exit', r));
    child.kill('SIGKILL');
    await gone;
    const repo = new Repository(join(dir, 'prozesstracking.db')); // runs the integrity checks
    const read = repo.data(uuid);
    assert.equal(read.rows.length, 400);
    assert.equal(new Set(read.headers.map((h) => h.split('~')[1] ?? '')).size, 1, 'rename applied completely or not at all');
    repo.close();
  }
  assert.ok(existsSync(join(dir, 'prozesstracking.db')));
});

const windows = process.platform === 'win32';
const leftovers = (dir) => readdirSync(dir).filter((n) => /.(tmp|bak)$|.expired.json$/.test(n));

for (const ext of ['.xlsx', '.ptdb', '.manifest.json']) {
  test('Zielordner: geöffnete ' + ext + ' lässt den vorherigen Satz gültig', { skip: !windows, timeout: 60000 }, async (t) => {
    const service = new AppService(tempDir());
    t.after(() => service.close());
    const a = service.createDemo('A'), target = tempDir();
    await service.setMirrorRoot(target);
    const [before] = listSets(target);
    const unlock = await lockFile(join(target, readdirSync(target).find((n) => n.endsWith(ext))));
    try {
      service.setValue(a, 0, 2, 'Neu');
      await service.backup(a);
      assert.match(service.overview().projects[0].mirrorState, /Neuer Versuch/);
      assert.deepEqual(listSets(target), [before]);
      assert.equal(before.valid, true);
    } finally {
      await unlock();
    }
    service.retryMirror();
    const [after] = listSets(target);
    assert.equal(after.valid, true);
    assert.equal(after.manifest.revision, before.manifest.revision + 1);
    assert.deepEqual(leftovers(target), []);
  });
}

test('Zielordner: nach Abbruch mitten im Ersetzen wird der vorherige Satz zurückgeholt', async (t) => {
  const service = new AppService(tempDir());
  t.after(() => service.close());
  const a = service.createDemo('A'), target = tempDir();
  await service.setMirrorRoot(target);
  const [before] = listSets(target);
  const names = readdirSync(target);
  for (const name of names) copyFileSync(join(target, name), join(target, name + '.bak'));
  const ptdb = names.find((n) => n.endsWith('.ptdb'));
  writeFileSync(join(target, ptdb), 'neuer, aber unvollständiger Satz');
  // The next attempt fails as well; the recovery must have happened before that.
  mkdirSync(join(target, ptdb + '.tmp', 'x'), { recursive: true });
  assert.throws(() => mirrorSet(projectDir(service.backupRoot, a), target, 'A', a));
  assert.deepEqual(listSets(target), [before]);
  assert.equal(before.valid, true);
});

test('Rotation: geöffnete alte Sicherung lässt die neue nicht scheitern und wird später entfernt', { skip: !windows, timeout: 60000 }, async (t) => {
  const service = new AppService(tempDir());
  t.after(() => service.close());
  const a = service.createDemo('A');
  await service.backup(a);
  const dir = projectDir(service.backupRoot, a);
  const old = listSets(dir)[0].manifest.files.find((f) => f.name.endsWith('.xlsx')).name;
  const unlock = await lockFile(join(dir, old));
  try {
    service.setValue(a, 0, 2, 'Neu');
    await service.backup(a);
    assert.equal(service.overview().projects[0].backupError, null);
    assert.equal(listSets(dir).length, 1);
    assert.equal(listSets(dir)[0].valid, true);
  } finally {
    await unlock();
  }
  await service.backup(a);
  assert.equal(existsSync(join(dir, old)), false);
  assert.deepEqual(leftovers(dir), []);
});
