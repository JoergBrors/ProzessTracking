// Full roundtrip (section 19 of docs/v2/14-chatgptprompt.md): a complex project A is configured with every V2 function, exported as master
// workbook, imported by a brand-new application into project B from the workbook alone, and the two are compared completely.
import assert from 'node:assert/strict';
import { join } from 'node:path';
import test from 'node:test';
import { isDeepStrictEqual } from 'node:util';
import { checkMaster } from '../../dist/domain/v2/contract.js';
import { masterSheets } from '../../dist/domain/v2/master.js';
import { reportOf } from '../../dist/domain/v2/reporting.js';
import { planOf } from '../../dist/domain/v2/planning.js';
import { boardOf } from '../../dist/domain/v2/agile.js';
import { violations } from '../../dist/domain/rules.js';
import { AppService } from '../../dist/service/app-service.js';
import { workbook } from '../../dist/service/xlsx.js';
import { tempDir } from './helpers.mjs';

function complexProject(service) {
  const uuid = service.createExample('b');
  const rev = () => service.repo.info(uuid).revision;
  const d = () => service.repo.data(uuid);
  const h = (name) => d().headers.indexOf(name);
  // custom display name, different layout order, own help texts, table view
  service.renameFields(uuid, rev(), d().headers.map((x) => (x === 'Name' ? 'Bezeichnung (Objekt)' : x)));
  service.setLayout(uuid, rev(), d().headers.map((_, col) => col).reverse().map((col, i) => ({ col, group: i % 2 ? 'Zweite Gruppe' : 'Erste Gruppe', width: i % 3 ? 'wide' : 'half' })));
  service.setHelp(uuid, rev(), { intro: 'Einleitung; mit Semikolon & Sonderzeichen <> "', fields: [{ col: h('Straße'), text: 'Hilfe für Straße', values: 'a = b\nc = d' }] });
  service.setEntry(uuid, rev(), { mode: 'table', columns: [h('Straße'), h('Wohneinheiten')], card: [h('Straße')], narrowCards: false, detail: 'list' });
  // objects with leading zeros, special characters and a date; one new object takes the next number
  service.addObject(uuid, rev(), '', 'Zusatz <Ü> ; "x"');
  const steps = d().steps.map((s, i) => (i === 0 ? { ...s, gates: [{ source: h('Straße'), op: 'filled' }] } : s));
  service.saveRules(uuid, rev(), steps, true);
  const ids = d().rows.map((r) => r[d().id]);
  service.setRelations(uuid, rev(), {
    v: 1, blocks: [{ id: 'B1', name: 'Nord' }, { id: 'B2', name: 'Süd', parent: 'B1' }], blockOf: { [ids[0]]: 'B1', [ids[1]]: 'B2' },
    links: [{ from: ids[0], to: ids[1], type: 'EA', lag: 1 }, { from: ids[1], to: ids[2], type: 'AA', lag: 0 }],
    plan: { start: '2027-01-04', durationCol: null, dateCol: null, defaultDays: 2, workdays: [1, 2, 3, 4, 5], holidays: ['2027-01-06', '2027-05-01'] },
    agile: { sprints: [{ id: 'S1', goal: 'Start', start: '2027-01-04', end: '2027-01-15' }], sprintOf: { [ids[0]]: 'S1' }, board: { statusCol: h('Straße'), columns: [{ name: 'Offen', wip: 2 }, { name: 'Erledigt', done: true }] } },
    audiences: [{ id: 'A3', name: 'Management', sections: ['Kennzahlen', 'Risiken'], fields: [h('Straße')] }, { id: 'A7', name: 'PMO', sections: ['Objekte', 'Termine'], fields: [], block: 'B1' }],
    risks: [{ id: 'R1', risk: 'Lieferverzug', probability: 'Mittel', impact: 'Hoch', measure: 'Früh bestellen', owner: 'PL' }],
  });
  // number range: a reservation, partly consumed and closed
  const modes = d().headers.map((x) => (x === 'Straße' ? 'write' : 'read'));
  service.exportDelegation(uuid, join(tempDir(), 'd.xlsx'), [0], modes, { count: 4, delegation: 'Team Nord' });
  const c = d().defs.counters[0];
  service.setDefinitions(uuid, rev(), { ...d().defs, counters: [{ ...c, name: 'Objektnummern', year: 2026, reservations: c.reservations.map((r) => ({ ...r, year: 2026, used: [r.from], closed: true })) }] });
  return uuid;
}

