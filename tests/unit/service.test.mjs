// Runs under Electron's Node (npm run test:unit), the runtime that ships.
import assert from 'node:assert/strict';
import { chmodSync, copyFileSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import { demoData } from '../../dist/domain/demo.js';
import { AppService } from '../../dist/service/app-service.js';
import { backupProject, cutoffDay, listSets, projectDir, rotate } from '../../dist/service/backup.js';
import { readPtdb } from '../../dist/service/ptdb.js';
import { Repository } from '../../dist/service/repository.js';
import { fixture, tempDir } from './helpers.mjs';

const posix = process.platform !== 'win32' && process.getuid?.() !== 0;

function setup(t) {
  const dir = tempDir(t);
  const service = new AppService(dir);
  t.after(() => { try { service.close(); } catch { /* already closed */ } });
  return { dir, service };
}

const rich = () => {
  const d = structuredClone(fixture('rules.json').project);
  d.excelColumns = d.headers.map((h, i) => ({ index: i * 2, header: 'Orig ' + h }));
  d.layout = [{ col: 3, group: 'Montage', width: 'wide' }, { col: 1, group: 'Team', width: 'half' }];
  d.steps[0].gates = [];
  d.steps[3].gates = undefined;
  delete d.steps[3].gates;
  return d;
};
// Gates are stored normalised: absent whenDate becomes null, unused attributes may be omitted.
const comparable = (d) => JSON.parse(JSON.stringify(d));

test('Speichern und Laden erhält Regeln, Layout und Excel-Schema; Neustart ohne Verlust', (t) => {
  const { dir, service } = setup(t);
  const data = rich();
  const uuid = service.createFromImport('A', structuredClone(data));
  assert.deepEqual(comparable(service.open(uuid).data), comparable(data));
  service.close();
  const again = new AppService(dir);
  t.after(() => again.close());
  assert.deepEqual(comparable(again.open(uuid).data), comparable(data));
});

test('Projektisolation, Duplizieren, Umbenennen, Archivieren', (t) => {
  const { service } = setup(t);
  const a = service.createDemo('A'), b = service.createDemo('B');
  service.setValue(a, 0, 2, 'Anderswo');
  assert.equal(service.open(b).data.rows[0][2], 'Musterstadt');
  const copy = service.duplicate(a);
  assert.equal(service.open(copy).data.rows[0][2], 'Anderswo');
  assert.equal(service.open(copy).info.originUuid, a);
  service.rename(b, 'B2');
  service.archive(b, true);
  assert.ok(service.open(b).info.archivedAt);
  assert.equal(service.overview().projects.length, 3);
});

test('Fremdschlüssel verhindern Bezüge zwischen Projekten', (t) => {
  const { service } = setup(t);
  const a = service.createDemo('A'), b = service.createDemo('B');
  const db = service.repo.db;
  const object = db.prepare('SELECT uuid FROM object WHERE project_uuid = ?').get(a).uuid;
  const field = db.prepare('SELECT uuid FROM field WHERE project_uuid = ?').get(b).uuid;
  assert.throws(() => db.prepare('INSERT INTO cell VALUES (?,?,?,?)').run(a, object, field, 'x'), /FOREIGN KEY/);
});

test('Regelprüfung beim Speichern; veraltete Revision wird abgewiesen', (t) => {
  const { service } = setup(t);
  const a = service.createDemo('A');
  const { revision } = service.open(a).info;
  assert.throws(() => service.setValue(a, 0, 6, 'Erledigt'), /nicht zulässig/);
  assert.equal(service.open(a).info.revision, revision);
  service.setValue(a, 0, 5, 'Erledigt');
  assert.throws(() => service.addColumn(a, revision, 'Neu', 'data'), /inzwischen geändert/);
});

test('Sicherungspaar stammt aus derselben Revision und lässt sich wiederherstellen', async (t) => {
  const { dir, service } = setup(t);
  const a = service.createFromImport('Haus A', rich());
  await service.backup(a);
  const [set] = listSets(projectDir(service.backupRoot, a));
  assert.equal(set.valid, true);
  assert.deepEqual(set.manifest.files.map((f) => f.name.split('.').pop()), ['ptdb', 'xlsx']);
  const ptdb = readPtdb(join(projectDir(service.backupRoot, a), set.manifest.files[0].name));
  assert.equal(ptdb.info.revision, set.manifest.revision);
  assert.deepEqual(comparable(ptdb.data), comparable(rich()));
  // Restore in a second installation, as on another computer.
  const other = new AppService(tempDir(t));
  t.after(() => other.close());
  const copy = other.importCopy(service.backupFile(a, set.manifest.createdAt));
  assert.notEqual(copy, a);
  assert.equal(other.open(copy).info.originUuid, a);
  assert.deepEqual(comparable(other.open(copy).data), comparable(rich()));
  assert.ok(dir);
});

test('Ersetzen sichert vorher; Löschen behält Sicherungen; Vollbackup stellt fehlende Projekte her', async (t) => {
  const { service } = setup(t);
  const a = service.createDemo('A');
  await service.backup(a);
  const old = listSets(projectDir(service.backupRoot, a))[0];
  const file = join(tempDir(t), 'alt.ptdb');
  copyFileSync(service.backupFile(a, old.manifest.createdAt), file);
  service.setValue(a, 0, 2, 'Neu');
  await service.restoreReplace(file);
  assert.equal(service.open(a).data.rows[0][2], 'Musterstadt');
  await service.backup('full');
  await service.remove(a);
  assert.equal(service.overview().projects.length, 0);
  assert.ok(service.restorePoints().points.some((p) => p.uuid === a && p.deleted && p.valid));
  assert.equal(service.restoreMissing(service.restorePoints().full[0].createdAt), 1);
  assert.equal(service.overview().projects.length, 1);
});

test('Rotation: stündlich 24 Stunden, täglich sieben Tage; Fremddateien bleiben', async (t) => {
  const { service } = setup(t);
  const a = service.createDemo('A');
  const dir = projectDir(service.backupRoot, a);
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, 'manuell.xlsx'), 'bleibt');
  for (let day = 1; day <= 7; day++) {
    for (const hour of [9, 17]) await backupProject(service.repo, service.backupRoot, a, new Date(2026, 2, 26 + day, hour));
  }
  const sets = listSets(dir);
  // Crosses the European daylight saving change and a month boundary.
  assert.deepEqual(sets.map((s) => s.manifest.day), ['2026-04-02', '2026-04-02', '2026-04-01', '2026-03-31', '2026-03-30', '2026-03-29', '2026-03-28', '2026-03-27']);
  assert.equal(readdirSync(dir).filter((n) => n.endsWith('.ptdb')).length, 8);
  assert.equal(readFileSync(join(dir, 'manuell.xlsx'), 'utf8'), 'bleibt');
  assert.equal(cutoffDay(new Date(2026, 3, 2)), '2026-03-29');
  // Much later: the last valid set is kept as an exception.
  rotate(dir, new Date(2027, 0, 1));
  assert.equal(listSets(dir).length, 1);
});

