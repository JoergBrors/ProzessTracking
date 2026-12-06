import assert from 'node:assert/strict';
import { join } from 'node:path';
import test from 'node:test';
import { checkCell, emptyDefinitions, exprFromNames, exprToNames, validateDefinitions } from '../../dist/domain/v2/definitions.js';
import { AppService } from '../../dist/service/app-service.js';
import { readPtdb } from '../../dist/service/ptdb.js';
import { tempDir } from './helpers.mjs';

function setup(t) {
  const service = new AppService(tempDir());
  t.after(() => { try { service.close(); } catch { /* closed */ } });
  return service;
}
const revision = (service, id) => service.open(id).info.revision;
const headers = (service, id) => service.open(id).data.headers;

/** Definitions for the demo project: column 2 gets a number range, column 3 a list, column 4 a regex. */
function defsFor(service, id) {
  const h = headers(service, id);
  assert.ok(h.length >= 6);
  return {
    v: 1,
    fields: [
      { col: 0, type: 'Auto-ID', counter: 'NK1', mandatory: true },
      { col: 2, type: 'Einzelauswahl', list: 'Teams' },
      { col: 3, type: 'Referenz', list: 'Personen', parent: 2 },
      { col: 4, type: 'Text', regex: 'RX1' },
      { col: 5, type: 'Formel' },
    ],
    lists: [{ id: 'Teams', name: 'Teams' }, { id: 'Personen', name: 'Personen' }],
    entries: [
      { id: 'DEV', list: 'Teams', display: 'Backend', active: true },
      { id: 'QA', list: 'Teams', display: 'Qualität', active: true },
      { id: 'P1', list: 'Personen', display: 'Anna', parent: 'DEV', active: true },
      { id: 'P2', list: 'Personen', display: 'Bert', parent: 'QA', active: true },
    ],
    regexes: [{ id: 'RX1', pattern: '^[A-Z]{2}-[0-9]{3}$', error: 'Format AB-123' }],
    formulas: [{ id: 'FX1', col: 5, expr: exprFromNames(`[${h[1]}]`, h) }],
    counters: [{ id: 'NK1', name: 'Arbeitspakete', schema: 'AP-{YYYY}-{SEQ:4}', start: 1, step: 1, last: 0, reset: 'Nie', reservations: [] }],
  };
}

test('Definitionen: werden gespeichert, überleben Neustart, Export, Kopie und Sicherung', async (t) => {
  const dir = tempDir();
  let service = new AppService(dir);
  const id = service.createDemo('A');
  const defs = defsFor(service, id);
  service.setDefinitions(id, revision(service, id), defs);
  assert.deepEqual(service.open(id).data.defs, defs);
  service.close();
  service = new AppService(dir);
  t.after(() => service.close());
  assert.deepEqual(service.open(id).data.defs, defs, 'after a restart');
  const file = join(tempDir(), 'a.ptdb');
  service.exportProject(id, file, 'ptdb');
  assert.deepEqual(readPtdb(file).data.defs, defs, 'in the .ptdb file');
  assert.deepEqual(service.open(service.duplicate(id)).data.defs, defs, 'in a copy');
  assert.deepEqual(service.open(service.importCopy(file)).data.defs, defs, 'in an imported copy');
  service.setValue(id, 0, 1, 'geändert');
  service.addColumn(id, revision(service, id), 'Zusatz', 'data');
  assert.deepEqual(service.open(id).data.defs, defs, 'after other edits (the project is rewritten each time)');
  await service.backup('full');
  await service.remove(id);
  service.restoreMissing(service.restorePoints().full[0].createdAt);
  assert.deepEqual(service.open(id).data.defs, defs, 'after a restore');
  service.setDefinitions(id, revision(service, id), null);
  assert.equal(service.open(id).data.defs, undefined, 'null removes them');
});

