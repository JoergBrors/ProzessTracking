import assert from 'node:assert/strict';
import { join } from 'node:path';
import test from 'node:test';
import { DEMOS } from '../../dist/domain/demos.js';
import { defaultColumns, extraColumns, parseClipboard, tableColumns } from '../../dist/domain/entry.js';
import { validate } from '../../dist/domain/validate.js';
import { AppService } from '../../dist/service/app-service.js';
import { readPtdb } from '../../dist/service/ptdb.js';
import { tempDir } from './helpers.mjs';

const a = DEMOS.a.data('2026-12-06'); // ID, Adresse (name), Begehung, Planung, Montage, Abnahme
function setup(t) {
  const service = new AppService(tempDir());
  t.after(() => service.close());
  return service;
}

test('Tabelleneinstellung: nur gültige Werte; Reihenfolge, Standardspalten und Zwischenablage', () => {
  assert.deepEqual(extraColumns(a), [2, 3, 4, 5]);
  assert.deepEqual(tableColumns(a), [2, 3, 4, 5]);
  assert.deepEqual(tableColumns({ ...a, entry: { mode: 'table', columns: [4, 2] } }), [4, 2, 3, 5], 'chosen first, the rest follows');
  assert.deepEqual(defaultColumns(a, 'form'), []);
  assert.deepEqual(defaultColumns(a, 'table'), [2, 3, 4, 5]);
  assert.deepEqual(defaultColumns({ ...a, entry: { mode: 'form', columns: [4, 2] } }, 'table'), [4, 2], 'the layout wins over the mode');
  assert.equal(validate({ ...a, entry: { mode: 'table', columns: [2, 3] } }).entry.mode, 'table');
  for (const bad of [{ mode: 'grid', columns: [] }, { mode: 'table', columns: [2, 2] }, { mode: 'table', columns: [99] }, { mode: 'table', columns: 'x' }, null]) {
    assert.throws(() => validate({ ...a, entry: bad }), /Tabelleneinstellung/);
  }
  assert.deepEqual(parseClipboard('a\tb\r\nc\td\r\n'), [['a', 'b'], ['c', 'd']]);
  assert.deepEqual(parseClipboard('einzeln'), [['einzeln']]);
  assert.deepEqual(parseClipboard('x\n\ny\n'), [['x'], [''], ['y']]);
});

test('Tabelleneinstellung bleibt bei Sicherung, Kopie, Weitergabe und Wiederherstellung erhalten', async (t) => {
  const service = setup(t);
  const id = service.createExample('a');
  const entry = { mode: 'table', columns: [4, 2] };
  const before = service.open(id).info.revision;
  assert.equal(service.setEntry(id, before, entry).revision, before + 1);
  assert.deepEqual(service.open(id).data.entry, entry);
  const file = join(tempDir(), 'a.ptdb');
  service.exportProject(id, file, 'ptdb');
  assert.deepEqual(readPtdb(file).data.entry, entry);
  assert.deepEqual(service.open(service.duplicate(id)).data.entry, entry);
  assert.deepEqual(service.open(service.importCopy(file)).data.entry, entry);
  service.setValue(id, 0, 1, 'Neue Adresse');
  assert.deepEqual(service.open(id).data.entry, entry, 'editing values keeps the table setting');
  await service.backup('full');
  await service.remove(id);
  service.restoreMissing(service.restorePoints().full[0].createdAt);
  assert.deepEqual(service.open(id).data.entry, entry);
  service.setEntry(id, service.open(id).info.revision, null);
  assert.equal(service.open(id).data.entry, undefined);
  assert.throws(() => service.setEntry(id, service.open(id).info.revision, { mode: 'table', columns: [77] }), /Tabelleneinstellung/);
  // A file written before this setting existed has none and stays readable.
  assert.equal(readPtdb(file).info.name.length > 0, true);
});

import { DEMOS as DEMOS2 } from '../../dist/domain/demos.js';
import { cardFields } from '../../dist/domain/entry.js';
import { nextStep } from '../../dist/domain/graph.js';

test('Karten: Felder der Karte, nächster Schritt mit Grund, Gültigkeit', () => {
  const b = DEMOS2.b.data('2026-12-06');
  assert.deepEqual(cardFields(b), [1, 2, 3], 'first three fields without a choice');
  assert.deepEqual(cardFields({ ...b, entry: { mode: 'cards', columns: [], card: [6, 1] } }), [1, 6], 'in table order');
  const row = (id) => b.rows.find((r) => r[0] === id);
  assert.equal(nextStep(b, row('NE4-001'), '2026-12-06'), null, 'a finished object has no next step');
  assert.equal(nextStep(b, row('NE4-002'), '2026-12-06').name, 'Abnahme', 'the first step that is not done');
  const blocked = nextStep(b, row('NE4-004'), '2026-12-06');
  assert.equal(blocked.name, 'Montage');
  assert.equal(blocked.state, 'blocked');
  assert.equal(blocked.blockers.gates.length, 1);
  assert.equal(nextStep(b, row('NE4-009'), '2026-12-06').name, 'GEE', 'process order: the first open step');
  assert.equal(validate({ ...b, entry: { mode: 'cards', columns: [], card: [1], narrowCards: false } }).entry.mode, 'cards');
  for (const bad of [{ card: [1, 1] }, { card: [99] }, { card: 'x' }, { narrowCards: 'ja' }]) assert.throws(() => validate({ ...b, entry: { mode: 'cards', columns: [], ...bad } }), /Tabelleneinstellung/);
});

test('Detailansicht: nur gültige Werte im Eingabelayout, bleibt erhalten', async (t) => {
  const b = DEMOS2.b.data('2026-12-06');
  assert.equal(validate({ ...b, entry: { mode: 'form', columns: [], detail: 'list' } }).entry.detail, 'list');
  assert.throws(() => validate({ ...b, entry: { mode: 'form', columns: [], detail: 'karte' } }), /Tabelleneinstellung/);
  const service = setup(t);
  const id = service.createExample('b');
  service.setEntry(id, service.open(id).info.revision, { mode: 'cards', columns: [], detail: 'list', narrowCards: false, card: [1] });
  assert.deepEqual(service.open(id).data.entry, { mode: 'cards', columns: [], card: [1], narrowCards: false, detail: 'list' });
});
