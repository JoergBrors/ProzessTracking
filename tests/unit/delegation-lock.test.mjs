// Steps whose predecessor is not done are locked in the delegation workbook, so that an intermediate state can be read back.
import assert from 'node:assert/strict';
import test from 'node:test';
import { waiting } from '../../dist/domain/rules.js';
import { delegationWorkbook } from '../../dist/service/delegate.js';

const data = {
  version: 1, headers: ['ID', 'Name', 'Planung', 'Montage', 'Abnahme'], id: 0, label: 1,
  steps: [
    { col: 2, required: true, deps: [] },
    { col: 3, required: true, deps: [2] },
    { col: 4, required: true, deps: [], gates: [{ source: 3, op: 'done' }] },
  ],
  rows: [],
};

test('Folgeschritte sind gesperrt, bis der Vorgänger erledigt ist', () => {
  const open = ['1', 'a', 'In Bearbeitung', 'Offen', ''];
  assert.deepEqual([2, 3, 4].map((c) => waiting(data, open, c)), [false, true, true]);
  const planned = ['1', 'a', 'Erledigt', 'Offen', ''];
  assert.deepEqual([3, 4].map((c) => waiting(data, planned, c)), [false, true]);
});

test('begonnene Schritte und Felder ohne Schritt bleiben ausfüllbar', () => {
  const inconsistent = ['1', 'a', 'Offen', 'Erledigt', ''];
  assert.equal(waiting(data, inconsistent, 3), false);
  assert.equal(waiting(data, inconsistent, 1), false);
});

test('Delegationsdatei: Auswahlliste und Grau folgen dem Vorgänger; ohne ausfüllbaren Vorgänger gesperrt', () => {
  const book = (modes) => delegationWorkbook({ ...data, rows: [['1', 'a', 'Offen', 'Offen', '']] }, { uuid: 'u', name: 'p' }, [0], modes, '2026-12-07', 'd').file.toString('utf8');
  const unlocked = (file) => [...file.split('<worksheet')[2].matchAll(/<c r="([A-Z]+2)" s="2"/g)].map((m) => m[1]);
  const all = book(['read', 'read', 'write', 'write', 'omit']);
  assert.deepEqual(unlocked(all), ['C2', 'D2']);
  assert.ok(all.includes('<formula1>IF($C2=&quot;Erledigt&quot;,_Listen!'), 'dropdown depends on the predecessor');
  assert.ok(all.includes('<formula>NOT($C2=&quot;Erledigt&quot;)</formula>'), 'grey until then');
  assert.ok(all.includes('name="_Listen"'));
  assert.deepEqual(unlocked(book(['read', 'read', 'read', 'write', 'omit'])), []);
});