test('Definitionen: ungültige werden abgewiesen, das Projekt bleibt unverändert', (t) => {
  const service = setup(t);
  const id = service.createDemo('A');
  const good = defsFor(service, id);
  const bad = (edit, re) => {
    const d = structuredClone(good); edit(d);
    const before = revision(service, id);
    assert.throws(() => service.setDefinitions(id, before, d), re);
    assert.equal(revision(service, id), before, 'revision unchanged after a rejected change');
  };
  bad((d) => { d.fields[1].list = 'Gibt es nicht'; }, /Liste/);
  bad((d) => { d.fields[3].regex = 'RX9'; }, /Regex/);
  bad((d) => { d.regexes[0].pattern = '(a+)+$'; }, /ReDoS/);
  bad((d) => { d.counters[0].schema = 'AP-{SEQ:4}-{SEQ:2}'; }, /Nummernkreis/);
  bad((d) => { d.entries.push({ id: 'DEV', list: 'Teams', display: 'Doppelt', active: true }); }, /nicht eindeutig/);
  bad((d) => { d.entries.push({ id: 'X', list: 'Teams', display: 'Backend', active: true }); }, /Anzeigewerte/);
  bad((d) => { d.fields.push({ col: 99, type: 'Text' }); }, /Feld/);
  bad((d) => { d.fields[0].type = 'Text'; }, /Auto-ID/);
  bad((d) => { d.formulas[0].expr = '[#5]'; }, /Zyklus|zyklus/);
  bad((d) => { d.formulas[0].expr = '[Name]'; }, /Verweis/);
  bad((d) => { d.fields = d.fields.filter((f) => f.type !== 'Formel'); }, /kein Formelfeld/);
  assert.throws(() => service.setDefinitions(id, 999, good), /geändert/, 'stale revision');
  assert.throws(() => validateDefinitions({ v: 2 }, ['a']), /Version/);
  assert.equal(validateDefinitions(emptyDefinitions(), ['a']).v, 1);
});

test('Nummernkreis im Dienst: Zähler und Revision ändern sich gemeinsam, nichts wird doppelt vergeben', (t) => {
  const service = setup(t);
  const id = service.createDemo('A');
  const defs = defsFor(service, id);
  service.setDefinitions(id, revision(service, id), defs);
  const a = service.issueNumber(id, revision(service, id), 'NK1', 2027);
  const b = service.issueNumber(id, a.revision, 'NK1', 2027);
  assert.deepEqual([a.id, b.id], ['AP-2027-0001', 'AP-2027-0002']);
  assert.equal(service.open(id).data.defs.counters[0].last, 2);
  assert.throws(() => service.issueNumber(id, a.revision, 'NK1', 2027), /geändert/, 'a stale call issues nothing');
  assert.equal(service.open(id).data.defs.counters[0].last, 2, 'counter unchanged by the refused call');
  assert.throws(() => service.issueNumber(id, b.revision, 'NK9', 2027), /nicht gefunden/);
  // overflow changes nothing
  const small = structuredClone(service.open(id).data.defs);
  small.counters[0] = { ...small.counters[0], schema: 'Z-{SEQ:1}', last: 9 };
  service.setDefinitions(id, revision(service, id), small);
  const before = revision(service, id);
  assert.throws(() => service.issueNumber(id, before, 'NK1', 2027), /Überlauf/);
  assert.equal(revision(service, id), before);
  assert.equal(service.open(id).data.defs.counters[0].last, 9);
});

test('Zelleingabe prüfen (Domäne): Typ, Liste, abhängige Auswahl, Regex, Pflicht, berechnete Felder', (t) => {
  const service = setup(t);
  const id = service.createDemo('A');
  const defs = defsFor(service, id), h = headers(service, id), row = service.open(id).data.rows[0];
  assert.deepEqual(checkCell(defs, h, row, 2, 'Backend'), { ok: true, value: 'Backend' });
  assert.equal(checkCell(defs, h, row, 2, 'Unbekannt').ok, false);
  const withTeam = [...row]; withTeam[2] = 'Backend';
  assert.equal(checkCell(defs, h, withTeam, 3, 'Anna').ok, true);
  assert.equal(checkCell(defs, h, withTeam, 3, 'Bert').ok, false, 'Bert belongs to another team');
  const noTeam = [...row]; noTeam[2] = '';
  assert.match(checkCell(defs, h, noTeam, 3, 'Anna').error, /Obergruppe/);
  assert.equal(checkCell(defs, h, row, 4, 'AB-123').ok, true);
  assert.match(checkCell(defs, h, row, 4, 'xyz').error, /Format AB-123/);
  assert.match(checkCell(defs, h, row, 0, '').error, /Pflichtfeld/);
  assert.match(checkCell(defs, h, row, 0, 'AP-1').error, /vergeben/);
  assert.match(checkCell(defs, h, row, 5, '1').error, /berechnet/);
  assert.equal(checkCell(defs, h, row, 1, 'frei').ok, true, 'a field without a definition accepts anything (as in v1)');
});

