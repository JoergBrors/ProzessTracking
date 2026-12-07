// Regression tests of the second review (docs/v2/33-code-review-2.md).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join } from 'node:path';
import { importLimits, joinLong, splitLong } from '../../dist/domain/v2/limits.js';
import { checkMaster } from '../../dist/domain/v2/contract.js';
import { recomputeRow } from '../../dist/domain/v2/definitions.js';
import { excelFormulas } from '../../dist/domain/v2/excelview.js';
import { flowOf } from '../../dist/domain/v2/flow.js';
import { resultSheets } from '../../dist/domain/v2/results.js';
import { masterBook } from '../../dist/service/master-book.js';
import { AppService } from '../../dist/service/app-service.js';
import { tempDir } from './helpers.mjs';

const xml = (file) => file.toString('utf8');

test('CR-14: a master file the reader would refuse is never produced', () => {
  assert.ok(importLimits.xmlBytes && importLimits.fileBytes >= importLimits.xmlBytes);
  const data = { version: 1, headers: ['ID', 'T'], id: 0, label: 0, steps: [], rows: [['A', 'x']] };
  const big = { 'Arbeitspakete': [data.headers, ...Array.from({ length: 20 }, (_, i) => [String(i), 'y'.repeat(1000)])] };
  assert.throws(() => masterBook(data, big, 'kompatibel', { ...importLimits, xmlBytes: 5000 }), /zu groß/);
  const withResults = { 'Arbeitspakete': [data.headers, ['A', 'x']], 'Ergebnis Kapazität': [['a'], ...Array.from({ length: 200 }, () => ['z'.repeat(1000)])] };
  const file = masterBook(data, withResults, 'kompatibel', { ...importLimits, xmlBytes: 100000 });
  assert.ok(!xml(file).includes('z'.repeat(1000)));
  assert.match(xml(file), /ausgelassen/);
});

test('CR-15: user texts cannot be mistaken for references; missing, double or changed parts are errors', () => {
  const user = '⟦Zelltext:1⟧';
  const sheets = { A: [['h'], [user], ['x'.repeat(70000)]] };
  const split = splitLong(sheets);
  assert.deepEqual(joinLong(split), sheets);
  const parts = split.Zelltext;
  const broken = (rows) => () => joinLong({ ...split, Zelltext: rows });
  assert.throws(broken(parts.slice(0, -1)), /Zelltext/);
  assert.throws(broken([...parts, parts.at(-1)]), /Zelltext/);
  assert.throws(broken(parts.map((r, i) => (i === parts.length - 1 ? [r[0], r[1], r[2].slice(1) + '!'] : r))), /Zelltext/);
  const twice = { ...split, A: [...split.A, split.A[2]] };
  assert.throws(() => joinLong(twice), /Zelltext/);
  assert.ok(checkMaster({ ...split, Zelltext: parts.slice(0, -1) }).some((f) => f.severity === 'error' && f.sheet === 'Zelltext'));
});

const defs = (formulas, n = formulas.length + 2) => ({ v: 1, lists: [], entries: [], regexes: [], counters: [], formulas,
  fields: Array.from({ length: n }, (_, col) => ({ col, type: col < 2 ? 'Zahl' : 'Formel' })) });

test('CR-17: small values keep their eight decimals', () => {
  const d = defs([{ id: 'b', col: 2, expr: '[#1]*100000000' }]);
  assert.equal(recomputeRow(d, ['', '0.00000006', ''])[2], '6');
  assert.equal(recomputeRow(d, ['', '-0.00000006', ''])[2], '-6');
  assert.equal(recomputeRow(defs([{ id: 'b', col: 2, expr: '[#1]/0' }]), ['', '1', ''])[2], '');
});

test('CR-17: an exponentially growing chain is not expanded; the app still calculates it', () => {
  const chain = Array.from({ length: 40 }, (_, i) => ({ id: 'f' + i, col: i + 2, expr: `[#${i + 1}]+[#${i + 1}]` }));
  const d = defs(chain);
  const row = recomputeRow(d, ['', '1', ...chain.map(() => '')]);
  const started = Date.now();
  const f = excelFormulas({ headers: row.map((_, i) => 'c' + i), rows: [row], defs: d });
  assert.ok(Date.now() - started < 2000);
  assert.ok(f.length < chain.length && f.every((x) => x.formula.length <= 7000));
});

const board = { statusCol: 1, columns: [{ name: 'Neu' }, { name: 'Arbeit' }, { name: 'Fertig', done: true }] };
const move = (before, after, day) => ({ object: 'A', field: 'S', before, after, at: `2026-03-${day}T00:00:00.000Z` });

