// Regression tests of the third review (docs/v2/34-code-review-3.md).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { formatKind, numericCell } from '../../dist/domain/v2/cells.js';
import { parseValue } from '../../dist/domain/v2/fieldtypes.js';
import { checkCell, checkRow, validateDefinitions } from '../../dist/domain/v2/definitions.js';
import { splitLong, joinLong } from '../../dist/domain/v2/limits.js';
import { flowOf, asOf } from '../../dist/domain/v2/flow.js';

test('CR-39: canonical file values are not read as German input', () => {
  for (const v of ['0.125', '1.234', '12.345', '-1.5']) assert.equal(parseValue('Zahl', v, 'datei').value, v);
  assert.equal(parseValue('Zahl', '1.234').value, '1234');
  assert.equal(parseValue('Zahl', '1.234,56', 'datei').value, '1234.56');
  const d = { v: 1, fields: [{ col: 0, type: 'Zahl' }], lists: [], entries: [], regexes: [], formulas: [], counters: [] };
  assert.equal(checkCell(d, ['N'], ['1.234'], 0, '1.234').value, '1.234', 'an unchanged value stays');
});

test('CR-40 to CR-42: percent, date systems, times and identifiers', () => {
  const read = (raw, id, code, extra = {}) => numericCell(raw, formatKind(id, code), { typed: true, code, ...extra });
  assert.equal(read('0.25', 9), '25');
  assert.equal(read('25', 166, '0.0#\\ "%"'), '25', 'the former app format is a plain number');
  assert.equal(read('45000', 14), '2023-03-15');
  assert.equal(read('43538', 14, undefined, { date1904: true }), '2023-03-15');
  assert.equal(read('45000.5', 22), '2023-03-15 12:00', 'a time is not cut off');
  assert.equal(read('1.5', 46), '36:00', 'a duration is no date');
  assert.equal(read('59', 14), '1900-02-28');
  assert.equal(read('60', 14), '1900-02-29');
  assert.equal(read('7', 170, '00000'), '00007');
  assert.equal(read('1234567890123456789', 0), '1234567890123456789');
});

const lists = { v: 1, lists: [{ id: 'T', name: 'Team' }, { id: 'P', name: 'Person' }], regexes: [], formulas: [], counters: [],
  entries: [{ id: 't1', list: 'T', display: 'Nord', active: true }, { id: 't2', list: 'T', display: 'Süd', active: true }, { id: 'p1', list: 'P', display: 'Ada', parent: 't1', active: true }],
  fields: [{ col: 1, type: 'Mehrfachauswahl', list: 'P', parent: 2 }, { col: 2, type: 'Einzelauswahl', list: 'T' }] };

test('CR-26, CR-50, CR-53: dependent multiple choice, new rows against the whole row, defaults are checked', () => {
  const head = ['ID', 'Wer', 'Team'];
  assert.deepEqual(checkRow(lists, head, ['a', 'Ada', 'Nord'], 0, 'datei').errors, []);
  assert.equal(checkRow(lists, head, ['a', 'Ada', 'Süd'], 0, 'datei').errors.length, 1);
  const bad = { ...lists, fields: [{ col: 2, type: 'Einzelauswahl', list: 'T', default: 'West' }] };
  assert.throws(() => validateDefinitions(bad, head), /Standardwert/);
});

test('CR-30: changes of the evaluation day never give negative durations', () => {
  const data = { headers: ['ID', 'S'], rel: { agile: { board: { statusCol: 1, columns: [{ name: 'Neu' }, { name: 'Arbeit' }] } } } };
  const f = flowOf(data, [{ object: 'A', field: 'S', before: 'Neu', after: 'Arbeit', at: '2026-03-02T15:00:00.000Z' }], asOf('2026-03-02'));
  assert.ok(f.rows[0].ageDays >= 0 && f.rows[0].blockedDays >= 0);
});

test('CR-33: long texts are never split inside a character', () => {
  const sheets = { A: [['h'], ['x' + '\u{1F600}'.repeat(20000)]] };
  const split = splitLong(sheets);
  assert.ok(split.Zelltext.slice(1).every((r) => r[2].isWellFormed()));
  assert.deepEqual(joinLong(split), sheets);
});

test('CR-37: repetitions inside repeated groups are refused at any depth', async () => {
  const { regexProblem } = await import('../../dist/domain/v2/contract.js');
  for (const p of ['((a+))+', '(?:x(a|b))*', 'a*a*a*a*', '(\\d{2,})+']) assert.ok(regexProblem(p), p);
  for (const p of ['^AP-\\d{4}$', '^[A-Z]+-\\d+(-\\d+)?$', '^(Nord|Süd)$']) assert.equal(regexProblem(p), null, p);
});

