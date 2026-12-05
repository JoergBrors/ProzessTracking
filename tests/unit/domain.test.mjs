// Parity: the same data cases the PoC satisfies in tests/regression/logic.spec.cjs.
import assert from 'node:assert/strict';
import test from 'node:test';
import { demoData } from '../../dist/domain/demo.js';
import { prepareSheet, projectFromMapping, suggestRoles } from '../../dist/domain/import.js';
import { canChange, metrics, overdueSteps, violations } from '../../dist/domain/rules.js';
import { addColumn, applyRules, hasConditionalCycle, layoutFields, renameFields } from '../../dist/domain/schema-ops.js';
import { validate } from '../../dist/domain/validate.js';
import { canonical, dateKey, norm, numberValue } from '../../dist/domain/values.js';
import { excelRows } from '../../dist/service/xlsx.js';
import { fixture } from './helpers.mjs';

const rules = fixture('rules.json'), values = fixture('values.json');

test('Wertinterpretation wie PoC', () => {
  for (const [i, e] of values.dateKey) assert.equal(dateKey(i), e);
  for (const [i, e] of values.numberValue) assert.equal(Number.isNaN(numberValue(i)) ? null : numberValue(i), e);
  for (const [i, e] of values.norm) assert.equal(norm(i), e);
  for (const [k, i, e] of values.canonical) assert.equal(canonical(k, i), e);
});

test('Regeln, Fristen, Konflikte und Kennzahlen wie PoC', () => {
  const s = validate(structuredClone(rules.project));
  const row = (set) => s.rows[0].map((v, i) => set[i] ?? v);
  for (const c of rules.canChange) assert.equal(canChange(s, row(c.set), c.col, c.value, rules.today), c.expected, c.name);
  for (const c of rules.violations) assert.deepEqual(violations(s, row(c.set), c.today), c.expected, c.name);
  for (const c of rules.metrics) assert.deepEqual(metrics(s, row(c.set), rules.today), c.expected, c.name);
});

test('ungültige Projekte werden wie in der PoC abgewiesen', () => {
  for (const c of rules.invalid) {
    const project = structuredClone(rules.project);
    for (const [path, value] of Object.entries(c.patch)) {
      const keys = path.split('.'), last = keys.pop();
      keys.reduce((o, k) => o[k], project)[last] = value;
    }
    assert.throws(() => validate(project), (e) => e.message.includes(c.error), c.name);
  }
});

test('überfällig: aktive, unerfüllte Fristregel mit vergangenem Datum', () => {
  const s = validate(structuredClone(rules.project));
  const row = ['A', '', '2026-12-02', 'Offen', 'Nein', '', '', '', 'Offen'];
  assert.deepEqual(overdueSteps(s, row, '2026-12-03'), [2]);
  assert.deepEqual(overdueSteps(s, row, '2026-12-02'), []);
  assert.deepEqual(overdueSteps(s, ['A', 'T', ...row.slice(2)], '2026-12-03'), []);
});

test('Import: Datenbeginn, Originalspalten, Umbenennen, Layout und Excel-Positionen', () => {
  const sheet = { records: [{ number: 1, values: ['Standort', 'Straße', '', 'Montagetermin'] }, { number: 3, values: ['Hinweis'] }, { number: 5, values: ['Ort', 'Weg', '', '2026-12-07'] }], name: 'T' };
  const p = prepareSheet(sheet, 1, 0, 5);
  assert.deepEqual(p.rowNumbers, [5]);
  const s = projectFromMapping(p, [{ name: 'Ort', role: 'label' }, { name: 'Straße', role: 'data' }, { name: 'Termin', role: 'step', kind: 'date' }], true);
  assert.deepEqual(excelRows(s)[0], ['Standort', 'Straße', '', 'Montagetermin', 'Tracking-ID']);
  const before = JSON.stringify(excelRows(s));
  const renamed = renameFields(s, ['ID', 'Name', 'Anschrift', 'Tag']);
  renamed.layout = layoutFields(renamed).reverse();
  assert.equal(JSON.stringify(excelRows(validate(renamed))), before);
  assert.equal(excelRows(addColumn(s, 'Notiz', 'data'))[0].at(-1), 'Notiz');
  assert.equal(suggestRoles(p).generateId, true);
});

test('Typwechsel konvertiert Werte; bedingte Zyklen werden erkannt (B2)', () => {
  const s = demoData();
  const steps = s.steps.map((t) => (t.col === 8 ? { ...t, kind: 'date' } : t));
  assert.equal(applyRules(s, steps).data.rows[0][8], '');
  assert.equal(hasConditionalCycle(s), false);
  const cyc = demoData();
  cyc.steps[0].gates = [{ source: 4, op: 'done', whenDate: 2, days: 0 }];
  assert.equal(hasConditionalCycle(cyc), true);
});
