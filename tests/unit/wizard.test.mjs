// Import wizard rules: layout detection, header cleaning, suggestions, building the project from a sheet with title rows, priorities and types.
import assert from 'node:assert/strict';
import test from 'node:test';
import { prepareSheet } from '../../dist/domain/import.js';
import { buildProject, chainDeps, cleanHeader, detectLayout, suggestColumns } from '../../dist/domain/wizard.js';

const pad = (a, n = 8) => [...a, ...Array(n - a.length).fill('')];
// Invented data with the same shape as a real "process list": title, legend, priorities (m/s), types, header, data.
const sheet = {
  name: 'Ausbau',
  records: [
    { number: 1, values: pad(['Prozessverlauf – Beispiel']) },
    { number: 2, values: pad(['MoSCoW = must have or should have']) },
    { number: 3, values: ['m', 'm', 'm', 'm', '', 'm', 'm', 's'] },
    { number: 4, values: ['text', 'text', '', '', '', 'Datum', 'ja/nein', 'Datum'] },
    { number: 5, values: ['Standort', 'Straße', 'Haus- nummer', 'Haus- nummer- zusatz', 'Team-Nr.', 'Auskund.\n-termin', 'Auskundung\nerfolgt', 'Endabnahme - optional'] },
    { number: 6, values: ['Neuss', 'Lindenweg', '70', '', '1', '', '', ''] },
    { number: 7, values: ['Neuss', 'Lindenweg', '72', 'a', '1', '', '', ''] },
    { number: 8, values: ['Köln', 'Ringstr.', '5', '', '2', '', '', ''] },
  ],
};

test('Layout wird erkannt: Kopfzeile, Typzeile, Wichtigkeit, Datenbeginn', () => {
  assert.deepEqual(detectLayout(sheet), { header: 5, typeRow: 4, priorityRow: 3, dataStart: 6 });
  const plain = { name: 'x', records: [{ number: 1, values: ['A', 'B'] }, { number: 2, values: ['1', '2'] }] };
  assert.deepEqual(detectLayout(plain), { header: 1, typeRow: 0, priorityRow: 0, dataStart: 2 });
});

test('Kopfzeilen werden bereinigt', () => {
  assert.equal(cleanHeader('Haus- nummer'), 'Hausnummer');
  assert.equal(cleanHeader('Haus- nummer- zusatz'), 'Hausnummerzusatz');
  assert.equal(cleanHeader('Auskund.\n-termin'), 'Auskund.termin');
  assert.equal(cleanHeader('  Team-Nr.  '), 'Team-Nr.');
});

test('Vorschläge: Typen aus der Typzeile, Pflicht aus m/s; Projekt mit zusammengesetzter ID, Schrittfolge, Regeln, Gruppen, Hilfe', () => {
  const d = detectLayout(sheet);
  const p = prepareSheet(sheet, d.header, 0, d.dataStart);
  const at = (n) => sheet.records.find((r) => r.number === n).values;
  const cols = suggestColumns(p, at(d.typeRow), at(d.priorityRow));
  assert.deepEqual(cols.map((c) => c.role), ['data', 'data', 'data', 'data', 'data', 'step', 'step', 'step']);
  assert.deepEqual(cols.slice(5).map((c) => c.kind), ['date', 'yesno', 'date']);
  assert.deepEqual(cols.slice(5).map((c) => c.required), [true, true, false]);
  cols[7].name = 'Endabnahme'; cols[2].help = 'Nummer des Hauses'; cols[5].values = 'Datum der Auskundung';
  const order = [5, 6, 7];
  const data = buildProject(p, { columns: cols, id: { mode: 'compose', indices: [0, 1, 2, 3] }, label: 0, order, deps: chainDeps(order), intro: 'Ausbau je Haus' });
  assert.equal(data.rows.length, 3);
  assert.equal(data.headers[data.id], 'Objekt-ID');
  assert.deepEqual(data.rows.map((r) => r[data.id]), ['Neuss Lindenweg 70', 'Neuss Lindenweg 72 a', 'Köln Ringstr. 5']);
  assert.deepEqual(data.steps.map((s) => data.headers[s.col]), ['Auskund.termin', 'Auskundung erfolgt', 'Endabnahme']);
  assert.deepEqual(data.steps.map((s) => s.required), [true, true, false]);
  assert.deepEqual(data.steps[1].deps, [data.steps[0].col]);
  assert.deepEqual(data.steps[0].deps, []);
  assert.equal(data.steps[0].kind, 'date');
  assert.ok(data.layout.some((l) => data.headers[l.col] === 'Auskund.termin' && l.group === 'Prozess'));
  assert.equal(data.help.intro, 'Ausbau je Haus');
  assert.equal(data.help.fields.find((f) => data.headers[f.col] === 'Hausnummer').text, 'Nummer des Hauses');
});

test('Fehler: doppelte zusammengesetzte ID, keine Spalte, Schritte umsortiert, ausgeschlossene Spalte', () => {
  const d = detectLayout(sheet);
  const p = prepareSheet(sheet, d.header, 0, d.dataStart);
  const cols = suggestColumns(p, sheet.records[3].values, sheet.records[2].values);
  assert.throws(() => buildProject(p, { columns: cols, id: { mode: 'compose', indices: [0] }, order: [5], deps: {}, intro: '' }), /doppelte Objekt-ID/);
  assert.throws(() => buildProject(p, { columns: cols, id: { mode: 'compose', indices: [] }, order: [5], deps: {}, intro: '' }), /Objekt-ID/);
  cols[4].include = false;
  const data = buildProject(p, { columns: cols, id: { mode: 'generate' }, order: [7, 5, 6], deps: { 7: [], 5: [7], 6: [] }, intro: '' });
  assert.ok(!data.headers.includes('Team-Nr.'));
  assert.deepEqual(data.steps.map((s) => data.headers[s.col]), ['Endabnahme - optional', 'Auskund.termin', 'Auskundung erfolgt']);
  assert.deepEqual(data.steps[1].deps, [data.steps[0].col]);
  assert.equal(data.rows[0][data.id], 'PT-000006');
});
