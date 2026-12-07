import { test } from 'node:test';
import assert from 'node:assert/strict';
import { flowOf } from '../../dist/domain/v2/flow.js';
import { overlapping } from '../../dist/domain/v2/delegations.js';

const data = { headers: ['ID', 'Status'], rel: { agile: { board: { statusCol: 1, columns: [{ name: 'Offen' }, { name: 'Arbeit' }, { name: 'Blockiert', kind: 'blockiert' }, { name: 'Fertig', done: true }] } } } };
const move = (object, before, after, day) => ({ revision: 1, event: 'Wert geändert', field: 'Status', object, before, after, at: `2026-03-${day}T00:00:00.000Z` });

test('flow figures come from recorded status changes only', () => {
  const f = flowOf(data, [move('A', 'Offen', 'Arbeit', '02'), move('A', 'Arbeit', 'Blockiert', '03'), move('A', 'Blockiert', 'Arbeit', '05'), move('A', 'Arbeit', 'Fertig', '06'), move('B', 'Offen', 'Arbeit', '04')], '2026-03-10T00:00:00.000Z');
  const [a, b] = f.rows;
  assert.deepEqual([a.cycleDays, a.leadDays, a.blockedDays, a.ageDays], [4, 4, 2, null]);
  assert.deepEqual([b.cycleDays, b.ageDays], [null, 6]);
  assert.deepEqual(f.throughput, [['2026-W10', 1]]);
  assert.deepEqual(flowOf(data, [], '2026-03-10T00:00:00.000Z').rows, []);
});

test('overlapping write areas of open delegations are found', () => {
  const issued = [{ id: 'd1', recipient: 'Nord', objects: ['A', 'B'], columns: ['Status'], state: 'issued' }, { id: 'd2', objects: ['A'], columns: ['Status'], state: 'issued', status: 'closed' }];
  assert.deepEqual(overlapping({ issued }, ['B', 'C'], ['Status', 'Name']), [{ id: 'd1', recipient: 'Nord', objects: ['B'], fields: ['Status'] }]);
  assert.deepEqual(overlapping({ issued }, ['C'], ['Status']), []);
});
