import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { AppService } from '../../dist/service/app-service.js';
import { listSets, mirrorName, mirrorSet, projectDir, recoverMirror } from '../../dist/service/backup.js';
import { migrateDataDir } from '../../dist/service/datadir.js';
import { explain } from '../../dist/service/errors.js';
import { readPtdb } from '../../dist/service/ptdb.js';
import { lockFile, tempDir } from './helpers.mjs';

const windows = process.platform === 'win32';
const child = fileURLToPath(new URL('recovery-child.mjs', import.meta.url));
const copy = (from) => { const to = tempDir(); cpSync(from, to, { recursive: true }); return to; };
const errno = (code) => Object.assign(Error(code), { code });

/** A mirrored set at revision 1 and a newer local set at revision 2. */
async function prepared(t) {
  const service = new AppService(tempDir());
  t.after(() => service.close());
  const uuid = service.createDemo('A'), target = tempDir();
  await service.setMirrorRoot(target);
  service.setValue(uuid, 0, 2, 'Neu');
  service.repo.setMeta('mirror_root', '');
  await service.backup(uuid);
  return { service, uuid, target, local: projectDir(service.backupRoot, uuid), stem: mirrorName('A', uuid) };
}

/** Exactly one complete set whose files agree with the manifest revision. */
function check(target, stem) {
  const [set, ...more] = listSets(target);
  assert.equal(more.length, 0);
  assert.equal(set?.valid, true, 'no valid set: ' + readdirSync(target).join(', '));
  assert.equal(readPtdb(join(target, stem + '.ptdb')).info.revision, set.manifest.revision);
  return set.manifest.revision;
}

const stepsOf = (run) => { const steps = []; run((s) => steps.push(s)); return steps; };
const dieAt = (mode, p, target, step) => assert.equal(spawnSync(process.execPath, [child, mode, p.local, target, p.uuid, step]).status, 9, mode + ' ' + step);

test('Absturz vor jedem Schritt des Ersetzens: danach alter oder neuer Satz vollständig', { timeout: 120000 }, async (t) => {
  const p = await prepared(t);
  const steps = stepsOf((probe) => mirrorSet(p.local, copy(p.target), 'A', p.uuid, probe));
  assert.ok(steps.filter((s) => s.startsWith('replace')).length === 3, steps.join());
  for (const step of new Set(steps)) {
    const target = copy(p.target);
    dieAt('replace', p, target, step);
    recoverMirror(target, p.stem);
    assert.ok([1, 2].includes(check(target, p.stem)), step);
    mirrorSet(p.local, target, 'A', p.uuid);
    assert.equal(check(target, p.stem), 2, step);
    assert.deepEqual(readdirSync(target).filter((n) => /\.(tmp|bak)$/.test(n)), [], step);
  }
});

test('erneuter Absturz während der Wiederherstellung', { timeout: 120000 }, async (t) => {
  const p = await prepared(t);
  const broken = copy(p.target);
  dieAt('replace', p, broken, 'replace ' + p.stem + '.manifest.json'); // data files new, manifest old
  assert.equal(listSets(broken)[0].valid, false);
  const steps = stepsOf((probe) => recoverMirror(copy(broken), p.stem, probe));
  assert.ok(steps.some((s) => s.startsWith('restore')), steps.join());
  for (const step of steps) {
    const target = copy(broken);
    dieAt('recover', p, target, step);
    recoverMirror(target, p.stem);
    assert.equal(check(target, p.stem), 1, step);
  }
});

test('Wiederherstellung bei gesperrter Datei: Kopien bleiben, später erfolgreich', { skip: !windows, timeout: 60000 }, async (t) => {
  const p = await prepared(t);
  dieAt('replace', p, p.target, 'replace ' + p.stem + '.manifest.json');
  const unlock = await lockFile(join(p.target, p.stem + '.xlsx'));
  try {
    assert.throws(() => mirrorSet(p.local, p.target, 'A', p.uuid), /EPERM|EBUSY|EACCES/);
    assert.ok(existsSync(join(p.target, p.stem + '.xlsx.bak')));
  } finally {
    await unlock();
  }
  assert.equal(recoverMirror(p.target, p.stem).revision, 1);
  assert.equal(check(p.target, p.stem), 1);
});

