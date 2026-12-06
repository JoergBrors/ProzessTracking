import assert from 'node:assert/strict';
import test from 'node:test';
import { planOf } from '../../dist/domain/v2/planning.js';
import { defaultPlan, validateRelations } from '../../dist/domain/v2/relations.js';
import { indexOnOrAfter, schedule, workingDates } from '../../dist/domain/v2/schedule.js';

const cal = { workdays: [1, 2, 3, 4, 5], holidays: [] };
const by = (plan) => Object.fromEntries(plan.rows.map((r) => [r.id, r]));
// 2027-01-04 is a Monday.
const START = '2027-01-04';

test('Kalender: Wochenenden und Feiertage zählen nicht', () => {
  const d = workingDates(START, { workdays: [1, 2, 3, 4, 5], holidays: ['2027-01-06'] });
  assert.deepEqual(d.slice(0, 5), ['2027-01-04', '2027-01-05', '2027-01-07', '2027-01-08', '2027-01-11']);
  assert.equal(indexOnOrAfter(d, '2027-01-09'), 4, 'Samstag → nächster Montag');
  assert.equal(indexOnOrAfter(d, '2020-01-01'), 0);
});

test('Ende-Anfang mit Versatz, Wochenende überspringen, kritischer Pfad und Puffer', () => {
  const tasks = [{ id: 'A', days: 3 }, { id: 'B', days: 2 }, { id: 'C', days: 1 }, { id: 'D', days: 1 }];
  const links = [{ from: 'A', to: 'B', type: 'EA', lag: 0 }, { from: 'A', to: 'C', type: 'EA', lag: 0 }, { from: 'B', to: 'D', type: 'EA', lag: 1 }, { from: 'C', to: 'D', type: 'EA', lag: 0 }];
  const p = by(schedule(tasks, links, START, cal));
  assert.deepEqual([p.A.start, p.A.end], ['2027-01-04', '2027-01-06']);
  assert.deepEqual([p.B.start, p.B.end], ['2027-01-07', '2027-01-08']);
  assert.equal(p.D.start, '2027-01-12', 'Versatz 1 Arbeitstag: Wochenende zählt nicht');
  assert.equal(p.C.float, 2);
  assert.deepEqual(schedule(tasks, links, START, cal).critical, ['A', 'B', 'D']);
  assert.equal(p.C.critical, false);
});

test('Anfang-Anfang, Ende-Ende, Anfang-Ende', () => {
  const t = [{ id: 'P', days: 4 }, { id: 'S', days: 2 }];
  const at = (type, lag) => by(schedule(t, [{ from: 'P', to: 'S', type, lag }], START, cal)).S.startIndex;
  assert.equal(at('EA', 0), 4);
  assert.equal(at('AA', 1), 1);
  assert.equal(at('EE', 0), 2, 'S endet mit P: Start = 4 - 2');
  assert.equal(at('AE', 3), 1, 'S endet 3 nach P-Anfang: 3 - 2');
  assert.equal(at('EA', -2), 2, 'negativer Versatz (Überlappung)');
});

test('fester Meilenstein: Verfehlung wird gemeldet, Vorgänger bekommt negativen Puffer; Start nicht vor wirkt', () => {
  const tasks = [{ id: 'A', days: 5 }, { id: 'M', days: 0, notBefore: '2027-01-06' }, { id: 'B', days: 1, notBefore: '2027-01-18' }];
  const links = [{ from: 'A', to: 'M', type: 'EA', lag: 0 }];
  const plan = schedule(tasks, links, START, cal);
  const p = by(plan);
  assert.equal(p.M.late, true);
  assert.match(p.M.notes[0], /verfehlt/);
  assert.ok(p.A.float < 0);
  assert.equal(p.B.start, '2027-01-18');
  assert.equal(p.M.start, p.M.end, 'Meilenstein hat gleichen Start und Ende');
});

test('Zyklus wird gemeldet statt zu hängen; unbekannte Objekte in Kanten werden ignoriert', () => {
  const t = [{ id: 'A', days: 1 }, { id: 'B', days: 1 }];
  const plan = schedule(t, [{ from: 'A', to: 'B', type: 'EA', lag: 0 }, { from: 'B', to: 'A', type: 'EA', lag: 0 }], START, cal);
  assert.match(plan.problems[0], /Zyklus/);
  assert.equal(schedule(t, [{ from: 'A', to: 'X', type: 'EA', lag: 0 }], START, cal).rows.length, 2);
});

test('Planung aus Spalten: Dauer, Termin, ungültige Zellen werden gemeldet', () => {
  const data = {
    version: 1, headers: ['ID', 'Name', 'Dauer', 'Termin'], id: 0, label: 1, steps: [],
    rows: [['A', 'Erstes', '3', ''], ['B', 'Zweites', 'x', '2027-01-20'], ['C', 'Drittes', '', '2027-13-45']],
    rel: { v: 1, blocks: [], blockOf: {}, links: [{ from: 'A', to: 'B', type: 'EA', lag: 0 }], plan: { ...defaultPlan(START), durationCol: 2, dateCol: 3 } },
  };
  assert.doesNotThrow(() => validateRelations(data.rel, ['A', 'B', 'C'], 4));
  const plan = planOf(data), p = by(plan);
  assert.equal(p.B.start, '2027-01-20');
  assert.equal(p.C.startIndex, 0);
  assert.equal(plan.problems.length, 2);
  assert.match(plan.problems.join(' '), /Dauer „x“/);
  assert.equal(planOf({ ...data, rel: { ...data.rel, plan: undefined } }), null);
  const bad = (plan) => assert.throws(() => validateRelations({ ...data.rel, plan }, ['A', 'B', 'C'], 4), /Terminplanung/);
  bad({ ...defaultPlan(START), start: '2027-02-30' });
  bad({ ...defaultPlan(START), durationCol: 9 });
  bad({ ...defaultPlan(START), workdays: [] });
  bad({ ...defaultPlan(START), holidays: ['2027-01-01', '2027-01-01'] });
  bad({ ...defaultPlan(START), defaultDays: -1 });
});
