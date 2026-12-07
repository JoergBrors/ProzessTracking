import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { AppService } from '../../dist/service/app-service.js';
import { masterFileName, publishMaster } from '../../dist/service/master-export.js';
import { workbook } from '../../dist/service/xlsx.js';
import { tempDir } from './helpers.mjs';

const small = () => workbook([{ name: 'A', rows: [['x'], ['1']] }]);
const setup = (t) => { const s = new AppService(tempDir(), 30); t.after(() => { try { s.close(); } catch { /* closed */ } }); s.masterRetryMs = 5; return s; };
const wait = async (cond, ms = 4000) => { const end = Date.now() + ms; while (Date.now() < end) { if (cond()) return; await new Promise((r) => setTimeout(r, 20)); } throw new Error('Zeitüberschreitung'); };

test('Dateiname: stabil, ohne verbotene Zeichen, mit Projektkennung', () => {
  assert.equal(masterFileName('A/B: "C"?', '12345678-aaaa'), 'A_B_ _C__ [12345678].master.xlsx');
  assert.equal(masterFileName('', 'abcdef12-1'), 'Projekt [abcdef12].master.xlsx');
  assert.equal(masterFileName('x', 'abcdef12-1'), masterFileName('x', 'abcdef12-1'));
});

test('publishMaster: beschädigte Datei wird nie veröffentlicht, die alte bleibt', async () => {
  const dir = tempDir();
  await publishMaster(small(), dir, 'm.xlsx');
  const before = readFileSync(join(dir, 'm.xlsx'));
  const broken = Buffer.from(small()); broken[broken.indexOf('<sheetData>') + 3] ^= 0x01; // damage inside a stored part
  await assert.rejects(() => publishMaster(broken, dir, 'm.xlsx'));
  await assert.rejects(() => publishMaster(Buffer.from('kein zip'), dir, 'm.xlsx'));
  assert.deepEqual(readFileSync(join(dir, 'm.xlsx')), before, 'last valid file untouched');
  assert.deepEqual(readdirSync(dir), ['m.xlsx'], 'no temporary files left');
});

test('publishMaster: gesperrte Datei wird wiederholt, danach gemeldet; Unterbrechung lässt die alte Datei', async () => {
  const dir = tempDir();
  await publishMaster(small(), dir, 'm.xlsx');
  const old = readFileSync(join(dir, 'm.xlsx'));
  let tries = 0;
  const locked = (point) => { if (point === 'before-replace' && ++tries < 3) throw Object.assign(new Error('locked'), { code: 'EBUSY' }); };
  assert.equal(await publishMaster(workbook([{ name: 'B', rows: [['y']] }]), dir, 'm.xlsx', { delayMs: 1, fault: locked }), 3, 'two locked attempts, third succeeds');
  assert.notDeepEqual(readFileSync(join(dir, 'm.xlsx')), old);
  const kept = readFileSync(join(dir, 'm.xlsx'));
  await assert.rejects(() => publishMaster(small(), dir, 'm.xlsx', { attempts: 2, delayMs: 1, fault: (p) => { if (p === 'before-replace') throw Object.assign(new Error('x'), { code: 'EPERM' }); } }));
  await assert.rejects(() => publishMaster(small(), dir, 'm.xlsx', { fault: (p) => { if (p === 'after-write') throw Object.assign(new Error('Disk full'), { code: 'ENOSPC' }); } }));
  assert.deepEqual(readFileSync(join(dir, 'm.xlsx')), kept);
  assert.deepEqual(readdirSync(dir), ['m.xlsx']);
});

test('automatischer Master-Export: nach Änderungen verzögert geschrieben, Revision konsistent, Status sichtbar', async (t) => {
  const service = setup(t), root = join(tempDir(), 'sync');
  const uuid = service.createExample('b');
  assert.equal(service.masterState(uuid).enabled, false);
  await assert.rejects(() => service.exportMasterNow(), /Zielordner/);
  await service.setMasterRoot(root);
  const first = service.masterState(uuid);
  assert.equal(first.current, true);
  assert.match(first.text, /Synchronisierung nicht prüfbar/);
  assert.ok(existsSync(join(root, first.file)));
  const rev = service.repo.info(uuid).revision;
  service.setValue(uuid, 0, 2, 'Geändert');
  assert.equal(service.masterState(uuid).current, false, 'changed, file not yet current');
  await wait(() => service.masterState(uuid).current);
  assert.equal(service.repo.meta('master_rev:' + uuid), String(rev + 1), 'the file belongs to exactly the saved revision');
  // the file is a complete master workbook that restores the project by itself
  const bytes = readFileSync(join(root, first.file)).toString('utf8');
  for (const part of ['Arbeitspakete', 'Felddefinitionen', 'Nummernkreise', 'Eingabelayout', 'Geändert']) assert.ok(bytes.includes(part), part);
  assert.deepEqual(readdirSync(root), [first.file], 'one stable file per project, no leftovers');
});

test('automatischer Master-Export: Fehler bleibt sichtbar, alte Datei bleibt, Wiederholung bei flush', async (t) => {
  const service = setup(t), root = join(tempDir(), 'sync');
  const uuid = service.createExample('b');
  await service.setMasterRoot(root);
  const file = join(root, service.masterState(uuid).file), good = readFileSync(file);
  service.masterFault = (p) => { if (p === 'before-replace') throw Object.assign(new Error('gesperrt'), { code: 'EBUSY' }); };
  service.setValue(uuid, 0, 2, 'Neu');
  await assert.rejects(() => service.exportMaster(uuid));
  const state = service.masterState(uuid);
  assert.equal(state.current, false);
  assert.match(state.text, /^⚠ Excel-Stand nicht aktuell/);
  assert.deepEqual(readFileSync(file), good, 'the last valid file stays');
  service.masterFault = undefined;
  await service.flush();
  assert.equal(service.masterState(uuid).current, true);
  assert.equal(service.masterState(uuid).error, null);
  assert.notDeepEqual(readFileSync(file), good);
});

test('automatischer Master-Export: Umbenennen behält eine Datei je Projekt, Datenverzeichnis als Ziel abgewiesen', async (t) => {
  const dir = tempDir();
  const service = new AppService(dir, 30); t.after(() => { try { service.close(); } catch { /* closed */ } });
  const uuid = service.createExample('b');
  await assert.rejects(() => service.setMasterRoot(dir), /nicht zulässig/);
  await assert.rejects(() => service.setMasterRoot(join(dir, 'unterordner')), /nicht zulässig/);
  const root = join(tempDir(), 'sync');
  await service.setMasterRoot(root);
  const before = service.masterState(uuid).file;
  service.rename(uuid, 'Anderer Name');
  await service.exportMasterNow(uuid);
  const after = service.masterState(uuid).file;
  assert.equal(after, before, 'the file name stays stable when the project is renamed (review CR-03)');
  assert.deepEqual(readdirSync(root), [after]);
  await service.setMasterRoot(null);
  assert.equal(service.masterState(uuid).enabled, false);
  assert.ok(existsSync(join(root, after)), 'switching off never deletes the user\'s files');
});