test('Full-Roundtrip: Projekt A -> Master-Excel -> neue Anwendung -> Projekt B, vollständiger Vergleich', async (t) => {
  const one = new AppService(tempDir()), two = new AppService(tempDir());
  t.after(() => { for (const s of [one, two]) try { s.close(); } catch { /* closed */ } });
  const a = complexProject(one);
  const dataA = one.repo.data(a), infoA = one.repo.info(a);
  const sheets = masterSheets(dataA, { id: a, name: infoA.name, revision: infoA.revision });
  assert.deepEqual(checkMaster(sheets).filter((f) => f.severity === 'error'), [], 'the master workbook satisfies the contract');
  assert.ok(workbook(Object.entries(sheets).map(([name, rows]) => ({ name, rows }))).length > 1000);

  const b = two.importMaster('', sheets);                       // a brand-new application, nothing but the workbook
  const dataB = two.repo.data(b);

  // complete comparison: every property of the project, nothing removed from the comparison
  const keys = new Set([...Object.keys(dataA), ...Object.keys(dataB)]);
  const differing = [...keys].filter((k) => !isDeepStrictEqual(dataA[k], dataB[k]));
  const norm = (d) => ({ ...d, steps: d.steps.map((s) => ({ ...s, kind: s.kind ?? 'status', gates: s.gates ?? [] })) });
  const real = [...keys].filter((k) => !isDeepStrictEqual(norm(dataA)[k], norm(dataB)[k]));
  if (process.env.RT_DEBUG) for (const k of real) { const x = norm(dataA)[k], y = norm(dataB)[k]; for (const p of new Set([...Object.keys(x ?? {}), ...Object.keys(y ?? {})])) if (JSON.stringify(x?.[p]) !== JSON.stringify(y?.[p])) console.log('DIFF', k, p, 'A=' + JSON.stringify(x?.[p])?.slice(0, 500), 'B=' + JSON.stringify(y?.[p])?.slice(0, 500)); }
A:', JSON.stringify(x?.[p])?.slice(0, 600), '
  assert.deepEqual(real, [], 'differences after the roundtrip: ' + real.join(', ') + (differing.length ? ' (raw: ' + differing.join(', ') + ')' : ''));

  // 8. rules and processes run again: same violations on every object
  for (const i of dataA.rows.keys()) assert.deepEqual(violations(dataB, dataB.rows[i]), violations(dataA, dataA.rows[i]), 'rule result of row ' + i);
  // 9. number range continues without reusing a number
  const next = (svc, id) => { svc.addObject(id, svc.repo.info(id).revision, '', 'Neu'); const r = svc.repo.data(id).rows; return r[r.length - 1][0]; };
  assert.equal(next(two, b), next(one, a));
  // 10. the open delegation of A is recognised and processed by B, although B has a new technical project id
  const issued = dataA.issued.at(-1);
  const back = { project: a, delegation: issued.id, columns: issued.columns, original: [], entry: [[issued.objects[0], 'Geänderte Straße']] };
  const viaB = two.previewDelegation(b, back), viaA = one.previewDelegation(a, back);
  assert.deepEqual(viaB, viaA);
  assert.equal(viaB.length, 1);
  assert.equal(viaB[0].state, 'apply');
  assert.throws(() => two.previewDelegation(b, { ...back, project: 'fremd' }), /anderen Projekt/);
  // 11. planning is recalculated identically, 12. reports are generated identically, board too
  assert.deepEqual(planOf(two.repo.data(b)), planOf(one.repo.data(a)));
  assert.deepEqual(boardOf(two.repo.data(b)), boardOf(one.repo.data(a)));
  for (const audience of dataA.rel.audiences) assert.deepEqual(reportOf(two.repo.data(b), audience, 'P', '2027-01-01'), reportOf(one.repo.data(a), audience, 'P', '2027-01-01'));
});

