import { test } from 'node:test';
import assert from 'node:assert/strict';
import { masterSheets, projectFromMaster } from '../../dist/domain/v2/master.js';
import { checkMaster } from '../../dist/domain/v2/contract.js';
import { columnTypes } from '../../dist/domain/v2/results.js';
import { validate } from '../../dist/domain/validate.js';

test('result tables are written, typed and ignored on import', () => {
  const data = validate({ version: 1, headers: ['ID', 'Dauer', 'S'], id: 0, label: 0, steps: [{ col: 2, required: true, deps: [] }], rows: [['A', '2', '']], rel: { v: 1, blocks: [], blockOf: {}, links: [],
    plan: { start: '2026-03-02', durationCol: 1, dateCol: null, defaultDays: 1, workdays: [1, 2, 3, 4, 5], holidays: [] },
    mgmt: { resources: [{ id: 'R', name: 'Kim', capacity: 8, rate: 10, perDay: 4 }], assignments: [{ object: 'A', resource: 'R', hours: 8 }] } } });
  const sheets = masterSheets(data, { id: 'p', name: 'T', revision: 1 });
  for (const name of ['Ergebnis Termine', 'Ergebnis Kapazität', 'Ergebnis Kosten']) assert.ok(sheets[name]?.length > 1, name);
  assert.deepEqual(checkMaster(sheets).filter((f) => f.severity === 'error'), []);
  const types = columnTypes('Ergebnis Termine', sheets['Ergebnis Termine'][0]);
  assert.deepEqual([types[0], types[6], types[13]], ['s', 'date', 'n']);
  const tampered = structuredClone(sheets);
  tampered['Ergebnis Kosten'][1][8] = '999999';
  assert.deepEqual(projectFromMaster(tampered).data, projectFromMaster(sheets).data);
});
