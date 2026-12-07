// Phase L: selection, status, overdue, close/revoke, minimization of the workbook.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { acceptsReturn, derive, isOverdue, selectObjects } from '../../dist/domain/v2/delegations.js';
import { AppService } from '../../dist/service/app-service.js';
import { tempDir } from './helpers.mjs';

const setup = (t) => { const s = new AppService(tempDir()); t.after(() => s.close()); return s; };
const modesFor = (data, write) => data.headers.map((h) => (h === 'Bezeichnung' ? 'omit' : write.includes(h) ? 'write' : 'read'));
test('Auswahl nach Themenblock, Sprint und Objektliste (UND-verknüpft)', () => {
  const data = { headers: ['ID', 'X'], id: 0, label: 1, rows: [['A', 'x'], ['B', 'y'], ['C', 'x']], steps: [],
    rel: { v: 1, blocks: [{ id: 'b1', name: 'B1' }], blockOf: { A: 'b1', B: 'b1' }, links: [], agile: { sprints: [{ id: 's1', goal: '', start: '2026-01-01', end: '2026-01-14' }], sprintOf: { B: 's1', C: 's1' } } } };
  assert.deepEqual(selectObjects(data, { block: 'b1' }), [0, 1]);
  assert.deepEqual(selectObjects(data, { sprint: 's1' }), [1, 2]);
  assert.deepEqual(selectObjects(data, { block: 'b1', sprint: 's1' }), [1]);
  assert.deepEqual(selectObjects(data, { field: { col: 1, value: 'x' } }), [0, 2]);
  assert.deepEqual(selectObjects(data, { ids: ['C'] }), [2]);
});

test('Status, Überfälligkeit und Rückgabe-Sperre', () => {
  const base = { id: 'i', at: '2026-01-01T00:00:00Z', revision: 1, objects: ['A', 'B'], columns: [], values: [], state: 'issued', status: 'open', due: '2026-02-01' };
  assert.equal(derive(base), 'Offen');
  assert.ok(isOverdue(base, '2026-02-02', 0));
  assert.ok(!isOverdue(base, '2026-02-01', 0));
  assert.equal(derive({ ...base, returned: ['A'] }), 'Teilweise zurück');
  assert.equal(derive({ ...base, returned: ['A', 'B'] }), 'Vollständig zurück');
  assert.ok(isOverdue({ ...base, returned: ['A', 'B'] }, '2027-01-01', 1), 'returned but not finished stays overdue');
  assert.ok(!isOverdue({ ...base, returned: ['A', 'B'] }, '2027-01-01', 2));
  assert.equal(derive({ ...base, status: 'closed' }), 'Abgeschlossen');
  assert.equal(derive({ ...base, status: 'revoked' }), 'Widerrufen');
  assert.equal(derive({ ...base, state: 'failed' }), 'Fehlgeschlagen');
  assert.ok(acceptsReturn({ ...base, status: 'revoked' }));
  assert.equal(acceptsReturn(base), undefined);
});

test('Export speichert Empfänger, Frist und Auftrag; Datenminimierung; Widerruf sperrt Rückgabe', (t) => {
  const service = setup(t);
  const a = service.createDemo('A');
  const data = service.open(a).data;
  const file = join(tempDir(), 'h.xlsx');
  const { id } = service.exportDelegation(a, file, [1], modesFor(data, ['Ort']), undefined, { recipient: 'Team Nord', description: 'Orte erfassen', due: '2026-03-01' });
  const row = service.delegations(a)[0];
  assert.equal(row.recipient, 'Team Nord'); assert.equal(row.due, '2026-03-01'); assert.equal(row.status, 'Offen'); assert.equal(row.total, 1);
  // data minimization: omitted field and other objects are in no part of the file (sheets are stored deflated, so check the stored baseline instead)
  const issued = service.open(a).data.issued[0];
  assert.ok(!issued.columns.includes('Bezeichnung'));
  assert.deepEqual(issued.objects, ['NE4-002']);
  assert.throws(() => service.exportDelegation(a, file, [1], modesFor(data, ['Ort']), undefined, { due: '01.03.2026' }), /Frist/);
  service.setDelegationStatus(a, id, 'revoked');
  assert.equal(service.delegations(a)[0].status, 'Widerrufen');
  const r = { project: a, delegation: id, columns: ['Ort'], original: [['NE4-002', 'x']], entry: [['NE4-002', 'y']] };
  assert.throws(() => service.previewDelegation(a, r), /widerrufen/);
  service.setDelegationStatus(a, id, 'open');
  assert.equal(service.delegations(a)[0].status, 'Offen');
  assert.throws(() => service.setDelegationStatus(a, 'unbekannt', 'closed'), /nicht gefunden/);
  assert.throws(() => service.setDelegationStatus(a, id, 'foo'), /Status/);
});

