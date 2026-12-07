import assert from 'node:assert/strict';
import test from 'node:test';
import { backlogOf, boardOf, moveProblem, sprintsOf, velocity } from '../../dist/domain/v2/agile.js';
import { validateRelations } from '../../dist/domain/v2/relations.js';
import { AppService } from '../../dist/service/app-service.js';
import { tempDir } from './helpers.mjs';

const ids = ['A', 'B', 'C', 'D'];
const base = { v: 1, blocks: [], blockOf: {}, links: [] };
const agile = (over = {}) => ({ ...base, agile: { sprints: [], sprintOf: {}, ...over } });
const bad = (over, re) => assert.throws(() => validateRelations(agile(over), ids, 3), re);
const board = { statusCol: 1, columns: [{ name: 'Offen' }, { name: 'In Arbeit', wip: 1 }, { name: 'Fertig', done: true }] };

test('Agil: Sprints und Board werden geprüft', () => {
  const sprints = [{ id: 'S1', goal: 'Login', start: '2027-01-04', end: '2027-01-15' }, { id: 'S2', goal: '', start: '2027-01-18', end: '2027-01-29' }];
  assert.doesNotThrow(() => validateRelations(agile({ sprints, sprintOf: { A: 'S1', B: 'S2' }, board }), ids, 3));
  bad({ sprints: [sprints[0], { ...sprints[1], start: '2027-01-15' }] }, /überlappen/);
  bad({ sprints: [{ ...sprints[0], end: '2027-01-01' }] }, /vor dem Start/);
  bad({ sprints: [{ ...sprints[0], start: '2027-02-30' }] }, /Daten/);
  bad({ sprints: [sprints[0], sprints[0]] }, /mehrfach|überlappen/);
  bad({ sprints, sprintOf: { Z: 'S1' } }, /Objekt Z/);
  bad({ sprints, sprintOf: { A: 'S9' } }, /Sprint S9/);
  bad({ board: { ...board, statusCol: 9 } }, /Statusspalte/);
  bad({ board: { ...board, columns: [] } }, /Spalten/);
  bad({ board: { ...board, columns: [{ name: 'X' }, { name: 'X' }] } }, /mehrfach/);
  bad({ board: { ...board, columns: [{ name: 'X', wip: 0 }] } }, /WIP/);
});

const data = (rows, a) => ({ version: 1, headers: ['ID', 'Status', 'Name'], id: 0, label: 2, steps: [], rows, rel: { ...base, agile: { sprints: [], sprintOf: {}, ...a } } });

test('Board, WIP-Limit, Sprint-Fortschritt, Backlog und Velocity', () => {
  const d = data([['A', 'Offen', 'a'], ['B', 'In Arbeit', 'b'], ['C', 'Fertig', 'c'], ['D', 'Unbekannt', 'd']], {
    board, sprints: [{ id: 'S1', goal: '', start: '2027-01-04', end: '2027-01-15' }, { id: 'S2', goal: '', start: '2027-01-18', end: '2027-01-29' }, { id: 'S3', goal: '', start: '2027-03-01', end: '2027-03-12' }],
    sprintOf: { A: 'S1', C: 'S1', B: 'S2' } });
  const b = boardOf(d);
  assert.deepEqual(b.lanes.map((l) => l.ids), [['A'], ['B'], ['C']]);
  assert.deepEqual(b.other, ['D']);
  assert.equal(moveProblem(d, 'A', 'In Arbeit').startsWith('WIP-Limit'), true);
  assert.equal(moveProblem(d, 'B', 'In Arbeit'), null, 'a card already in the column may stay');
  assert.equal(moveProblem(d, 'A', 'Fertig'), null);
  assert.match(moveProblem(d, 'A', 'Nix'), /gibt es nicht/);
  const s = sprintsOf(d, '2027-02-10');
  assert.deepEqual(s.map((x) => [x.id, x.state, x.total, x.done, x.percent]), [['S1', 'beendet', 2, 1, 50], ['S2', 'beendet', 1, 0, 0], ['S3', 'geplant', 0, 0, 0]]);
  assert.equal(sprintsOf(d, '2027-01-20')[1].state, 'läuft');
  assert.deepEqual(backlogOf(d), ['D']);
  assert.equal(velocity(s), 0.5);
  assert.equal(boardOf({ ...d, rel: { ...base } }), null);
  assert.equal(boardOf({ ...d, rel: { ...base, agile: { sprints: [], sprintOf: {}, board: { ...board, columns: [{ name: 'Offen', wip: 1 }] } } } }).lanes[0].ids.length, 1);
});

test('Dienst: Karte verschieben prüft das WIP-Limit und die Typprüfung des Feldes', (t) => {
  const service = new AppService(tempDir());
  t.after(() => { try { service.close(); } catch { /* closed */ } });
  const uuid = service.createExample('b');
  const col = service.repo.data(uuid).headers.indexOf('Begehung');
  const rel = { ...base, agile: { sprints: [], sprintOf: {}, board: { statusCol: col, columns: [{ name: 'Offen' }, { name: 'In Bearbeitung', wip: 1 }, { name: 'Erledigt', done: true }] } } };
  service.setRelations(uuid, service.repo.info(uuid).revision, rel);
  const lane = (n) => boardOf(service.repo.data(uuid)).lanes.find((l) => l.name === n).ids;
  const open = lane('Offen')[0];
  const working = lane('In Bearbeitung');
  // fill the only slot of "In Bearbeitung" (limit 1): clear it first by moving existing cards out
  for (const id of working) service.moveCard(uuid, id, 'Erledigt');
  service.moveCard(uuid, open, 'In Bearbeitung');
  assert.deepEqual(lane('In Bearbeitung'), [open]);
  const other = lane('Offen')[0];
  assert.throws(() => service.moveCard(uuid, other, 'In Bearbeitung'), /WIP-Limit/);
  assert.throws(() => service.moveCard(uuid, 'NE4-999', 'Offen'), /nicht gefunden/);
  assert.throws(() => service.moveCard(uuid, other, 'Gibt es nicht'), /gibt es nicht/);
  assert.ok(lane('Offen').includes(other), 'a refused move changes nothing');
});