test('CR-18: every completion counts, also before a reopening; gaps are named', () => {
  const data = { headers: ['ID', 'S'], rel: { agile: { board } } };
  const f = flowOf(data, [move('Neu', 'Arbeit', '02'), move('Arbeit', 'Fertig', '03'), move('Fertig', 'Arbeit', '10'), move('Arbeit', 'Fertig', '11')], '2026-03-20T00:00:00.000Z');
  assert.deepEqual(f.throughput, [['2026-W10', 1], ['2026-W11', 1]]);
  const open = flowOf(data, [move('Neu', 'Arbeit', '02'), move('Arbeit', 'Fertig', '03'), move('Fertig', 'Arbeit', '10')], '2026-03-20T00:00:00.000Z');
  assert.deepEqual(open.throughput, [['2026-W10', 1]]);
  assert.deepEqual(flowOf(data, [move('Arbeit', 'Fertig', '03')], '2026-03-20T00:00:00.000Z').gaps.length, 1);
});

test('CR-19/22: app and Excel use the same events and date; warnings and the calculation state are listed', () => {
  const data = { version: 1, headers: ['ID', 'S'], id: 0, label: 0, steps: [], rows: [['A', 'Arbeit']], rel: { v: 1, blocks: [], blockOf: {}, links: [], agile: { sprints: [], sprintOf: {}, board } } };
  const history = [{ revision: 1, event: 'x', ...move('Arbeit', 'Fertig', '03') }];
  const out = resultSheets(data, { today: '2026-03-20', history, revision: 7 });
  assert.equal(out['Ergebnis Durchfluss'][1][0], 'A');
  assert.deepEqual(out['Ergebnis Info'].slice(1).map((r) => r[0]), ['Berechnet für Stichtag', 'Projektrevision', 'Art']);
  assert.ok(out['Ergebnis Warnungen'].some((r) => r[0] === 'Durchfluss'));
});

test('CR-16: merging an external file keeps it, publishes again and refuses a file changed after the preview', async (t) => {
  const service = new AppService(tempDir()); t.after(() => service.close());
  const id = service.createExample('b'), folder = join(tempDir(), 'm');
  await service.setMasterRoot(folder);
  await service.exportMasterNow(id);
  const [name] = readdirSync(folder), path = join(folder, name);
  const original = readFileSync(path);
  const { masterSheets } = await import('../../dist/domain/v2/master.js');
  const data = service.open(id).data, sheets = masterSheets(data, { id, name: 'x', revision: service.repo.info(id).revision });
  const col = data.headers.indexOf('Straße');
  sheets['Arbeitspakete'] = sheets['Arbeitspakete'].map((r, i) => (i === 1 ? r.map((c, j) => (j === col ? 'Extern' : c)) : r));
  const external = Buffer.concat([original, Buffer.from('extern')]);
  writeFileSync(path, external);
  const hash = createHash('sha256').update(external).digest('hex');
  const preview = service.previewMasterMerge(id, sheets, hash);
  writeFileSync(path, Buffer.concat([external, Buffer.from('!')]));
  await assert.rejects(service.applyMasterMerge(id, sheets, preview.changes.map((c) => c.key), preview.token), /seit der Vorschau/);
  writeFileSync(path, external);
  await service.applyMasterMerge(id, sheets, preview.changes.map((c) => c.key), preview.token);
  await service.exportMaster(id);
  const files = readdirSync(folder);
  assert.equal(files.length, 2);
  assert.ok(files.some((f) => f !== name && readFileSync(join(folder, f)).equals(external)), 'the external file stays');
  await service.setMasterRoot(null);
  service.rename(id, 'Anders');
  await service.setMasterRoot(folder);
  await service.exportMasterNow(id);
  assert.ok(readdirSync(folder).includes(name));
});