test('beschädigte Sicherung wird gemeldet, nicht gelöscht und verdrängt keine gültige', async (t) => {
  const { service } = setup(t);
  const a = service.createDemo('A');
  const dir = projectDir(service.backupRoot, a);
  await backupProject(service.repo, service.backupRoot, a, new Date(2026, 0, 1));
  await backupProject(service.repo, service.backupRoot, a, new Date(2026, 0, 2));
  const [newest, older] = listSets(dir);
  writeFileSync(join(dir, newest.manifest.files[0].name), 'kaputt');
  rotate(dir, new Date(2026, 5, 1));
  const after = listSets(dir);
  assert.equal(after.length, 2);
  assert.deepEqual(after.map((s) => s.valid), [false, true]);
  assert.throws(() => service.backupFile(a, newest.manifest.createdAt), /beschädigt/);
  assert.ok(service.backupFile(a, older.manifest.createdAt));
});

test('Abbruch mitten in der Sicherung (Reste ohne Manifest) gilt nicht als Sicherung', async (t) => {
  const { service } = setup(t);
  const a = service.createDemo('A');
  await service.backup(a);
  const dir = projectDir(service.backupRoot, a);
  writeFileSync(join(dir, 'x.tmp.ptdb'), 'halb');
  writeFileSync(join(dir, 'y.ptdb'), 'ohne Manifest');
  writeFileSync(join(dir, 'z.manifest.json'), '{"format":1,"kind":"project","createdAt":"z","day":"2026-01-01","files":[{"name":"../../x.db","sha256":""}]}');
  assert.equal(listSets(dir).length, 1);
});

test('gesperrter Ordner: Fehler sichtbar, vorherige Sicherung bleibt', { skip: !posix }, async (t) => {
  const { service } = setup(t);
  const a = service.createDemo('A');
  await service.backup(a);
  const dir = projectDir(service.backupRoot, a);
  chmodSync(dir, 0o500);
  try {
    service.setValue(a, 0, 2, 'Neu');
    await assert.rejects(service.backup(a), /Sicherung fehlgeschlagen/);
  } finally {
    chmodSync(dir, 0o700);
  }
  assert.match(service.overview().projects[0].backupError, /fehlgeschlagen/);
  assert.equal(listSets(dir).filter((s) => s.valid).length, 1);
});