test('Full-Roundtrip: leere und inaktive Listen, mehrjährige Nummernkreise, führende Nullen, Sonderzeichen, von Excel veränderte Werte', async (t) => {
  const one = new AppService(tempDir()), two = new AppService(tempDir());
  t.after(() => { for (const s of [one, two]) try { s.close(); } catch { /* closed */ } });
  const rows = [['0007', 'Möller & Söhne <GmbH>; "Ost"', '1999.90', '2027-01-12', '12.5', '1234.5', 'Alt'], ['0008', 'Zeile\nmit Umbruch', '0.00', '2027-12-31', '0', '-3', 'Aktiv']];
  const uuid = one.createFromImport('Typen', { version: 1, headers: ['ID', 'Name', 'Betrag', 'Datum', 'Anteil', 'Zahl', 'Auswahl'], id: 0, label: 1, steps: [{ col: 6, required: true, deps: [] }], rows });
  const rev = () => one.repo.info(uuid).revision;
  one.setDefinitions(uuid, rev(), {
    v: 1, fields: [{ col: 2, type: 'Währung' }, { col: 3, type: 'Datum' }, { col: 4, type: 'Prozent' }, { col: 5, type: 'Zahl' }, { col: 6, type: 'Einzelauswahl', list: 'wahl' }],
    lists: [{ id: 'wahl', name: 'Auswahl' }, { id: 'leer', name: 'Leere Liste' }],
    entries: [{ id: 'w1', list: 'wahl', display: 'Aktiv', active: true }, { id: 'w2', list: 'wahl', display: 'Alt', active: false }],
    regexes: [], formulas: [],
    counters: [{ id: 'jahr', name: 'Jährlich', schema: 'J-{YYYY}-{SEQ:4}', start: 1, step: 1, last: 12, reset: 'Jährlich', year: 2025, reservations: [{ delegation: 'Altlast', from: 5, to: 8, year: 2025, used: [5, 6], closed: true }] }],
  });
  const a = one.repo.data(uuid);
  const sheets = masterSheets(a, { id: uuid, name: 'Typen', revision: rev() });
  assert.deepEqual(checkMaster(sheets).filter((f) => f.severity === 'error'), []);

  // what Excel hands back after a user edited and saved the workbook: trailing zeros gone, numbers as plain numbers
  const edited = { ...sheets, 'Arbeitspakete': sheets['Arbeitspakete'].map((r, i) => (i === 0 ? r : r.map((v, c) => (c === 2 ? String(Number(v)) : c === 5 ? String(Number(v)) : v)))) };
  const b = two.repo.data(two.importMaster('', edited));
  for (const key of new Set([...Object.keys(a), ...Object.keys(b)])) {
    const norm = (d) => (key === 'steps' ? d.steps.map((s) => ({ ...s, kind: s.kind ?? 'status', gates: s.gates ?? [] })) : d[key]);
    assert.ok(isDeepStrictEqual(norm(a === undefined ? {} : a), norm(b)), 'property ' + key + ' differs: ' + JSON.stringify(norm(a))?.slice(0, 200) + ' vs ' + JSON.stringify(norm(b))?.slice(0, 200));
  }
  assert.equal(b.rows[0][0], '0007', 'leading zeros');
  assert.ok(b.defs.lists.some((l) => l.id === 'leer'), 'an empty list survives');
  assert.equal(b.defs.entries.find((e) => e.id === 'w2').active, false, 'a deactivated entry stays deactivated');
  assert.equal(b.defs.counters[0].year, 2025);
});