test('Formelverweise überstehen das Umbenennen von Feldern', () => {
  const h = ['ID', 'Budget', 'Ist'];
  const stored = exprFromNames('[Budget] - [Ist]', h);
  assert.equal(stored, '[#1] - [#2]');
  assert.equal(exprToNames(stored, ['ID', 'Plan', 'Ist']), '[Plan] - [Ist]');
  assert.throws(() => exprFromNames('[Nope]', h), /gibt es nicht/);
});

test('v1-Projekte ohne Definitionen verhalten sich unverändert', (t) => {
  const service = setup(t);
  const id = service.createDemo('A');
  assert.equal(service.open(id).data.defs, undefined);
  const file = join(tempDir(), 'a.ptdb');
  service.exportProject(id, file, 'ptdb');
  assert.equal(readPtdb(file).data.defs, undefined);
});

function budgetProject(service) {
  const data = {
    version: 1, headers: ['ID', 'Name', 'Budget', 'Ist', 'Rest', 'Status', 'Notiz'], id: 0, label: 1,
    steps: [{ col: 5, required: true, deps: [], kind: 'status' }],
    rows: [['AP-2027-0001', 'Erstes', '1000.00', '250.00', '750', 'Offen', '']],
  };
  const id = service.createFromImport('Budget', data);
  const defs = {
    v: 1,
    fields: [{ col: 0, type: 'Auto-ID', counter: 'NK' }, { col: 1, type: 'Text' }, { col: 6, type: 'Text', default: 'keine' }, { col: 2, type: 'Währung' }, { col: 3, type: 'Währung' }, { col: 4, type: 'Formel' }],
    lists: [], entries: [], regexes: [],
    formulas: [{ id: 'FX', col: 4, expr: '[#2] - [#3]' }],
    counters: [{ id: 'NK', name: 'AP', schema: 'AP-{YYYY}-{SEQ:4}', start: 1, step: 1, last: 1, year: 2027, reset: 'Nie', reservations: [] }],
  };
  service.setDefinitions(id, service.open(id).info.revision, defs);
  return id;
}

test('Eingabe im Dienst: Wert wird nach Typ geprüft und normalisiert, Formelfeld rechnet mit, Fehler ändern nichts', (t) => {
  const service = setup(t);
  const id = budgetProject(service);
  const row = () => service.open(id).data.rows[0];
  service.setValue(id, 0, 3, '1.250,5 €');
  assert.equal(row()[3], '1250.50', 'normalized');
  assert.equal(row()[4], '-250.5', 'the formula field follows (1000 - 1250.5)');
  const before = service.open(id).info.revision;
  assert.throws(() => service.setValue(id, 0, 2, 'viel'), /Kein Betrag/);
  assert.throws(() => service.setValue(id, 0, 4, '5'), /berechnet/, 'a formula field is not editable by hand');
  assert.equal(service.open(id).info.revision, before, 'a refused input changes nothing');
  service.setValue(id, 0, 3, '');
  assert.equal(row()[4], '', 'a formula with a missing value leaves its field empty');
});