test('CR-45, CR-47, CR-27: column and field definition order do not matter; a yearly number range survives the new year', async () => {
  const { checkMaster } = await import('../../dist/domain/v2/contract.js');
  const { masterSheets, projectFromMaster } = await import('../../dist/domain/v2/master.js');
  const data = { version: 1, headers: ['ID', 'Name', 'Menge'], id: 0, label: 1, steps: [{ col: 2, required: false, deps: [], kind: 'number' }], rows: [['AP-2025-0009', 'a', '1.5'], ['AP-2026-0001', 'b', '2']],
    defs: { v: 1, lists: [], entries: [], regexes: [], formulas: [], fields: [{ col: 0, type: 'Auto-ID', counter: 'NK' }, { col: 2, type: 'Zahl' }],
      counters: [{ id: 'NK', name: 'NK', schema: 'AP-{YYYY}-{SEQ:4}', start: 1, step: 1, last: 1, year: 2026, reset: 'Jährlich', reservations: [] }] } };
  const sheets = masterSheets(data, { id: 'x', name: 'x', revision: 1 });
  assert.ok(!checkMaster(sheets).some((f) => f.code === 'counter-behind'));
  const mixed = { ...sheets, 'Felddefinitionen': [sheets['Felddefinitionen'][0], ...sheets['Felddefinitionen'].slice(1).reverse()].map((r) => [...r].reverse()) };
  assert.deepEqual(checkMaster(mixed).filter((f) => f.severity === 'error'), []);
  assert.deepEqual(projectFromMaster(mixed).data.defs, projectFromMaster(sheets).data.defs);
});

test('CR-43, CR-44: data rows are no header; numeric and date master data get definitions, identifiers stay text', async () => {
  const { detectLayout, dataKind, prepareSheet, suggestColumns, buildProject } = await import('../../dist/domain/wizard.js');
  const sheet = { name: 'x', records: [{ number: 1, values: ['Liste'] }, { number: 2, values: ['Kundennr', 'Menge', 'Seit', 'Fertig'] }, { number: 3, values: ['007', '1,5', '01.02.2026', 'Ja', 'extra'] }] };
  assert.equal(detectLayout(sheet).header, 2);
  assert.equal(dataKind('Kundennr', ['7']), 'text');
  assert.equal(dataKind('Wert', ['007']), 'text');
  const p = prepareSheet(sheet, 2, 0, 3);
  const columns = suggestColumns(p).map((c, i) => (i === 3 ? { ...c, role: 'step', kind: 'yesno' } : c));
  const data = buildProject(p, { columns, order: [3], deps: {}, intro: '', id: { mode: 'column', index: 0 } });
  assert.deepEqual(data.defs.fields.map((f) => f.type), ['Zahl', 'Datum']);
  assert.deepEqual(data.rows[0].slice(0, 3), ['007', '1.5', '2026-02-01']);
});

test('CR-54: renaming a list entry keeps the assignments', async () => {
  const { renameEntries } = await import('../../dist/domain/v2/definitions.js');
  const next = { ...lists, entries: lists.entries.map((e) => (e.id === 'p1' ? { ...e, display: 'Ada L.' } : e)) };
  assert.deepEqual(renameEntries(lists, next, [['a', 'Ada', 'Nord']]).rows, [['a', 'Ada L.', 'Nord']]);
});

test('CR-31: a restore from Excel alone keeps field and object ids; a second copy gets new ones', async (t) => {
  const { AppService } = await import('../../dist/service/app-service.js');
  const { masterSheets } = await import('../../dist/domain/v2/master.js');
  const { tempDir } = await import('./helpers.mjs');
  const a = new AppService(tempDir(t)), b = new AppService(tempDir(t));
  t.after(() => { a.close(); b.close(); });
  const id = a.createExample('b'), identities = a.repo.identities(id);
  const sheets = masterSheets(a.repo.data(id), { id, name: 'x', revision: 1, identities });
  assert.deepEqual(b.repo.identities(b.importMaster('r', sheets)), identities);
  const second = b.repo.identities(b.importMaster('r2', sheets));
  assert.notEqual(second.objects[0][1], identities.objects[0][1]);
});

test('CR-40: percent cells are native shares and formulas use the percentage', async () => {
  const { workbook } = await import('../../dist/service/xlsx.js');
  const { excelFormulas } = await import('../../dist/domain/v2/excelview.js');
  assert.match(workbook([{ name: 'a', rows: [['p'], ['25']], types: ['pct'] }]).toString('utf8'), /<v>0\.25<\/v>/);
  const defs = { v: 1, lists: [], entries: [], regexes: [], counters: [], formulas: [{ id: 'f', col: 2, expr: '[#1]*2' }], fields: [{ col: 1, type: 'Prozent' }, { col: 2, type: 'Formel' }] };
  assert.match(excelFormulas({ headers: ['ID', 'P', 'F'], rows: [['a', '25', '50']], defs })[0].formula, /B\{r\}\*100/);
});

test('CR-56, CR-43: project formulas survive the roundtrip; sum rows are no objects', async () => {
  const { masterSheets, projectFromMaster } = await import('../../dist/domain/v2/master.js');
  const { withoutFooter } = await import('../../dist/domain/wizard.js');
  const data = { version: 1, headers: ['ID', 'S'], id: 0, label: 0, steps: [{ col: 1, required: false, deps: [] }], rows: [['A', 'Offen']],
    defs: { v: 1, fields: [], lists: [], entries: [], regexes: [], counters: [], formulas: [], projectFormulas: [['FX', 'Projekt', 'Summe', 'SUM([S])', '']] } };
  assert.deepEqual(projectFromMaster(masterSheets(data, { id: 'x', name: 'x', revision: 1 })).data.defs.projectFormulas, data.defs.projectFormulas);
  assert.equal(withoutFooter({ rows: [['a'], ['Summe']], rowNumbers: [2, 3] }).removed, 1);
});
