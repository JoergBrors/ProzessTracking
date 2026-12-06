import assert from 'node:assert/strict';
import test from 'node:test';
import { DEMOS } from '../../dist/domain/demos.js';
import { matches, matchesAll, opsFor, shownValue } from '../../dist/domain/filter.js';

const data = DEMOS.b.data('2026-12-06');
const col = (name) => data.headers.indexOf(name);
const ids = (filters) => data.rows.filter((r) => matchesAll(data, r, filters)).map((r) => r[0]);

test('Filter: Text, gleich, leer und ausgefüllt; Groß-/Kleinschreibung egal; leerer Wert filtert noch nicht', () => {
  assert.equal(ids([{ col: col('Straße'), op: 'contains', value: 'LINDEN' }]).length, 10);
  assert.equal(ids([{ col: col('Straße'), op: 'equals', value: 'ahornweg' }]).length, 10);
  assert.equal(ids([{ col: col('Straße'), op: 'contains', value: '' }]).length, 50);
  const empty = ids([{ col: col('Teamzuordnung'), op: 'empty', value: '' }]), filled = ids([{ col: col('Teamzuordnung'), op: 'filled', value: '' }]);
  assert.equal(empty.length + filled.length, 50);
  assert.ok(empty.length > 0 && filled.length > 0);
});

test('Filter: Stand eines Prozessschritts, nur für Prozessschritte, mehrere Filter gelten zusammen', () => {
  assert.ok(opsFor(data, col('Montage')).includes('blocked'));
  assert.ok(!opsFor(data, col('Straße')).includes('blocked'));
  assert.equal(matches(data, data.rows[0], { col: col('Straße'), op: 'blocked', value: '' }), false);
  const blocked = ids([{ col: col('Montage'), op: 'blocked', value: '' }]);
  assert.ok(blocked.length > 0);
  const both = ids([{ col: col('Montage'), op: 'blocked', value: '' }, { col: col('Straße'), op: 'contains', value: 'Linden' }]);
  assert.ok(both.length > 0 && both.length < blocked.length);
  assert.ok(both.every((id) => blocked.includes(id)));
  const states = ['done', 'active', 'blocked', 'open'].map((op) => ids([{ col: col('Montage'), op, value: '' }]).length);
  assert.equal(states.reduce((a, b) => a + b, 0), 50, 'every object has exactly one state per step');
});

test('Filter: Datumsfelder werden einheitlich angezeigt und gefunden', () => {
  const r = data.rows.find((row) => row[col('Montagetermin')]);
  assert.match(shownValue(data, r, col('Montagetermin')), /^\d{4}-\d{2}-\d{2}$/);
  assert.equal(matches(data, r, { col: col('Montagetermin'), op: 'contains', value: shownValue(data, r, col('Montagetermin')).slice(0, 7) }), true);
});

import { sortRows } from '../../dist/domain/filter.js';
import { metrics } from '../../dist/domain/rules.js';

test('Sortieren: Zahlen als Zahlen, Datum chronologisch, Text natürlich, Leeres immer zuletzt, stabil', () => {
  const rows = data.rows.map((r, i) => ({ r, i, m: metrics(data, r, '2026-12-06') }));
  const ids = (key, dir) => sortRows(data, rows, key, dir).map((x) => x.r[0]);
  const progress = (dir) => sortRows(data, rows, 'progress', dir).map((x) => x.m.progress);
  const up = progress(1), down = progress(-1);
  assert.deepEqual(up, [...up].sort((a, b) => a - b));
  assert.deepEqual(down, [...down].sort((a, b) => b - a));
  const dates = (dir) => sortRows(data, rows, 'c' + col('Montagetermin'), dir).map((x) => x.r[col('Montagetermin')]);
  for (const dir of [1, -1]) {
    const list = dates(dir), firstEmpty = list.indexOf('');
    assert.ok(firstEmpty > 0 && list.slice(firstEmpty).every((v) => v === ''), 'empty dates last, direction ' + dir);
    const filled = list.slice(0, firstEmpty);
    assert.deepEqual(filled, [...filled].sort((a, b) => (dir === 1 ? a.localeCompare(b) : b.localeCompare(a))));
  }
  // natural order: NE4-2 before NE4-10
  const fake = { ...data, rows: [['NE4-10'], ['NE4-2'], ['NE4-1']].map((r) => [...r, ...Array(data.headers.length - 1).fill('')]) };
  const sorted = sortRows(fake, fake.rows.map((r, i) => ({ r, i, m: { progress: 0, status: 'Offen' } })), 'id', 1).map((x) => x.r[0]);
  assert.deepEqual(sorted, ['NE4-1', 'NE4-2', 'NE4-10']);
  assert.deepEqual(ids('id', 1), data.rows.map((r) => r[0]).sort((a, b) => a.localeCompare(b, 'de', { numeric: true })));
  assert.equal(ids('id', -1)[0], 'NE4-050');
  // equal values keep their original order, in both directions
  const stable = (dir) => sortRows(data, rows, 'c' + col('GEE'), dir).filter((x) => x.r[col('GEE')] === 'Ja').map((x) => x.i);
  assert.deepEqual(stable(1), [...stable(1)].sort((a, b) => a - b));
  assert.deepEqual(stable(-1), [...stable(-1)].sort((a, b) => a - b));
});