test('Zielordner offline: lokale Sicherung gelingt, Wiederholung schreibt stabile Namen', async (t) => {
  const { dir, service } = setup(t);
  const a = service.createDemo('Haus/A');
  const target = join(dir, 'OneDrive');
  await service.setMirrorRoot(target);
  assert.match(service.overview().projects[0].mirrorState, /Neuer Versuch/);
  assert.equal(listSets(projectDir(service.backupRoot, a))[0].valid, true);
  mkdirSync(target);
  service.retryMirror();
  const first = readdirSync(target).sort();
  assert.deepEqual(first.map((n) => n.slice(n.indexOf('.'))), ['.manifest.json', '.ptdb', '.xlsx']);
  assert.match(service.overview().projects[0].mirrorState, /nicht prüfbar/);
  service.setValue(a, 0, 2, 'Neu');
  await service.backup(a);
  assert.deepEqual(readdirSync(target).sort(), first);
  assert.equal(readPtdb(join(target, first[1])).data.rows[0][2], 'Neu');
});

test('flush sichert Änderungen und legt den Tagesstand an', async (t) => {
  const { service } = setup(t);
  const a = service.createDemo('A');
  assert.deepEqual(await service.flush(), []);
  assert.equal(service.overview().projects[0].backupRevision, 1);
  assert.equal(service.restorePoints().full.length, 1);
  assert.ok(a);
});

test('fremde oder manipulierte Dateien werden abgewiesen', async (t) => {
  const { service } = setup(t);
  const a = service.createDemo('A');
  const dir = tempDir(t);
  const make = (name, sql) => {
    const path = join(dir, name);
    service.exportProject(a, path, 'ptdb');
    const db = new DatabaseSync(path);
    db.exec(sql);
    db.close();
    return path;
  };
  assert.throws(() => readPtdb(make('neu.ptdb', 'PRAGMA user_version = 3')), /neueren/);
  assert.throws(() => readPtdb(make('trigger.ptdb', 'CREATE TRIGGER x AFTER INSERT ON meta BEGIN SELECT 1; END')), /weicht ab/);
  assert.throws(() => readPtdb(make('view.ptdb', 'CREATE VIEW v AS SELECT 1')), /weicht ab/);
  assert.throws(() => readPtdb(make('id.ptdb', 'PRAGMA application_id = 1')), /Keine ProzessTracking/);
  assert.throws(() => readPtdb(make('regel.ptdb', 'UPDATE step SET kind = \'unsinn\'')), /Eingabetyp/);
  writeFileSync(join(dir, 'muell.ptdb'), 'x'.repeat(5000));
  assert.throws(() => readPtdb(join(dir, 'muell.ptdb')));
});

test('unlesbare oder neuere Datenbank wird nie überschrieben (B3)', (t) => {
  const dir = tempDir(t), path = join(dir, 'prozesstracking.db');
  writeFileSync(path, 'defekt'.repeat(1000));
  assert.throws(() => new Repository(path));
  assert.equal(readFileSync(path, 'utf8'), 'defekt'.repeat(1000));
  rmSync(path);
  new Repository(path).close();
  const db = new DatabaseSync(path);
  db.exec('PRAGMA user_version = 9');
  db.close();
  assert.throws(() => new Repository(path), /neueren/);
});

test('JSON-Migration: auch über 10 MB (B4), doppelter Import überschreibt nichts', (t) => {
  const { dir, service } = setup(t);
  const path = join(dir, 'backup.json');
  writeFileSync(path, JSON.stringify(demoData()) + ' '.repeat(11_000_000));
  const a = service.importJson(path, 'Aus Browser'), b = service.importJson(path, 'Aus Browser');
  assert.notEqual(a, b);
  assert.deepEqual(comparable(service.open(a).data), demoData());
  writeFileSync(path, '{');
  assert.throws(() => service.importJson(path, 'x'), /nicht lesbar/);
});

test('voller Datenträger (SQLITE_FULL): Transaktion wird zurückgerollt', (t) => {
  const { service } = setup(t);
  const a = service.createDemo('A');
  const pages = service.repo.db.prepare('PRAGMA page_count').get().page_count;
  service.repo.db.exec('PRAGMA max_page_count = ' + pages);
  assert.throws(() => service.setValue(a, 0, 2, 'x'.repeat(9000)), /full/);
  assert.equal(service.open(a).data.rows[0][2], 'Musterstadt');
  assert.equal(service.open(a).info.revision, 1);
});
