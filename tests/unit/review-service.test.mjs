// CR-11 and CR-13 through the service: status events are durable, set-back values are conflicts, reservations can be closed.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { AppService } from '../../dist/service/app-service.js';
import { tempDir } from './helpers.mjs';

test('CR-11: every write of the board status is recorded and a later save cannot drop the events', (t) => {
  const service = new AppService(tempDir()); t.after(() => service.close());
  const id = service.createExample('b'), rev = () => service.repo.info(id).revision;
  const data = service.open(id).data, col = data.headers.indexOf('Straße');
  const rel = { v: 1, blocks: [], blockOf: {}, links: [], agile: { sprints: [], sprintOf: {}, board: { statusCol: col, columns: [{ name: 'Neu' }, { name: 'Fertig', done: true }] } } };
  service.setRelations(id, rev(), rel);
  service.setValue(id, 0, col, 'Fertig');
  service.setRelations(id, rev(), rel); // an older copy of the settings without the events
  const log = service.open(id).data.rel.statusLog;
  assert.equal(log.length, 1);
  assert.equal(log[0].after, 'Fertig');
});

test('CR-13: a value set back to a replaced one is a conflict', async (t) => {
  const dir = tempDir(), service = new AppService(dir); t.after(() => service.close());
  const id = service.createExample('b'), data = service.open(id).data, col = data.headers.indexOf('Straße');
  const handed = service.exportDelegation(id, join(dir, 'd.xlsx'), [1], data.headers.map((_, c) => (c === col ? 'write' : 'read')));
  const object = data.rows[1][data.id], original = data.rows[1][col];
  const back = (value) => ({ project: id, delegation: handed.id, columns: ['Straße'], original: [], entry: [[object, value]] });
  await service.applyDelegation(id, back('Neu'), service.previewDelegation(id, back('Neu')).map((c) => c.key));
  assert.equal(service.previewDelegation(id, back(original))[0].state, 'conflict');
});
