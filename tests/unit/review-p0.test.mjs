// Regression tests of the review findings CR-02 to CR-05 (docs/v2/32-code-review.md).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { AppService } from '../../dist/service/app-service.js';
import { SHEETS, checkMaster } from '../../dist/domain/v2/contract.js';
import { masterSheets, projectFromMaster } from '../../dist/domain/v2/master.js';
import { excelFormulas } from '../../dist/domain/v2/excelview.js';
import { recomputeRow } from '../../dist/domain/v2/definitions.js';
import { importLimits } from '../../dist/domain/v2/limits.js';
import { validate } from '../../dist/domain/validate.js';

const base = (extra = {}) => ({ version: 1, headers: ['ID', 'Name', 'Abnahme'], id: 0, label: 1, steps: [{ col: 2, required: true, deps: [], kind: 'status' }], rows: [['A', 'a', '']], ...extra });

test('CR-02: the import limits admit every sheet of the contract and large generated sheets', () => {
  assert.ok(importLimits.sheets >= Object.keys(SHEETS).length + 2);
  assert.ok(importLimits.rows >= 20 * 20000 + 1, 'twenty baselines of the largest project');
});

test('CR-02: cells longer than an Excel cell are split and restored', () => {
  const rows = Array.from({ length: 4000 }, (_, i) => ['OBJEKT-' + String(i).padStart(6, '0'), 'n', '']);
  const data = validate(base({ rows, rel: { v: 1, links: [], blocks: [{ id: 'b1', name: 'Alle' }], blockOf: Object.fromEntries(rows.map((r) => [r[0], 'b1'])) } }));
  const sheets = masterSheets(data, { id: 'p', name: 'T', revision: 1 });
  for (const rowsOf of Object.values(sheets)) for (const r of rowsOf) for (const c of r) assert.ok(c.length <= 32000);
  assert.deepEqual(checkMaster(sheets).filter((f) => f.severity === 'error'), []);
  assert.deepEqual(projectFromMaster(sheets).data.rel.blockOf, data.rel.blockOf);
});

test('CR-03: an externally changed master file is not overwritten; the name survives renaming; resolving keeps both', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'pt-cr3-')), folder = join(dir, 'master');
  const service = new AppService(mkdtempSync(join(tmpdir(), 'pt-cr3d-')));
  const id = service.createExample('b');
  await service.setMasterRoot(folder);
  await service.exportMasterNow(id);
  const [name] = readdirSync(folder);
  writeFileSync(join(folder, name), 'extern bearbeitet');
  await assert.rejects(service.exportMaster(id), /außerhalb der App geändert/);
  assert.equal(readFileSync(join(folder, name), 'utf8'), 'extern bearbeitet');
  await service.resolveMaster(id);
  const files = readdirSync(folder);
  assert.equal(files.length, 2);
  assert.ok(files.some((f) => f !== name && readFileSync(join(folder, f), 'utf8') === 'extern bearbeitet'));
  service.rename(id, 'Neuer Name');
  await service.exportMaster(id);
  assert.deepEqual(readdirSync(folder).sort(), files.sort());
  service.close();
});

const chain = { v: 1, lists: [], entries: [], regexes: [], counters: [], fields: [{ col: 1, type: 'Zahl' }, { col: 2, type: 'Zahl' }, { col: 3, type: 'Formel' }, { col: 4, type: 'Formel' }],
  formulas: [{ id: 'c', col: 3, expr: '[#1]/[#2]' }, { id: 'd', col: 4, expr: '[#3]*[#2]' }] };

test('CR-04: chained formulas use the unrounded precision in Excel as in the app; halves round away from zero', () => {
  const row = recomputeRow(chain, ['A', '1', '3', '', '']);
  assert.deepEqual(row.slice(3), ['0.33', '1']);
  const d = excelFormulas({ headers: ['ID', 'A', 'B', 'C', 'D'], rows: [row], defs: chain }).find((f) => f.col === 4);
  assert.equal(d.formula, 'IF(COUNT(B{r},C{r})<2,"",IFERROR(ROUND((ROUND(B{r}/C{r},8))*C{r},2),""))');
  assert.equal(recomputeRow(chain, ['A', '-1.005', '1', '', ''])[3], '-1.01');
});

test('CR-04: an operand Excel cannot hold exactly keeps the value fixed', () => {
  const row = recomputeRow(chain, ['A', '12345678901234567', '3', '', '']);
  assert.deepEqual(excelFormulas({ headers: ['ID', 'A', 'B', 'C', 'D'], rows: [row], defs: chain }).map((f) => f.rows[0]), [false, false]);
});

test('CR-05: invalid numbers in management sheets are rejected, never read as zero', () => {
  const data = validate(base({ rel: { v: 1, links: [], blocks: [], blockOf: {}, mgmt: { resources: [{ id: 'R1', name: 'Kim', capacity: 10, rate: 5, perDay: 8 }], assignments: [{ object: 'A', resource: 'R1', hours: 4, actual: 0 }], budget: [{ id: 'B1', name: 'x', planned: 5, actual: 0, committed: 1 }] } } }));
  const sheets = masterSheets(data, { id: 'p', name: 'T', revision: 1 });
  assert.equal(projectFromMaster(sheets).data.rel.mgmt.assignments[0].actual, 0);
  for (const [sheet, column] of [['Ressourcen', 'Kapazität (Stunden)'], ['Ressourcen', 'Satz je Stunde'], ['Ressourcen', 'Stunden je Arbeitstag'], ['Zuordnung', 'Ist-Stunden'], ['Zuordnung', 'Reststunden'], ['Budget', 'Plan'], ['Budget', 'Baseline'], ['Budget', 'Obligo'], ['Budget', 'Erwarteter Rest']]) {
    const broken = structuredClone(sheets);
    broken[sheet][1][broken[sheet][0].indexOf(column)] = '12 EUR';
    assert.ok(checkMaster(broken).some((f) => f.severity === 'error' && f.sheet === sheet), `${sheet}/${column}`);
    assert.throws(() => projectFromMaster(broken), undefined, `${sheet}/${column}`);
  }
  const empty = structuredClone(sheets);
  empty['Budget'][1][2] = '';
  assert.throws(() => projectFromMaster(empty), undefined, 'a required number must not be empty');
});
