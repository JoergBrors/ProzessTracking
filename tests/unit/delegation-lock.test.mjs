// The rules of the project inside the delegation workbook.
import assert from 'node:assert/strict';
import test from 'node:test';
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

test('alle Regelarten: abbildbare als Formel, die übrigen auf dem Deckblatt gekennzeichnet', () => {
  const rules = { version: 1, headers: ['ID', 'Anzahl', 'Art', 'Termin', 'Frei', 'Schritt'], id: 0, label: 0, rows: [['1', '', '', '', '', 'Offen']],
    steps: [{ col: 5, required: true, deps: [], gates: [{ source: 1, op: 'positive' }, { source: 2, op: 'equals', expected: 'Neu "A"' }, { source: 4, op: 'filled' },
      { source: 3, op: 'dateOrder', compare: 4 }, { source: 4, op: 'filled', whenDate: 3, days: 5 }] }] };
  const file = delegationWorkbook(rules, { uuid: 'u', name: 'p' }, [0], ['read', 'write', 'write', 'write', 'write', 'write'], '2026-12-07', 'd').file.toString('utf8');
  assert.ok(file.includes('AND(IFERROR(--$B2&gt;0,FALSE),TRIM($C2)=&quot;Neu &quot;&quot;A&quot;&quot;&quot;,TRIM($E2)&lt;&gt;&quot;&quot;,'));
  assert.ok(file.includes('TODAY()&lt;=5'), 'deadline rule as formula');
  assert.ok(file.includes('DATE(LEFT(TRIM($D2),4)'), 'date order as formula');
  assert.equal(file.split('(prüft erst die App beim Einlesen)').length - 1, 0);
  const without = delegationWorkbook(rules, { uuid: 'u', name: 'p' }, [0], ['read', 'write', 'write', 'omit', 'write', 'write'], '2026-12-07', 'd').file.toString('utf8');
  assert.equal(without.split('(prüft erst die App beim Einlesen)').length - 1, 2, 'a rule whose date column is not in the file is only checked by the app');
  assert.ok(!file.includes('Nicht erforderlich&quot;</formula1>'), 'a required step cannot be skipped');
});