test('Neues Objekt: leere ID vergibt die nächste Nummer, Standardwert und Formel greifen, belegte Nummern werden übersprungen', (t) => {
  const service = setup(t);
  const id = budgetProject(service);
  const rev = () => service.open(id).info.revision;
  const rows = () => service.open(id).data.rows;
  const year = new Date().getFullYear();
  service.addObject(id, rev(), '', '');
  assert.equal(rows()[1][0], `AP-${year}-0002`, 'number from the range (the counter stood at 1)');
  assert.equal(rows()[1][1], rows()[1][0], 'an empty label becomes the id');
  assert.equal(rows()[1][6], 'keine', 'default value');
  assert.equal(rows()[1][4], '', 'formula without numbers stays empty');
  assert.equal(service.open(id).data.defs.counters[0].last, 2);
  service.addObject(id, rev(), 'MANUELL-1', 'x');
  assert.equal(rows()[2][0], 'MANUELL-1', 'a typed id works as before and does not touch the counter');
  assert.equal(service.open(id).data.defs.counters[0].last, 2);
  // The counter is set back on purpose: the next number is already in use and is skipped, not issued twice.
  const d = structuredClone(service.open(id).data.defs); d.counters[0].last = 1;
  service.setDefinitions(id, rev(), d);
  service.addObject(id, rev(), '', 'drittes');
  const ids = rows().map((r) => r[0]);
  assert.equal(new Set(ids).size, ids.length, 'no duplicate id: ' + ids.join());
  assert.equal(ids.at(-1), `AP-${year}-0003`);
  assert.equal(service.open(id).data.defs.counters[0].last, 3);
});

test('replace erhält UUIDs von Feldern und Objekten bei Strukturänderungen', (t) => {
  const service = setup(t);
  const uuid = service.createExample('b');
  const ids = () => {
    const db = service.repo.db;
    return {
      fields: Object.fromEntries(db.prepare('SELECT name, uuid FROM field WHERE project_uuid = ?').all(uuid).map((r) => [r.name, r.uuid])),
      objects: Object.fromEntries(db.prepare('SELECT external_id, uuid FROM object WHERE project_uuid = ?').all(uuid).map((r) => [r.external_id, r.uuid])),
    };
  };
  const before = ids();
  const data = service.repo.data(uuid);
  // add a column at the end, drop the first object, add a new one; renaming together with adding is ambiguous and gets a new uuid
  const headers = [...data.headers, 'Neu'];
  const rows = data.rows.slice(1).map((r) => [...r, '']);
  rows.push(['NE4-900', ...Array(headers.length - 1).fill('x')]);
  service.repo.replace(uuid, 'Demo', { ...data, headers, rows });
  const after = ids();
  assert.equal(after.fields['Straße'], before.fields['Straße']);
  assert.ok(after.fields['Neu'] && !Object.values(before.fields).includes(after.fields['Neu']));
  assert.equal(after.objects['NE4-002'], before.objects['NE4-002']);
  assert.equal(after.objects['NE4-001'], undefined);
  assert.ok(!Object.values(before.objects).includes(after.objects['NE4-900']));
  assert.equal(Object.keys(after.objects).length, 50);

  // an unambiguous rename (one name vanishes, one appears, same position) keeps the identity
  const next = service.repo.data(uuid);
  service.repo.replace(uuid, 'Demo', { ...next, headers: next.headers.map((h) => (h === 'Neu' ? 'Neuer Name' : h)) });
  assert.equal(ids().fields['Neuer Name'], after.fields['Neu']);
});

test('replace: mehrdeutige Änderungen erhalten keine fremde UUID (gelöscht plus neu an gleicher Stelle)', (t) => {
  const service = setup(t);
  const uuid = service.createExample('b');
  const db = service.repo.db;
  const first = db.prepare('SELECT uuid FROM object WHERE project_uuid = ? AND external_id = ?').get(uuid, 'NE4-001').uuid;
  const data = service.repo.data(uuid);
  const rows = data.rows.map((r) => r.slice());
  rows[0][0] = 'NE4-001';
  const swapped = [['NE4-777', ...rows[0].slice(1)], ...rows.slice(2), ['NE4-778', ...rows[1].slice(1)]]; // two ids vanish, two appear
  service.repo.replace(uuid, 'Demo', { ...data, rows: swapped });
  const now = db.prepare('SELECT uuid FROM object WHERE project_uuid = ? AND external_id IN (?, ?)').all(uuid, 'NE4-777', 'NE4-778').map((r) => r.uuid);
  assert.ok(!now.includes(first));
});