test('exklusiv gesperrte Datei (nicht lesbar): nichts wird verändert', { skip: !windows, timeout: 60000 }, async (t) => {
  const p = await prepared(t);
  const unlock = await lockFile(join(p.target, p.stem + '.xlsx'), 'None');
  try {
    assert.throws(() => mirrorSet(p.local, p.target, 'A', p.uuid), /EBUSY|EPERM|EACCES/);
  } finally {
    await unlock();
  }
  assert.equal(check(p.target, p.stem), 1);
});

test('fehlende Schreibberechtigung im Zielordner', { skip: !windows }, async (t) => {
  const p = await prepared(t);
  execFileSync('icacls', [p.target, '/deny', '*S-1-1-0:(OI)(CI)(WD,AD)'], { stdio: 'ignore' });
  try {
    assert.throws(() => mirrorSet(p.local, p.target, 'A', p.uuid), (e) => /Zugriff verweigert/.test(explain(e)));
  } finally {
    execFileSync('icacls', [p.target, '/remove:d', '*S-1-1-0'], { stdio: 'ignore' });
  }
  assert.equal(check(p.target, p.stem), 1);
});

test('voller Datenträger vor jedem Schritt: vorheriger oder neuer Satz bleibt vollständig', async (t) => {
  const p = await prepared(t);
  for (const step of new Set(stepsOf((probe) => mirrorSet(p.local, copy(p.target), 'A', p.uuid, probe)))) {
    const target = copy(p.target);
    let failed = false;
    try { mirrorSet(p.local, target, 'A', p.uuid, (at) => { if (at === step) throw errno('ENOSPC'); }); } catch { failed = true; }
    const revision = check(target, p.stem);
    if (failed && !step.startsWith('discard')) assert.equal(revision, 1, step);
  }
});

test('beschädigte Sicherheitskopie wird nicht zurückgespielt und nicht gelöscht', async (t) => {
  const p = await prepared(t);
  dieAt('replace', p, p.target, 'replace ' + p.stem + '.manifest.json');
  const bak = join(p.target, p.stem + '.ptdb.bak');
  writeFileSync(bak, 'nur halb synchronisiert');
  assert.equal(recoverMirror(p.target, p.stem), null);
  assert.equal(readFileSync(bak, 'utf8'), 'nur halb synchronisiert');
  assert.ok(existsSync(join(p.target, p.stem + '.xlsx.bak')));
});

test('unvollständig synchronisierter Zielordner wird durch einen vollständigen Satz ersetzt', async (t) => {
  const p = await prepared(t);
  writeFileSync(join(p.target, p.stem + '.xlsx'), 'halb');
  mirrorSet(p.local, p.target, 'A', p.uuid);
  assert.equal(check(p.target, p.stem), 2);
});

test('neuerer Stand im Zielordner wird nicht überschrieben', async (t) => {
  const p = await prepared(t);
  const older = copy(p.local);
  mirrorSet(p.local, p.target, 'A', p.uuid);
  const set = listSets(older).find((s) => s.manifest.revision === 2);
  writeFileSync(set.path, JSON.stringify({ ...set.manifest, revision: 1 }));
  assert.throws(() => mirrorSet(older, p.target, 'A', p.uuid), /neuerer Stand/);
  assert.equal(check(p.target, p.stem), 2);
});

test('Dateifehler werden verständlich erklärt', () => {
  assert.match(explain(Object.assign(errno('EPERM'), { path: 'a.tmp', dest: 'a.xlsx' })), /in Excel.*a\.xlsx/);
  assert.match(explain(errno('ENOSPC')), /Datenträger ist voll/);
  assert.equal(explain(Error('sonstiges')), 'sonstiges');
});

test('Datenverzeichnis wird übernommen, die Quelle bleibt unverändert', async (t) => {
  const former = tempDir(), target = join(tempDir(), 'neu');
  const old = new AppService(former);
  const uuid = old.createDemo('Bestand');
  await old.backup(uuid);
  old.repo.setMeta('backup_root', join(former, 'Backups'));
  old.close();
  mkdirSync(target);
  writeFileSync(join(target, 'prozesstracking.db.migration'), 'Rest eines Abbruchs');
  assert.equal(migrateDataDir(target, former), true);
  const service = new AppService(target);
  t.after(() => service.close());
  assert.equal(service.open(uuid).info.name, 'Bestand');
  assert.equal(service.backupRoot, join(target, 'Backups'));
  assert.equal(service.restorePoints().points.length, 1);
  assert.ok(existsSync(join(former, 'prozesstracking.db')));
  service.rename(uuid, 'Weiter');
  assert.equal(migrateDataDir(target, former), false);
  assert.equal(service.open(uuid).info.name, 'Weiter');
});
