// Phases L–O: teams, delegation profiles, resources, budget, baselines, agile settings; roundtrip through the master workbook; template.
import assert from 'node:assert/strict';
import test from 'node:test';
import { checkMaster } from '../../dist/domain/v2/contract.js';
import { budgetOf, burndown, compareBaseline, loads, pointsOf, riskMatrix, validateManagement } from '../../dist/domain/v2/management.js';
import { masterSheets } from '../../dist/domain/v2/master.js';
import { AppService } from '../../dist/service/app-service.js';
import { tempDir } from './helpers.mjs';

const setup = (t) => { const s = new AppService(tempDir()); t.after(() => s.close()); return s; };
const MGMT = {
  teams: [{ id: 'T1', name: 'Team Nord', members: 'Anna; Ben' }],
  profiles: [{ id: 'P1', name: 'Nur Ort', modes: { Ort: 'write', Bezeichnung: 'omit' } }],
  resources: [{ id: 'R1', name: 'Anna', capacity: 40, rate: 80 }, { id: 'R2', name: 'Ben', capacity: 10, rate: 100 }],
  assignments: [{ object: 'NE4-001', resource: 'R1', hours: 30 }, { object: 'NE4-002', resource: 'R2', hours: 12 }],
  budget: [{ id: 'B1', name: 'Material', planned: 1000, actual: 400.5 }],
  baselines: [{ id: 'BL1', name: 'Start', at: '2026-01-01T00:00:00Z', dates: { 'NE4-001': ['2026-01-05', '2026-01-09'] } }],
  agile: { capacity: {}, owner: 'Carla' },
};

test('Prüfung der Verwaltungsdaten', () => {
  const objects = new Set(['NE4-001', 'NE4-002']), sprints = new Set(['S1']);
  assert.ok(validateManagement(MGMT, objects, 10, sprints));
  const bad = (patch, re) => assert.throws(() => validateManagement({ ...MGMT, ...patch }, objects, 10, sprints), re);
  bad({ assignments: [{ object: 'X', resource: 'R1', hours: 1 }] }, /Zuordnung/);
  bad({ assignments: [{ object: 'NE4-001', resource: 'R9', hours: 1 }] }, /Zuordnung/);
  bad({ resources: [{ id: 'R1', name: 'A', capacity: -1, rate: 1 }] }, /Ressource/);
  bad({ budget: [{ id: 'B1', name: 'x', planned: NaN, actual: 0 }] }, /Budget/);
  bad({ baselines: [{ id: 'B', name: 'x', at: 'a', dates: { 'NE4-001': ['2026-02-01', '2026-01-01'] } }] }, /Baseline/);
  bad({ profiles: [{ id: 'P', name: 'x', modes: { A: 'edit' } }] }, /Delegationsprofil/);
  bad({ agile: { capacity: { S9: 3 } } }, /Agil/);
  bad({ teams: [{ id: 'T', name: 'a', members: '' }, { id: 'T', name: 'b', members: '' }] }, /doppelt/);
});

test('Auslastung, Budget, Risikomatrix, Burndown, Baseline-Vergleich, Punkte', () => {
  const l = loads(MGMT);
  assert.equal(l[0].hours, 30); assert.equal(l[0].over, false); assert.equal(l[1].over, true); assert.equal(l[0].cost, 2400);
  const b = budgetOf({ rel: { mgmt: MGMT, blocks: [], blockOf: {} } });
  assert.deepEqual([b.planned, b.actual, b.staffPlan, b.expected, b.variance], [1000, 400.5, 3600, 4600, -3600]); // one cost model (review CR-09)
  const grid = riskMatrix([{ id: 'R1', probability: 'Hoch', impact: 'Hoch' }, { id: 'R2', probability: 'Niedrig', impact: 'Mittel' }]);
  assert.deepEqual(grid[0][2], ['R1']); assert.deepEqual(grid[1][0], ['R2']);
  const bd = burndown(10, 4, '2026-03-01', '2026-03-05', '2026-03-03');
  assert.equal(bd.length, 5); assert.equal(bd[0].ideal, 10); assert.equal(bd[4].ideal, 0); assert.equal(bd[2].remaining, 6); assert.ok(Number.isNaN(bd[3].remaining));
  const diff = compareBaseline(MGMT.baselines[0], [{ id: 'NE4-001', start: '2026-01-07', end: '2026-01-14' }, { id: 'X', start: '2026-01-01', end: '2026-01-01' }]);
  assert.equal(diff.length, 1); assert.equal(diff[0].shiftDays, 5);
  assert.equal(pointsOf({ rel: { mgmt: { agile: { pointsCol: 1, capacity: {} } } }, id: 0, rows: [['A', '3'], ['B', 'x']] }).get('A'), 3);
});

test('Verwaltungsdaten bleiben im Master-Roundtrip erhalten, Fehler werden vom Vertrag gemeldet, Vorlage ohne Objekte', (t) => {
  const s = setup(t);
  const a = s.createDemo('A');
  const open = s.open(a);
  s.setRelations(a, open.info.revision, { v: 1, blocks: [], blockOf: {}, links: [], mgmt: MGMT });
  const info = s.open(a).info;
  const sheets = masterSheets(s.repo.data(a), { id: a, name: info.name, revision: info.revision }, s.history(a));
  for (const n of ['Teams', 'Delegationsprofile', 'Ressourcen', 'Zuordnung', 'Budget', 'Baselines', 'Agil-Kennzahlen']) assert.ok(sheets[n], n);
  assert.deepEqual(checkMaster(sheets).filter((f) => f.severity === 'error'), []);
  const copy = s.open(s.importMaster('Kopie', sheets)).data.rel.mgmt;
  assert.deepEqual(copy.resources, MGMT.resources); assert.deepEqual(copy.budget, MGMT.budget); assert.deepEqual(copy.baselines, MGMT.baselines);
  assert.deepEqual(copy.profiles, MGMT.profiles); assert.deepEqual(copy.teams, MGMT.teams); assert.equal(copy.agile.owner, 'Carla');
  const bad = structuredClone(sheets);
  bad['Zuordnung'][1][1] = 'R9';
  assert.ok(checkMaster(bad).some((f) => f.code === 'mgmt-resource'));
  const tpl = s.open(s.createTemplate(a, '')).data;
  assert.equal(tpl.rows.length, 0); assert.equal(tpl.issued, undefined);
  assert.deepEqual(tpl.rel.mgmt.resources, MGMT.resources); assert.equal(tpl.rel.mgmt.assignments, undefined); assert.equal(tpl.rel.mgmt.budget, undefined);
  assert.ok((tpl.defs?.counters ?? []).every((c) => c.last === c.start - c.step && !c.reservations.length));
});