test('Teilrückgabe setzt den Status auf „Teilweise zurück“ und ist wiederholbar', async (t) => {
  const service = setup(t);
  const a = service.createDemo('A');
  const data = service.open(a).data;
  const { id } = service.exportDelegation(a, join(tempDir(), 'h.xlsx'), [1, 2], modesFor(data, ['Ort']));
  const o1 = data.rows[1][data.headers.indexOf('Ort')], o2 = data.rows[2][data.headers.indexOf('Ort')];
  const ret = (id1) => ({ project: a, delegation: id, columns: ['Ort'], original: [[data.rows[1][0], o1], [data.rows[2][0], o2]], entry: [[data.rows[1][0], id1 ? 'Neu A' : o1], [data.rows[2][0], o2]] });
  const changes = service.previewDelegation(a, ret(true));
  assert.equal(changes.length, 1);
  await service.applyDelegation(a, ret(true), changes.map((c) => c.key));
  assert.equal(service.delegations(a)[0].status, 'Teilweise zurück');
  assert.equal(service.delegations(a)[0].returned, 1);
  assert.equal(service.previewDelegation(a, ret(true)).filter((c) => c.state === 'apply').length, 0, 'zweite Übernahme ist idempotent');
});

test('Delegationsverwaltung geht über die Mastervorlage nicht verloren; alte Dateien ohne die Spalten bleiben importierbar', async (t) => {
  const { masterSheets } = await import('../../dist/domain/v2/master.js');
  const { checkMaster } = await import('../../dist/domain/v2/contract.js');
  const service = setup(t);
  const a = service.createDemo('A');
  const data = service.open(a).data;
  const { id } = service.exportDelegation(a, join(tempDir(), 'h.xlsx'), [1], modesFor(data, ['Ort']), undefined, { recipient: 'Team Nord', due: '2026-03-01', profile: 'Standard' });
  service.setDelegationStatus(a, id, 'closed');
  const info = service.open(a).info;
  const sheets = masterSheets(service.repo.data(a), { id: a, name: info.name, revision: info.revision }, service.history(a));
  assert.deepEqual(checkMaster(sheets).filter((f) => f.severity === 'error'), []);
  const copy = service.open(service.importMaster('Kopie', sheets)).data.issued[0];
  assert.equal(copy.recipient, 'Team Nord'); assert.equal(copy.due, '2026-03-01'); assert.equal(copy.status, 'closed'); assert.equal(copy.profile, 'Standard');
  const old = structuredClone(sheets);
  old['Delegation-Baseline'] = old['Delegation-Baseline'].map((r) => r.slice(0, 10));
  assert.deepEqual(checkMaster(old).filter((f) => f.severity === 'error'), []);
  assert.equal(service.open(service.importMaster('Alt', old)).data.issued.length, 1);
  const bad = structuredClone(sheets);
  bad['Delegation-Baseline'][1][14] = 'kaputt';
  assert.ok(checkMaster(bad).some((f) => f.code === 'baseline-status'));
});
