// Change history (phase J): recorded for value changes, new objects, delegation and master merges; part of the master workbook; restored on import.
import assert from 'node:assert/strict';
import { join } from 'node:path';
import test from 'node:test';
import { checkMaster } from '../../dist/domain/v2/contract.js';
import { append, entry, historyFromRows, HISTORY_LIMIT, parseHistory } from '../../dist/domain/v2/history.js';
import { masterSheets } from '../../dist/domain/v2/master.js';
import { AppService } from '../../dist/service/app-service.js';
import { tempDir } from './helpers.mjs';

const setup = (t) => { const s = new AppService(tempDir(), 30); t.after(() => { try { s.close(); } catch { /* closed */ } }); return s; };

test('Historie: Wertänderung und neues Objekt werden aufgezeichnet, unveränderte Eingabe nicht', (t) => {
  const s = setup(t), uuid = s.createExample('b');
  const d = s.repo.data(uuid), c = d.headers.indexOf('Straße');
  assert.deepEqual(s.history(uuid), []);
  s.setValue(uuid, 0, c, d.rows[0][c]); // same value: no entry
  assert.equal(s.history(uuid).length, 0);
  s.setValue(uuid, 0, c, 'Neue Straße');
  s.addObject(uuid, s.repo.info(uuid).revision, '', 'Zusatz');
  const h = s.history(uuid);
  assert.equal(h.length, 2);
  assert.deepEqual([h[0].event, h[0].object, h[0].field, h[0].before, h[0].after], ['Wert geändert', d.rows[0][d.id], 'Straße', d.rows[0][c], 'Neue Straße']);
  assert.equal(h[1].event, 'Objekt angelegt');
  assert.ok(h[0].revision < h[1].revision);
});

test('Historie: Grenze, strenges Lesen, Blattform', () => {
  const many = Array.from({ length: HISTORY_LIMIT + 5 }, (_, i) => entry(i, 'e', 'o'));
  const cut = append([], many);
  assert.equal(cut.length, HISTORY_LIMIT);
  assert.equal(cut[0].revision, 5, 'oldest dropped');
  assert.deepEqual(parseHistory([{ revision: 'x' }, null, 'a', entry(1, 'e', 'o')]).length, 1, 'malformed entries dropped, never repaired');
  assert.equal(entry(1, 'e', 'o', 'f', 'x'.repeat(900)).before.length, 900, 'values are stored completely');
  assert.deepEqual(historyFromRows([['3', 'Wert geändert', 'A-1'], ['', '', '']]).length, 1, 'old three-column files import, empty rows ignored');
});

test('Historie: im Master-Blatt, vertragsgültig, nach Import wiederhergestellt; ältere Datei ohne Zusatzspalten bleibt gültig', async (t) => {
  const s = setup(t), uuid = s.createExample('b');
  const c = s.repo.data(uuid).headers.indexOf('Straße');
  s.setValue(uuid, 1, c, 'Geändert; mit "Sonderzeichen" = 1');
  const info = s.repo.info(uuid);
  const sheets = masterSheets(s.repo.data(uuid), { id: uuid, name: info.name, revision: info.revision }, s.history(uuid));
  assert.equal(sheets['Historie'][0].length, 7);
  assert.equal(sheets['Historie'].length, 2);
  assert.deepEqual(checkMaster(sheets).filter((f) => f.severity === 'error' && f.code !== 'counter-behind'), []);
  const copy = s.importMaster('Kopie', sheets);
  // the workbook is no trusted source: the mark "stored completely" does not come back from it
  assert.deepEqual(s.history(copy), s.history(uuid).map(({ full: _full, local: _local, id: _id, objectId: _object, fieldId: _field, ...e }) => e), 'history restored from the workbook alone');
  const old = structuredClone(sheets);
  old['Historie'] = old['Historie'].map((r) => r.slice(0, 3));
  assert.deepEqual(checkMaster(old).filter((f) => f.severity === 'error' && f.code !== 'counter-behind'), [], 'older three-column sheet stays valid');
  assert.equal(s.history(s.importMaster('Alt', old)).length, 1);
});

test('Historie: Delegations- und Master-Übernahme werden mit Vorher/Nachher aufgezeichnet', async (t) => {
  const s = setup(t), uuid = s.createExample('b');
  await s.setMasterRoot(join(tempDir(), 'sync'));
  const d = s.repo.data(uuid), c = d.headers.indexOf('Straße'), info = s.repo.info(uuid);
  const sheets = structuredClone(masterSheets(d, { id: uuid, name: info.name, revision: info.revision }, s.history(uuid)));
  sheets['Arbeitspakete'][1][c] = 'Aus Excel';
  const plan = s.previewMasterMerge(uuid, sheets);
  await s.applyMasterMerge(uuid, sheets, plan.changes.map((x) => x.key), s.previewMasterMerge(uuid, sheets).token);
  const h = s.history(uuid);
  assert.equal(h.length, 1);
  assert.deepEqual([h[0].event, h[0].after, h[0].before], ['Master-Excel übernommen', 'Aus Excel', d.rows[0][c]]);
});

test('Historie: Löschen des Projekts entfernt auch die Historie', async (t) => {
  const s = setup(t), uuid = s.createExample('b');
  s.setValue(uuid, 0, s.repo.data(uuid).headers.indexOf('Straße'), 'X');
  assert.ok(s.repo.meta('hist:' + uuid));
  await s.remove(uuid);
  assert.equal(s.repo.meta('hist:' + uuid), null);
});

test('Stammdaten: Art je Liste wird gespeichert, geprüft, in „Listen“ exportiert und importiert', (t) => {
  const s = setup(t), uuid = s.createExample('b');
  const defs = s.repo.data(uuid).defs;
  assert.ok(defs.lists.length >= 1);
  assert.throws(() => s.setDefinitions(uuid, s.repo.info(uuid).revision, { ...defs, lists: defs.lists.map((l, i) => (i ? l : { ...l, kind: 'Unsinn' })) }), /Stammdatenart/);
  s.setDefinitions(uuid, s.repo.info(uuid).revision, { ...defs, lists: defs.lists.map((l, i) => (i ? l : { ...l, kind: 'Team' })) });
  const info = s.repo.info(uuid);
  const sheets = masterSheets(s.repo.data(uuid), { id: uuid, name: info.name, revision: info.revision });
  assert.deepEqual(sheets['Listen'][0], ['Listen-ID', 'Name', 'Art']);
  assert.equal(sheets['Listen'][1][2], 'Team');
  assert.deepEqual(checkMaster(sheets).filter((f) => f.severity === 'error' && f.code !== 'counter-behind'), []);
  assert.equal(s.repo.data(s.importMaster('K', sheets)).defs.lists[0].kind, 'Team');
  const old = structuredClone(sheets); old['Listen'] = old['Listen'].map((r) => r.slice(0, 2));
  assert.deepEqual(checkMaster(old).filter((f) => f.severity === 'error' && f.code !== 'counter-behind'), [], 'older two-column sheet stays valid');
});
