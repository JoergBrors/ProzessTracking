// Regression tests of the review findings CR-06 to CR-13 (docs/v2/32-code-review.md).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { forecastOf, emptyTracking, keepBaselines } from '../../dist/domain/v2/tracking.js';
import { validate } from '../../dist/domain/validate.js';
import { budgetOf, costsOf } from '../../dist/domain/v2/management.js';
import { capacityOf } from '../../dist/domain/v2/capacity.js';
import { flowOf } from '../../dist/domain/v2/flow.js';
import { isOverdue } from '../../dist/domain/v2/delegations.js';
import { delegationWorkbook } from '../../dist/service/delegate.js';

const plan = { start: '2026-03-02', durationCol: 1, dateCol: 3, defaultDays: 1, workdays: [1, 2, 3, 4, 5], holidays: [] };
const project = (rel = {}, rows = [['A', '2', '', ''], ['B', '2', '', '']]) => ({ version: 1, headers: ['ID', 'Dauer', 'Abnahme', 'Termin'], id: 0, label: 0,
  steps: [{ col: 2, required: true, deps: [], kind: 'status' }], rows, rel: { v: 1, blocks: [{ id: 'b1', name: 'x' }, { id: 'b2', name: 'y' }], blockOf: { A: 'b1' }, links: [], plan, ...rel } });
const row = (data, id) => forecastOf(data).rows.find((r) => r.id === id);

test('CR-06: the earliest start of an object also holds when it has a predecessor', () => {
  const data = project({ links: [{ from: 'A', to: 'B', type: 'EA', lag: 0 }], tracking: emptyTracking('2026-03-02') }, [['A', '2', '', ''], ['B', '2', '', '2026-03-16']]);
  assert.equal(row(data, 'B').start, '2026-03-16');
});

test('CR-06: a fixed milestone date stays a target in the forecast', () => {
  const data = project({ links: [{ from: 'A', to: 'B', type: 'EA', lag: 0 }], tracking: emptyTracking('2026-03-09') }, [['A', '2', '', ''], ['B', '0', '', '2026-03-05']]);
  assert.match(row(data, 'B').notes.join(), /2026-03-05/);
  assert.ok(row(data, 'B').float < 0);
});

for (const [type, entry] of [['EA', { start: '2026-03-02' }], ['AA', { start: '2026-03-02' }], ['EE', { start: '2026-03-02', end: '2026-03-02' }], ['AE', { start: '2026-03-02', end: '2026-03-02' }]]) {
  test(`CR-07: actual dates that break a ${type} link are reported and not moved`, () => {
    const data = project({ links: [{ from: 'A', to: 'B', type, lag: type === 'AA' || type === 'AE' ? 3 : 0 }], tracking: { ...emptyTracking('2026-03-09'), entries: { A: { start: '2026-03-03', end: '2026-03-06' }, B: entry } } });
    assert.equal(row(data, 'B').actualStart, '2026-03-02');
    assert.match(row(data, 'B').notes.join(), /Abhängigkeit/);
  });
}

test('CR-08: milestone attributes are validated', () => {
  const stone = (extra) => () => validate(project({ tracking: { ...emptyTracking('2026-03-09'), milestones: [{ id: 'M', name: 'n', owner: '', due: '2026-04-01', objects: [], blocks: [], steps: [], ...extra }] } }));
  assert.doesNotThrow(stone({ steps: ['Abnahme'] }));
  assert.throws(stone({ steps: ['Termin'] }), /Prozessschritt/);
  assert.throws(stone({ approved: 'nein' }), /Bestätigung/);
  assert.throws(stone({ actual: '2026-03-10' }), /Stichtag/);
});

test('CR-08: a changed baseline keeps the former one; the original plan cannot be rewritten', () => {
  const before = { ...emptyTracking('2026-03-09'), original: { A: ['2026-03-02', '2026-03-03'] }, milestones: [{ id: 'M', baseline: '2026-04-01' }] };
  const after = keepBaselines(before, { ...emptyTracking('2026-03-10'), original: { A: ['2030-01-01', '2030-01-02'] }, milestones: [{ id: 'M', baseline: '2026-05-01' }] }, '2026-03-10');
  assert.deepEqual(after.original.A, ['2026-03-02', '2026-03-03']);
  assert.deepEqual(after.milestones[0].revisions, [{ baseline: '2026-04-01', replaced: '2026-03-10' }]);
});

