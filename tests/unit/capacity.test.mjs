import { test } from 'node:test';
import assert from 'node:assert/strict';
import { capacityOf, isoWeek } from '../../dist/domain/v2/capacity.js';
import { costsOf } from '../../dist/domain/v2/management.js';
import { masterSheets, projectFromMaster } from '../../dist/domain/v2/master.js';
import { checkMaster } from '../../dist/domain/v2/contract.js';
import { validate } from '../../dist/domain/validate.js';

// 2026-03-02 is a Monday; object A takes five working days.
const data = () => validate({ version: 1, headers: ['ID', 'Dauer', 'Abnahme'], id: 0, label: 0, steps: [{ col: 2, required: true, deps: [], kind: 'status' }], rows: [['A', '5', '']], rel: {
  v: 1, links: [], blocks: [{ id: 'b1', name: 'Bau' }, { id: 'b2', name: 'Innen', parent: 'b1' }], blockOf: { A: 'b2' },
  plan: { start: '2026-03-02', durationCol: 1, dateCol: null, defaultDays: 1, workdays: [1, 2, 3, 4, 5], holidays: [] },
  mgmt: { resources: [{ id: 'R1', name: 'Kim', capacity: 100, rate: 50, perDay: 4, days: '1;2;3;4;5' }],
    assignments: [{ object: 'A', resource: 'R1', hours: 30, actual: 6 }], absences: [{ resource: 'R1', from: '2026-03-06', to: '2026-03-06', reason: 'Urlaub' }],
    budget: [{ id: 'B1', name: 'Material', planned: 1000, actual: 300, committed: 200, kind: 'Material', object: 'A', baseline: 900 }, { id: 'B2', name: 'Büro', planned: 100, actual: 150 }] },
} });

test('remaining effort is spread over the available forecast days; absences reduce capacity', () => {
  assert.deepEqual(capacityOf(data(), 'Woche').rows, [{ resource: 'Kim', period: '2026-W10', demand: 24, capacity: 16, over: true, overDays: 4 }]);
  assert.equal(capacityOf(data(), 'Tag').rows.length, 4);
  assert.equal(isoWeek('2027-01-01'), '2026-W53');
});

test('costs add up per project, block (with sub-blocks) and object', () => {
  const [project, bau] = costsOf(data());
  assert.deepEqual([project.planned, project.actual, project.committed, project.remaining, project.staffActual + project.staffRemaining, project.expected, project.variance], [1100, 450, 200, 1700, 1500, 2650, -1550]);
  assert.deepEqual([bau.scope, bau.planned, bau.baseline, bau.material, bau.expected], ['Themenblock Bau', 1000, 900, 1000, 2500]);
});

test('capacity and cost data survive the master workbook; files without the new columns stay valid', () => {
  const d = data(), sheets = masterSheets(d, { id: 'p', name: 'T', revision: 1 });
  assert.deepEqual(projectFromMaster(sheets).data.rel.mgmt, d.rel.mgmt);
  const old = { ...sheets, 'Budget': sheets['Budget'].map((r) => r.slice(0, 4)), 'Zuordnung': sheets['Zuordnung'].map((r) => r.slice(0, 3)) };
  assert.deepEqual(checkMaster(old).filter((f) => f.severity === 'error'), []);
});