test('CR-20: status events live in their own table, survive writes and are migrated from schema 1', async (t) => {
  const { Repository } = await import('../../dist/service/repository.js');
  const { TABLES } = await import('../../dist/service/schema.js');
  const { DatabaseSync } = await import('node:sqlite');
  const path = join(tempDir(), 'p.db');
  const data = { version: 1, headers: ['ID', 'S', 'N'], id: 0, label: 2, steps: [{ col: 1, required: false, deps: [] }], rows: [['A', 'Neu', 'n']], rel: { v: 1, blocks: [], blockOf: {}, links: [], agile: { sprints: [], sprintOf: {}, board } } };
  let repo = new Repository(path);
  const { uuid } = repo.create('x', data);
  repo.setCell(uuid, 0, 1, 'Arbeit');
  const next = repo.data(uuid); next.rows[0][1] = 'Fertig'; delete next.rel.statusLog;
  repo.replace(uuid, 'x', next, repo.info(uuid).revision);
  const log = repo.data(uuid).rel.statusLog;
  assert.deepEqual(log.map((e) => [e.before, e.after, e.source, e.revision]), [['Neu', 'Arbeit', 'Eingabe', 2], ['Arbeit', 'Fertig', 'Änderung', 3]]);
  assert.ok(!repo.meta('rel:' + uuid).includes('statusLog'));
  // back to the schema 1 layout, as an older version stored it
  repo.setMeta('rel:' + uuid, JSON.stringify({ ...data.rel, statusLog: [{ object: 'A', col: 1, before: 'Neu', after: 'Fertig', at: '2026-01-01T00:00:00.000Z' }] }));
  repo.close();
  const db = new DatabaseSync(path); db.exec('DROP TABLE status_event; PRAGMA user_version = 1'); db.close();
  assert.equal(TABLES.length, 9);
  repo = new Repository(path);
  assert.deepEqual(repo.data(uuid).rel.statusLog.map((e) => [e.after, e.source]), [['Fertig', 'Bestand']]);
  repo.remove(uuid);
  assert.equal(repo.db.prepare('SELECT COUNT(*) AS n FROM status_event').get().n, 0);
  repo.close();
});

test('CR-23: a value is only preselected if it is clearly new', async () => {
  const { doubtfulValue } = await import('../../dist/domain/v2/delegations.js');
  const line = (before, after, result) => ({ object: 'A', field: 'F', before, after, result, reason: '' });
  const i = { returns: [{ no: 1, at: 'x', hash: 'h', modified: '2026-03-02T00:00:00Z', lines: [line('alt', 'neu', 'übernommen'), { ...line('', 'nein', 'nicht übernommen'), field: 'G' }] }] };
  const ask = (field, after, modified) => doubtfulValue(i, { object: 'A', field, after }, modified);
  assert.match(ask('F', 'alt', '2026-03-09T00:00:00Z'), /schon vor/);
  assert.match(ask('G', 'nein', '2026-03-09T00:00:00Z'), /nicht übernommen/);
  assert.match(ask('F', 'drittes'), /nicht nachweislich neuer/);
  assert.equal(ask('F', 'drittes', '2026-03-09T00:00:00Z'), undefined);
  assert.equal(ask('H', 'x'), undefined);
});

test('sprint course comes from recorded changes only', async () => {
  const { burnOf } = await import('../../dist/domain/v2/agile.js');
  const data = { headers: ['ID', 'S'], rel: { agile: { board, sprints: [{ id: 'S1', start: '2026-03-02', end: '2026-03-06' }], sprintOf: { A: 'S1', B: 'S1' } } } };
  const days = burnOf(data, [move('Neu', 'Fertig', '04')], 'S1', '2026-03-05');
  assert.deepEqual(days.map((d) => [d.done, d.open, d.unknown]), [[0, 1, 1], [0, 1, 1], [1, 0, 1], [1, 0, 1]]);
});

test('deadline rules can count working days, also after the Excel roundtrip', async () => {
  const { gateActive } = await import('../../dist/domain/rules.js');
  const { masterSheets, projectFromMaster } = await import('../../dist/domain/v2/master.js');
  const gate = { source: 1, op: 'filled', whenDate: 2, days: 1 };
  const plan = { start: '2026-03-02', durationCol: null, dateCol: null, defaultDays: 1, workdays: [1, 2, 3, 4, 5], holidays: [], deadlineWorkdays: true };
  const data = { version: 1, headers: ['ID', 'S', 'Datum', 'N'], id: 0, label: 3, steps: [{ col: 1, required: false, deps: [] }], rows: [['A', '', '2026-03-09', 'n']], rel: { v: 1, blocks: [], blockOf: {}, links: [], plan } };
  // Friday 6 March, Monday 9 March: one working day, three calendar days
  assert.equal(gateActive(gate, data.rows[0], '2026-03-06', data), true);
  assert.equal(gateActive(gate, data.rows[0], '2026-03-06'), false);
  assert.equal(projectFromMaster(masterSheets(data, { id: 'x', name: 'x', revision: 1 })).data.rel.plan.deadlineWorkdays, true);
});
