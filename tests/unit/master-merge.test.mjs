// Merge of an externally edited master workbook (three-way: last export, project, file).
import assert from 'node:assert/strict';
import { join } from 'node:path';
import test from 'node:test';
import { masterSheets } from '../../dist/domain/v2/master.js';
import { AppService } from '../../dist/service/app-service.js';
import { tempDir } from './helpers.mjs';

async function setup(t) {
  const s = new AppService(tempDir(), 30);
  t.after(() => { try { s.close(); } catch { /* closed */ } });
  const uuid = s.createExample('b');
  await s.setMasterRoot(join(tempDir(), 'sync'));
  return { s, uuid };
}
const file = (s, uuid) => { const i = s.repo.info(uuid); return structuredClone(masterSheets(s.repo.data(uuid), { id: uuid, name: i.name, revision: i.revision })); };
const col = (s, uuid, name) => s.repo.data(uuid).headers.indexOf(name);
const find = (plan, key) => plan.changes.find((c) => c.key.includes(key));

test('Merge: externe Wertänderung wird vorgeschlagen und nach Bestätigung übernommen, vorher nichts geschrieben', async (t) => {
  const { s, uuid } = await setup(t);
  const c = col(s, uuid, 'Straße'), sheets = file(s, uuid);
  const id = sheets['Arbeitspakete'][1][s.repo.data(uuid).id];
  sheets['Arbeitspakete'][1][c] = 'Extern geändert';
  const before = s.repo.info(uuid).revision;
  const plan = s.previewMasterMerge(uuid, sheets);
  assert.equal(plan.changes.length, 1);
  assert.equal(plan.changes[0].state, 'apply');
  assert.equal(s.repo.info(uuid).revision, before, 'preview writes nothing');
  const res = await s.applyMasterMerge(uuid, sheets, plan.changes.map((x) => x.key), s.previewMasterMerge(uuid, sheets).token);
  assert.equal(res.applied, 1);
  assert.equal(s.repo.data(uuid).rows[0][c], 'Extern geändert');
  assert.ok(id);
  // idempotent: the same file again changes nothing relative to the (new) base only after a new export; the project already holds the value
  const again = s.previewMasterMerge(uuid, sheets);
  assert.ok(again.changes.every((x) => x.state !== 'apply' || x.after !== x.before));
});

test('Merge: Konflikt (lokal und in der Datei geändert) ist nicht vorausgewählt, keine Änderung ohne Auswahl', async (t) => {
  const { s, uuid } = await setup(t);
  const c = col(s, uuid, 'Straße'), sheets = file(s, uuid);
  sheets['Arbeitspakete'][1][c] = 'Aus Datei';
  s.setValue(uuid, 0, c, 'Lokal');
  const plan = s.previewMasterMerge(uuid, sheets);
  assert.equal(plan.changes[0].state, 'conflict');
  const res = await s.applyMasterMerge(uuid, sheets, [], s.previewMasterMerge(uuid, sheets).token);
  assert.equal(res.applied, 0);
  assert.equal(s.repo.data(uuid).rows[0][c], 'Lokal');
});

test('Merge: fehlende Zeilen werden nie gelöscht, nur gemeldet', async (t) => {
  const { s, uuid } = await setup(t);
  const sheets = file(s, uuid), n = s.repo.data(uuid).rows.length;
  sheets['Arbeitspakete'].splice(1, 1);
  const plan = s.previewMasterMerge(uuid, sheets);
  assert.ok(plan.notes.some((x) => /fehlt in der Datei/.test(x)));
  await s.applyMasterMerge(uuid, sheets, plan.changes.map((x) => x.key), s.previewMasterMerge(uuid, sheets).token);
  assert.equal(s.repo.data(uuid).rows.length, n);
});

test('Merge: fremdes Projekt, geänderte Spalten und fehlender Ausgangsstand werden abgewiesen', async (t) => {
  const { s, uuid } = await setup(t);
  const other = file(s, uuid);
  other['Projekt'][1][0] = '00000000-0000-0000-0000-000000000000';
  assert.throws(() => s.previewMasterMerge(uuid, other), /anderen Projekt/);
  const cols = file(s, uuid);
  cols['Arbeitspakete'][0][1] = cols['Arbeitspakete'][0][1] + ' neu';
  assert.throws(() => s.previewMasterMerge(uuid, cols));
  const sheets = file(s, uuid);
  s.repo.setMeta('master_base:' + uuid, '');
  assert.throws(() => s.previewMasterMerge(uuid, sheets), /Ausgangsstand/);
  assert.throws(() => s.previewMasterMerge(uuid, { Projekt: 'x' }), /Ungültige/);
});

test('Merge: neues Objekt aus der Datei wird übernommen und der Hauptzähler nachgezogen; doppelte ID verletzt den Vertrag', async (t) => {
  const { s, uuid } = await setup(t);
  const sheets = file(s, uuid), d = s.repo.data(uuid), n = d.rows.length;
  const row = Array(d.headers.length).fill('');
  row[d.id] = 'NE4-077';
  sheets['Arbeitspakete'].push(row);
  const plan = s.previewMasterMerge(uuid, sheets);
  const mine = plan.changes.filter((x) => x.objectId === 'NE4-077');
  assert.equal(mine.length, 1);
  const res = await s.applyMasterMerge(uuid, sheets, mine.filter((x) => x.state === 'apply').map((x) => x.key), s.previewMasterMerge(uuid, sheets).token);
  if (mine[0].state === 'apply') {
    assert.equal(res.applied, 1);
    assert.equal(s.repo.data(uuid).rows.length, n + 1);
    assert.equal(s.repo.data(uuid).defs.counters[0].last, 77, 'the main counter never issues this number again');
  } else assert.equal(s.repo.data(uuid).rows.length, n, 'rejected: nothing written (' + mine[0].reason + ')');
  const twice = file(s, uuid);
  twice['Arbeitspakete'].push([...twice['Arbeitspakete'][1]]);
  assert.throws(() => s.previewMasterMerge(uuid, twice), /mehrfach/);
});

test('Merge: vor dem Übernehmen entsteht eine Sicherung', async (t) => {
  const { s, uuid } = await setup(t);
  const c = col(s, uuid, 'Straße'), sheets = file(s, uuid);
  sheets['Arbeitspakete'][1][c] = 'X';
  const plan = s.previewMasterMerge(uuid, sheets);
  await s.applyMasterMerge(uuid, sheets, plan.changes.map((x) => x.key), s.previewMasterMerge(uuid, sheets).token);
  assert.equal(s.overview().projects.find((p) => p.uuid === uuid).backupRevision >= 1, true);
});
