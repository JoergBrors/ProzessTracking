import { test } from 'node:test';
import assert from 'node:assert/strict';
import { captureOriginal, emptyTracking, forecastOf, milestonesOf } from '../../dist/domain/v2/tracking.js';
import { validateRelations } from '../../dist/domain/v2/relations.js';
import { masterSheets, projectFromMaster } from '../../dist/domain/v2/master.js';
import { validate } from '../../dist/domain/validate.js';

// 2026-03-02 is a Monday. A (3 days) -> B (2 days); C (1 day) runs on its own.
function project(tracking) {
  const rel = { v: 1, blocks: [{ id: 'b1', name: 'Bau' }], blockOf: { A: 'b1', B: 'b1' }, links: [{ from: 'A', to: 'B', type: 'EA', lag: 0 }],
    plan: { start: '2026-03-02', durationCol: 1, dateCol: null, defaultDays: 1, workdays: [1, 2, 3, 4, 5], holidays: [] } };
  if (tracking) rel.tracking = tracking;
  return { version: 1, headers: ['ID', 'Dauer', 'Abnahme'], id: 0, label: 0, steps: [{ col: 2, required: true, deps: [], kind: 'status' }], rows: [['A', '3', ''], ['B', '2', ''], ['C', '1', '']], rel };
}
const row = (data, id) => forecastOf(data).rows.find((r) => r.id === id);

test('without actuals the forecast equals the plan; free and total float differ from zero only off the critical path', () => {
  const data = project();
  assert.deepEqual([row(data, 'B').start, row(data, 'B').end, row(data, 'B').float], ['2026-03-05', '2026-03-06', 0]);
  assert.deepEqual([row(data, 'C').float, row(data, 'C').freeFloat], [4, 4]);
});

test('a late actual start moves the successor, keeps actuals and original, and reports a missed target', () => {
  const t = captureOriginal(project(), { ...emptyTracking('2026-03-09'), entries: { A: { start: '2026-03-04', remaining: 2 }, B: { target: '2026-03-10' } } });
  const data = project(t);
  const a = row(data, 'A'), b = row(data, 'B');
  assert.deepEqual([a.state, a.start, a.end, a.remainingDays], ['läuft', '2026-03-04', '2026-03-10', 2]);
  assert.deepEqual([b.start, b.end, b.originalEnd], ['2026-03-11', '2026-03-12', '2026-03-06']);
  assert.equal(b.variance, 4);
  assert.equal(b.float, -2);
  assert.match(b.notes.join(), /Zieltermin 2026-03-10/);
  assert.deepEqual(captureOriginal(data, { ...t, original: { A: ['2020-01-01', '2020-01-02'] } }).original.A, ['2020-01-01', '2020-01-02']);
});

test('completed objects stay on their actual dates', () => {
  const data = project({ ...emptyTracking('2026-03-09'), entries: { A: { start: '2026-03-02', end: '2026-03-03' } } });
  const a = row(data, 'A');
  assert.deepEqual([a.state, a.end, a.actualDays, a.remainingDays], ['abgeschlossen', '2026-03-03', 2, 0]);
  assert.equal(row(data, 'B').start, '2026-03-09');
});

test('a milestone counts as reached only when its criteria are met', () => {
  const stone = { id: 'MS1', name: 'Übergabe', owner: 'Team', due: '2026-03-20', actual: '2026-03-09', objects: [], blocks: ['b1'], steps: ['Abnahme'] };
  const data = project({ ...emptyTracking('2026-03-09'), milestones: [stone] });
  assert.equal(milestonesOf(data)[0].state, 'Ist gemeldet, Kriterien offen');
  data.rows[0][2] = 'Erledigt'; data.rows[1][2] = 'Erledigt';
  assert.equal(milestonesOf(data)[0].state, 'erreicht');
  stone.criteria = 'Protokoll unterschrieben';
  assert.equal(milestonesOf(data)[0].met, false);
});

test('invalid actuals are rejected', () => {
  const bad = (entries) => () => validateRelations(project({ ...emptyTracking('2026-03-09'), entries }).rel, ['A', 'B', 'C']);
  assert.throws(bad({ A: { end: '2026-03-03' } }), /ohne Ist-Start/);
  assert.throws(bad({ A: { start: '2026-03-10' } }), /nach dem Stichtag/);
  assert.throws(bad({ X: {} }), /gibt es nicht/);
});

test('tracking survives the master workbook roundtrip', () => {
  const tracking = captureOriginal(project(), { ...emptyTracking('2026-03-09'), entries: { A: { start: '2026-03-02', end: '2026-03-04' }, B: { start: '2026-03-05', remaining: 3, target: '2026-03-12' } },
    milestones: [{ id: 'MS1', name: 'Übergabe', owner: 'Team', due: '2026-03-20', baseline: '2026-03-18', objects: ['C'], blocks: ['b1'], steps: ['Abnahme'], criteria: 'Protokoll', approved: true }] });
  const data = validate(project(tracking));
  const back = projectFromMaster(masterSheets(data, { id: 'p', name: 'Test', revision: 1 }));
  assert.deepEqual(back.data.rel.tracking, data.rel.tracking);
});