const money = { resources: [{ id: 'R', name: 'Kim', capacity: 0, rate: 10, perDay: 4 }], assignments: [{ object: 'A', resource: 'R', hours: 20, actual: 5 }],
  budget: [{ id: 'B', name: 'Material', planned: 100, actual: 40 }] };

test('CR-09: overview and levels come from one calculation', () => {
  const data = project({ mgmt: money });
  const total = costsOf(data)[0];
  assert.deepEqual([total.planned, total.staffPlan, total.staffActual, total.actual, total.expected, total.variance], [100, 200, 50, 40, 300, -200]);
  assert.deepEqual(budgetOf(data), total);
});

test('CR-09: unknown and contradicting block references are rejected', () => {
  const line = (extra) => () => validate(project({ mgmt: { budget: [{ id: 'B', name: 'x', planned: 1, actual: 0, ...extra }] } }));
  assert.throws(line({ block: 'nix' }), /Themenblock/);
  assert.throws(line({ object: 'A', block: 'b2' }), /Themenblock/);
});

test('CR-10: an overloaded day stays visible per week; effort that cannot be placed is reported', () => {
  const data = project({ mgmt: { resources: money.resources, assignments: [{ object: 'A', resource: 'R', hours: 10 }, { object: 'B', resource: 'R', hours: 4 }] },
    tracking: { ...emptyTracking('2026-03-02'), entries: { B: { start: '2026-03-02', end: '2026-03-02' } } } }, [['A', '2', '', ''], ['B', '2', '', '']]);
  const week = capacityOf(data, 'Woche');
  assert.deepEqual([week.rows[0].over, week.rows[0].overDays], [true, 2]);
  assert.match(week.problems.join(), /B.*abgeschlossen.*4/);
});

test('CR-11: column kinds are configured, not guessed from names; reopening is counted', () => {
  const data = { headers: ['ID', 'S'], rel: { agile: { board: { statusCol: 1, columns: [{ name: 'Neu', kind: 'wartend' }, { name: 'Warten auf Test', kind: 'aktiv' }, { name: 'Halt', kind: 'blockiert' }, { name: 'Ende', done: true }] } } } };
  const move = (before, after, day) => ({ field: 'S', object: 'A', before, after, at: `2026-03-${day}T00:00:00.000Z` });
  const [a] = flowOf(data, [move('Neu', 'Warten auf Test', '02'), move('Warten auf Test', 'Halt', '03'), move('Halt', 'Ende', '04'), move('Ende', 'Warten auf Test', '05'), move('Warten auf Test', 'Ende', '09')], '2026-03-10T00:00:00.000Z').rows;
  assert.deepEqual([a.blockedDays, a.reopened, a.cycleDays], [1, 1, 7]);
});

test('CR-12: impossible dates are not rolled over and spaces are ignored in Excel rules', () => {
  const data = { version: 1, headers: ['ID', 'Von', 'Bis', 'S'], id: 0, label: 0, rows: [['1', '', '', 'Offen']], steps: [{ col: 3, required: true, deps: [], gates: [{ source: 1, op: 'dateOrder', compare: 2 }] }] };
  const file = delegationWorkbook(data, { uuid: 'u', name: 'p' }, [0], ['read', 'write', 'write', 'write'], '2026-12-07', 'd').file.toString('utf8');
  assert.match(file, /DAY\(DATE\(/);
  assert.match(file, /TRIM\(\$B2\)/);
});

test('CR-13: a partly processed return does not end the deadline', () => {
  const issued = { id: 'd', state: 'issued', due: '2026-03-01', objects: ['A'], columns: [], values: [], returned: ['A'] };
  assert.equal(isOverdue(issued, '2026-03-02', 0), true);
  assert.equal(isOverdue(issued, '2026-03-02', 1), false);
  assert.equal(isOverdue({ ...issued, status: 'closed' }, '2026-03-02', 0), false);
});
