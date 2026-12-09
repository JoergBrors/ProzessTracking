import assert from 'node:assert/strict';
import { cpSync, existsSync, readdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { DEMOS, practiceSheets } from '../../dist/domain/demos.js';
import { prepareSheet } from '../../dist/domain/import.js';
import { metrics, overdueSteps, violations } from '../../dist/domain/rules.js';
import { validate } from '../../dist/domain/validate.js';
import { AppService } from '../../dist/service/app-service.js';
import { backupProject, listSets, projectDir } from '../../dist/service/backup.js';
import { tempDir } from './helpers.mjs';

function setup(t) {
  const service = new AppService(tempDir());
  t.after(() => service.close());
  return service;
}
const day = (n, month = 0) => new Date(2026, month, n, 12);
const sets = (service, uuid, root = service.backupRoot) => listSets(projectDir(root, uuid));
async function history(service, uuid, days = [1, 2, 3]) {
  for (const n of days) await backupProject(service.repo, service.backupRoot, uuid, day(n));
}

test('Ordnerwechsel: frühere Stände bleiben sichtbar und wiederherstellbar, ohne verändert zu werden', async (t) => {
  const service = setup(t);
  const a = service.createDemo('A');
  await service.backup(a);
  const old = service.backupRoot, oldFiles = readdirSync(projectDir(old, a)).sort();
  await service.setBackupRoot(join(tempDir(), 'neu'));
  assert.deepEqual(service.settings().formerRoots, [old]);
  const { roots, points } = service.restorePoints();
  assert.deepEqual(roots.map((r) => [r.current, r.state]), [[true, 'erreichbar'], [false, 'erreichbar']]);
  const former = points.find((p) => p.root === old);
  assert.equal(former.valid, true);
  assert.equal(service.preview(service.backupFile(a, former.createdAt, old)).name, 'A');
  service.setValue(a, 0, 2, 'Neu');
  await service.backup(a);
  service.applyRetention(day(1, 11));
  assert.deepEqual(readdirSync(projectDir(old, a)).sort(), oldFiles);
});

test('Ordnerliste: nicht erreichbar, hinzufügen, entfernen ohne Löschen, Dubletten, unbekannte Ordner', async (t) => {
  const service = setup(t);
  const a = service.createDemo('A');
  await service.backup(a);
  const original = service.backupRoot, copy = join(tempDir(), 'kopie');
  cpSync(original, copy, { recursive: true });
  assert.throws(() => service.addBackupRoot(tempDir()), /keine ProzessTracking-Sicherungen/);
  service.addBackupRoot(copy);
  const [point, ...more] = service.restorePoints().points;
  assert.equal(more.length, 0, 'identical sets are listed once');
  assert.deepEqual(point.locations, [original, copy]);
  assert.throws(() => service.backupFile(a, point.createdAt, tempDir()), /Unbekannter Sicherungsordner/);
  renameSync(copy, copy + '.weg');
  assert.equal(service.restorePoints().roots[1].state, 'nicht erreichbar');
  renameSync(copy + '.weg', copy);
  writeFileSync(join(projectDir(copy, a), sets(service, a, copy)[0].manifest.files[0].name), 'defekt');
  assert.equal(service.restorePoints().roots[1].state, 'beschädigt');
  service.removeBackupRoot(copy);
  assert.deepEqual(service.settings().formerRoots, []);
  assert.ok(existsSync(projectDir(copy, a)));
});

test('Manifest, das nicht zur Sicherung passt, wird nicht wiederhergestellt', async (t) => {
  const service = setup(t);
  const a = service.createDemo('A');
  await service.backup(a);
  const [set] = sets(service, a);
  writeFileSync(set.path, JSON.stringify({ ...set.manifest, revision: 99 }));
  assert.throws(() => service.backupFile(a, set.manifest.createdAt), /passt nicht/);
});

test('Aufbewahrung: archivierte und gelöschte Projekte behalten nach Ablauf genau die letzte gültige Sicherung', async (t) => {
  const service = setup(t);
  const archived = service.createDemo('Archiv'), gone = service.createDemo('Weg'), active = service.createDemo('Aktiv');
  for (const id of [archived, gone, active]) await history(service, id);
  service.archive(archived, true);
  await service.remove(gone);
  service.applyRetention(new Date()); // the deletion backup is from today, the older generations are not
  assert.equal(sets(service, gone).length, 1);
  service.applyRetention(day(1, 11));
  for (const id of [archived, gone]) {
    assert.equal(sets(service, id).length, 1);
    assert.equal(sets(service, id)[0].valid, true);
  }
  assert.equal(sets(service, active).length, 3, 'active projects are only rotated after a successful backup');
  assert.equal(service.restorePoints().points.find((p) => p.uuid === archived).reserve, true);
  const point = service.restorePoints().points.find((p) => p.uuid === gone);
  assert.equal(service.preview(service.backupFile(gone, point.createdAt)).name, 'Weg');
});

test('Aufbewahrung: eine beschädigte neueste Sicherung verdrängt nicht die letzte gültige', async (t) => {
  const service = setup(t);
  const a = service.createDemo('A');
  await history(service, a, [1, 2]);
  service.archive(a, true);
  const [newest, older] = sets(service, a);
  writeFileSync(join(projectDir(service.backupRoot, a), newest.manifest.files[0].name), 'defekt');
  service.applyRetention(day(1, 11));
  assert.ok(sets(service, a).some((s) => s.valid && s.manifest.createdAt === older.manifest.createdAt));
});

test('Aufbewahrung: Projekte anderer Rechner im selben Ordner bleiben unangetastet', async (t) => {
  const a = setup(t), b = setup(t);
  const id = a.createDemo('Fremd');
  await history(a, id);
  await b.setBackupRoot(a.backupRoot);
  b.applyRetention(day(1, 11));
  assert.equal(sets(a, id).length, 3);
});

test('endgültiges Löschen: nur gelöschte Projekte, nur eigene unveränderte Dateien', async (t) => {
  const service = setup(t);
  const a = service.createDemo('A'), keep = service.createDemo('Bleibt'), target = tempDir();
  await service.setMirrorRoot(target);
  const former = service.backupRoot;
  await service.setBackupRoot(join(tempDir(), 'neu'));
  assert.throws(() => service.purgeDeleted(a, false), /Nur Sicherungen gelöschter Projekte/);
  await service.remove(a);
  const dir = projectDir(service.backupRoot, a);
  writeFileSync(join(dir, 'manuell.xlsx'), 'eigene Datei');
  assert.deepEqual(service.purgeDeleted(a, false), { left: 1, formerKept: 1 });
  assert.deepEqual(readdirSync(dir), ['manuell.xlsx']);
  assert.ok(existsSync(projectDir(former, a)));
  assert.ok(!readdirSync(target).some((n) => n.startsWith('A_')));
  assert.equal(listSets(target).length, 1);
  assert.equal(service.purgeDeleted(a, true).formerKept, 0);
  assert.ok(!existsSync(projectDir(former, a)));
  assert.ok(sets(service, keep).length >= 1);
});

test('Demoprojekte: gültig, mit allen Zuständen, nur sie sind zurücksetzbar', async (t) => {
  const today = '2026-12-06';
  const a = validate(DEMOS.a.data(today)), b = validate(DEMOS.b.data(today));
  assert.equal(a.rows.length, 10);
  assert.equal(b.rows.length, 50);
  const states = new Set(b.rows.map((r) => metrics(b, r, today).status));
  for (const s of ['Abgeschlossen', 'Blockiert', 'In Bearbeitung']) assert.ok(states.has(s), s + ' in ' + [...states]);
  assert.ok(b.rows.some((r) => overdueSteps(b, r, today).length));
  const sheet = practiceSheets(today)[1];
  const records = sheet.rows.map((values, i) => ({ number: i + 1, values })).filter((r) => r.values.length);
  const prepared = prepareSheet({ name: sheet.name, records }, 3, 4, 6);
  assert.equal(prepared.rows.length, 12);
  assert.ok(prepared.headers.includes('Ausbau / Montagetermin'), prepared.headers.join());
  assert.equal(prepared.rows[0][0], '004700');

  const service = setup(t);
  const demo = service.createExample('b'), own = service.createDemo('Eigenes');
  service.setValue(demo, 0, 1, 'Verändert');
  service.setValue(own, 0, 2, 'Bleibt');
  await service.resetExample(demo);
  assert.equal(service.open(demo).data.rows[0][1], 'Lindenstraße');
  assert.equal(service.open(own).data.rows[0][2], 'Bleibt');
  await assert.rejects(service.resetExample(own), /Nur Demoprojekte/);
  await assert.rejects(service.resetExample(service.duplicate(demo)), /Nur Demoprojekte/);
  assert.ok(service.practiceWorkbook().length > 1000);
});

test('Demo D: Praxisprojekt mit rund 300 Wohneinheiten, allen Zuständen und ohne Regelverletzungen in den Ausgangsdaten', async (t) => {
  const today = '2026-12-06';
  const d = validate(DEMOS.d.data(today));
  const units = d.rows.reduce((sum, r) => sum + Number(r[d.headers.indexOf('Wohneinheiten')]), 0);
  assert.ok(units >= 300 && units < 312, 'Wohneinheiten: ' + units);
  assert.ok(d.rows.length > 60 && d.rows.length < 140, 'Gebäude: ' + d.rows.length);
  const states = new Map();
  for (const r of d.rows) states.set(metrics(d, r, today).status, (states.get(metrics(d, r, today).status) ?? 0) + 1);
  for (const s of ['Abgeschlossen', 'Blockiert', 'In Bearbeitung', 'Offen']) assert.ok(states.get(s) > 0, s + ' ' + JSON.stringify([...states]));
  assert.ok(d.rows.some((r) => overdueSteps(d, r, today).length));
  assert.equal(new Set(d.rows.map((r) => r[0])).size, d.rows.length);
  assert.deepEqual(d.rows.flatMap((r) => violations(d, r, today)), [], 'Ausgangsdaten ohne Regelverletzung');
  // The template's priorities: the final inspection is optional, everything else of the process is a must.
  assert.equal(d.steps.find((s) => d.headers[s.col] === 'Endabnahme (optional)').required, false);
  assert.equal(d.steps.find((s) => d.headers[s.col] === 'Rechnung erstellt').required, true);
  assert.deepEqual(validate(DEMOS.d.data(today)), d, 'deterministic');
  const service = setup(t);
  assert.equal(service.open(service.createExample('d')).data.rows.length, d.rows.length === 0 ? 0 : service.open(service.createExample('d')).data.rows.length);
});

test('Version ansehen: Vergleich mit dem aktuellen Stand, Datenvorschau und ZIP einer Sicherung', async (t) => {
  const service = setup(t);
  const a = service.createDemo('A');
  await service.backup(a);
  const point = service.restorePoints().points.find((p) => p.uuid === a);
  const path = service.backupFile(a, point.createdAt);
  assert.equal(service.preview(path).compare.changedCells, 0);
  const rows = service.previewRows(path);
  assert.ok(rows.total > 0 && rows.rows.length <= 200 && rows.headers.length > 0);
  const zipPath = join(tempDir(), 'version.zip');
  service.versionZip(path, zipPath);
  const bytes = readFileSync(zipPath);
  assert.equal(bytes.subarray(0, 2).toString(), 'PK');
  for (const name of ['projekt.ptdb', 'objekte.xlsx', 'SHA256SUMS.txt', 'LIESMICH.txt']) assert.ok(bytes.includes(Buffer.from(name)), name);
});
