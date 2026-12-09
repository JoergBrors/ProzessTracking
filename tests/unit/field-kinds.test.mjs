// The field type counts everywhere: editors, explanations, delegation files, returns and sorting.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { columnKind, convertValues } from '../../dist/domain/v2/kinds.js';
import { fieldGuide } from '../../dist/domain/guide.js';
import { sortRows } from '../../dist/domain/filter.js';
import { merge } from '../../dist/domain/delegation.js';
import { delegationWorkbook } from '../../dist/service/delegate.js';

const defs = { v: 1, fields: [{ col: 1, type: 'Datum' }, { col: 2, type: 'Währung' }, { col: 3, type: 'Prozent' }, { col: 4, type: 'Ja/Nein' }], lists: [], entries: [], regexes: [], formulas: [], counters: [] };
const data = { version: 1, headers: ['ID', 'Termin', 'Budget', 'Anteil', 'Frei'], id: 0, label: 0, steps: [], defs,
  rows: [['1', '2027-03-15', '1234.50', '25', 'Ja'], ['2', 'www', '900.00', '', '']] };

test('the definition decides kind, explanation and sorting', () => {
  assert.deepEqual([1, 2, 3, 4].map((c) => columnKind(data, c)), ['date', 'number', 'number', 'yesno']);
  assert.equal(fieldGuide(data, 1).type, 'Datum');
  assert.deepEqual(fieldGuide(data, 4).choices, ['Ja', 'Nein']);
  const rows = data.rows.map((r, i) => ({ r, i, m: { progress: 0, status: 'Offen' } }));
  assert.deepEqual(sortRows(data, rows, 'c2', 1).map((x) => x.i), [1, 0], '900 before 1234.50');
});

test('a changed type converts only what can be read without doubt', () => {
  const rows = [['1', '15.03.2027', '1.234,5', '1.234'], ['2', 'www', '10,555', '12 %']];
  const next = { ...defs, fields: [{ col: 1, type: 'Datum' }, { col: 2, type: 'Währung' }, { col: 3, type: 'Zahl' }] };
  const out = convertValues(undefined, next, rows, 0);
  assert.deepEqual(out.rows, [['1', '2027-03-15', '1234.50', '1.234'], ['2', 'www', '10,555', '12']]);
  assert.equal(out.converted, 3);
  assert.equal(convertValues(next, next, rows, 0).converted, 0, 'only changed types');
});

test('delegation file: native date and number cells with a check; an unchanged return is no change', () => {
  const modes = ['read', 'write', 'write', 'write', 'write'];
  const file = delegationWorkbook(data, { uuid: 'u', name: 'p' }, [0, 1], modes, '2027-01-01', 'd').file.toString('utf8');
  const serial = Date.parse('2027-03-15') / 86400000 + 25569;
  assert.ok(file.includes(`<c r="B2" s="6"><v>${serial}</v></c>`), 'date');
  assert.ok(file.includes('<c r="C2" s="10"><v>1234.5</v></c>'), 'currency');
  assert.ok(file.includes('<c r="D2" s="12"><v>0.25</v></c>'), 'percent');
  assert.ok(file.includes('>www</t>'), 'an unreadable value stays visible');
  assert.ok(file.includes('<formula1>AND(ISNUMBER(B2),B2&gt;=61,B2&lt;2958466)</formula1>'));
  // what the reader gives back for these cells
  const returned = { project: 'u', delegation: 'd', columns: data.headers.slice(1), original: [['1', ...data.rows[0].slice(1)]], entry: [['1', '2027-03-15', '1234.5', '25', 'Ja']] };
  assert.deepEqual(merge(data, returned, null).changes, []);
});

test('Datum per Tastatur: TT.MM.JJJJ, zweistellig, ohne Trennzeichen, ungültig bleibt Text', async () => {
  const { typedDate, germanDate, canonical } = await import('../../dist/domain/values.js');
  const today = new Date(2026, 11, 9);
  assert.equal(typedDate('11.10.2026', today), '2026-10-11');
  assert.equal(typedDate('11.10.26', today), '2026-10-11');
  assert.equal(typedDate('111026', today), '2026-10-11');
  assert.equal(typedDate('11102026', today), '2026-10-11');
  assert.equal(typedDate('1.2.', today), '2026-02-01');
  assert.equal(typedDate('31.02.2026', today), null);
  assert.equal(typedDate('11.10.1121', today), null);
  assert.equal(germanDate('2026-10-11'), '11.10.2026');
  assert.equal(canonical('date', '11.10.26'), '2026-10-11');
  assert.equal(canonical('date', 'bald'), 'bald');
});
