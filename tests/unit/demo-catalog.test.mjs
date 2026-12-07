// Demo catalog (extension D): twelve IT-management demos as regression data for the whole V2 chain.
import assert from 'node:assert/strict';
import { join } from 'node:path';
import test from 'node:test';
import { validate } from '../../dist/domain/validate.js';
import { CATALOG } from '../../dist/domain/v2/catalog.js';
import { checkMaster } from '../../dist/domain/v2/contract.js';
import { hasCycle } from '../../dist/domain/v2/relations.js';
import { masterSheets, projectFromMaster } from '../../dist/domain/v2/master.js';
import { planOf } from '../../dist/domain/v2/planning.js';
import { reportOf } from '../../dist/domain/v2/reporting.js';
import { boardOf } from '../../dist/domain/v2/agile.js';
import { AppService } from '../../dist/service/app-service.js';
import { tempDir } from './helpers.mjs';

const TODAY = '2027-03-01';
const errors = (sheets) => checkMaster(sheets).filter((f) => f.severity === 'error' && f.code !== 'counter-behind');

test('Katalog: zwölf Demos, eindeutige IDs, 30 bis 150 Objekte, alle Methoden aus dem Auftrag', () => {
  assert.equal(CATALOG.length, 12);
  assert.equal(new Set(CATALOG.map((d) => d.id)).size, 12);
  assert.equal(new Set(CATALOG.map((d) => d.name)).size, 12);
  for (const d of CATALOG) { assert.ok(d.objects >= 30 && d.objects <= 150, d.id); assert.ok(d.guide.length >= 1 && d.summary, d.id); }
  for (const m of ['Scrum', 'Wasserfall', 'Hybrid', 'Kanban', 'Stage-Gates', 'Scrumban', 'Programm', 'Portfolio', 'Kritischer Pfad']) assert.ok(CATALOG.some((d) => d.method === m), m);
});

test('Katalog: deterministisch, gültig und ohne Zyklen', () => {
  for (const d of CATALOG) {
    const a = d.data(TODAY), b = d.data(TODAY);
    assert.deepEqual(a, b, d.id + ' deterministic');
    validate(JSON.parse(JSON.stringify(a)));
    assert.equal(a.rows.length, d.objects);
    assert.equal(hasCycle(a.rel.links), false, d.id);
    assert.ok(a.rel.risks.length >= 1 && a.rel.audiences.length >= 2 && a.rel.blocks.length >= 3, d.id);
    assert.ok(a.defs.lists.length === 3 && a.defs.formulas.length === 1 && a.defs.counters.length === 1 && a.defs.regexes.length === 1, d.id);
  }
});

test('Katalog: jedes Demo besteht Vertragsprüfung, Roundtrip aus der Master-Datei, Planung, Berichte', () => {
  for (const d of CATALOG) {
    const data = d.data(TODAY);
    const sheets = masterSheets(data, { id: d.id, name: d.name, revision: 1 });
    assert.deepEqual(errors(sheets), [], d.id);
    const back = projectFromMaster(structuredClone(sheets)).data;
    assert.deepEqual(back.rows, data.rows, d.id + ' rows');
    assert.deepEqual(back.rel.links, data.rel.links, d.id + ' links');
    assert.deepEqual(back.defs.counters.map((c) => c.last), data.defs.counters.map((c) => c.last));
    const plan = planOf(data);
    assert.ok(plan && plan.rows.length === d.objects && plan.problems.length === 0 && plan.critical.length > 0, d.id + ' plan ' + plan?.problems.join('; '));
    for (const audience of data.rel.audiences) assert.ok(reportOf(data, audience, d.name, TODAY).length >= 1, d.id + ' ' + audience.name);
    if (data.rel.agile) { const board = boardOf(data); assert.ok(board && board.lanes.length === 3 && board.other.length === 0, d.id + ' board'); }
  }
});

test('Katalog: als Demo anlegen, Delegationsdatei, Zurücksetzen laufen mit jedem Demo', async (t) => {
  const s = new AppService(tempDir(), 30);
  t.after(() => { try { s.close(); } catch { /* closed */ } });
  assert.equal(s.catalog().length, 12);
  for (const d of CATALOG.slice(0, 12)) {
    const uuid = s.createExample(d.id);
    assert.equal(s.overview().projects.find((p) => p.uuid === uuid).demo, d.id);
    const data = structuredClone(s.repo.data(uuid)), info = s.repo.info(uuid);
    // delegation: hand out two objects, nothing changes until a return is applied
    const modes = data.headers.map((h) => (h === 'Bezeichnung' ? 'write' : 'read'));
    const out = join(tempDir(), 'd.xlsx');
    s.exportDelegation(uuid, out, [0, 1], modes);
    // reset restores the original state
    s.setValue(uuid, 0, 1, 'Geändert');
    await s.resetExample(uuid);
    assert.deepEqual(s.repo.data(uuid).rows, data.rows, d.id + ' reset');
    assert.ok(info.revision >= 1);
  }
});

test('Katalog: Beispieldateien werden geschrieben, nie überschrieben, ohne Spuren im Projektbestand', async (t) => {
  const s = new AppService(tempDir(), 30);
  t.after(() => { try { s.close(); } catch { /* closed */ } });
  const { mkdirSync, readdirSync, existsSync } = await import('node:fs');
  const dir = join(tempDir(), 'out');
  mkdirSync(dir);
  const before = s.repo.list().length;
  const written = s.saveDemoFiles('it02', dir);
  assert.deepEqual(written.sort(), ['it02-bericht.xlsx', 'it02-delegation.xlsx', 'it02-leere-vorlage.xlsx', 'it02-master.xlsx']);
  assert.deepEqual(readdirSync(dir).sort(), written.sort());
  assert.equal(s.repo.list().length, before, 'the temporary project is gone');
  assert.throws(() => s.saveDemoFiles('it02', dir), /nichts überschrieben/);
  assert.throws(() => s.saveDemoFiles('nope', dir), /Unbekanntes/);
  assert.ok(existsSync(join(dir, 'it02-master.xlsx')));
});
