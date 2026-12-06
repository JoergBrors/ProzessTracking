import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { merge } from '../../dist/domain/delegation.js';
import { fieldGuide } from '../../dist/domain/guide.js';
import { AppService } from '../../dist/service/app-service.js';
import { listSets, projectDir } from '../../dist/service/backup.js';
import { readPtdb } from '../../dist/service/ptdb.js';
import { tempDir } from './helpers.mjs';

function setup(t) {
  const service = new AppService(tempDir());
  t.after(() => service.close());
  return service;
}
const HELP = { intro: 'Zusammenhänge', fields: [{ col: 6, text: 'Arbeiten im Gebäude <& "Montage">', values: 'Erledigt = fertig' }] };
const revision = (service, id) => service.open(id).info.revision;

test('eigene Erklärungen bleiben bei Sicherung, Kopie, Weitergabe und Wiederherstellung erhalten', async (t) => {
  const service = setup(t);
  const a = service.createDemo('A');
  service.setHelp(a, 1, HELP);
  assert.deepEqual(service.open(a).data.help, HELP);
  assert.equal(fieldGuide(service.open(a).data, 6).own, HELP.fields[0].text);
  assert.ok(fieldGuide(service.open(a).data, 6).requirements.includes('Planung muss erledigt sein'));
  const file = join(tempDir(), 'a.ptdb');
  service.exportProject(a, file, 'ptdb');
  assert.deepEqual(readPtdb(file).data.help, HELP);
  assert.deepEqual(service.open(service.duplicate(a)).data.help, HELP);
  assert.deepEqual(service.open(service.importCopy(file)).data.help, HELP);
  service.setValue(a, 0, 2, 'Neu');
  service.addColumn(a, revision(service, a), 'Zusatz', 'data');
  assert.deepEqual(service.open(a).data.help, HELP);
  await service.backup('full');
  await service.remove(a);
  service.restoreMissing(service.restorePoints().full[0].createdAt);
  assert.deepEqual(service.open(a).data.help, HELP);
  service.setHelp(a, revision(service, a), { intro: '  ', fields: [{ col: 6, text: '', values: '' }] });
  assert.equal(service.open(a).data.help, undefined);
  assert.throws(() => service.setHelp(a, revision(service, a), { intro: '', fields: [{ col: 99, text: 'x', values: '' }] }), /Erklärungen/);
});

// Demo columns: 0 ID, 3 Freigabe, 4 Begehung, 5 Planung, 6 Montage. Object NE4-002 (row 1) is completely open.
function returned(service, uuid, columns, changes) {
  const data = service.open(uuid).data;
  const original = [['NE4-002', ...columns.map((c) => data.rows[1][data.headers.indexOf(c)])]];
  return { project: uuid, columns, original, entry: [['NE4-002', ...columns.map((c, i) => changes[c] ?? original[0][i + 1])]] };
}

test('Rückimport: Vorgänger aus derselben Datei, Regelverstoß, Konflikt und unverändert', async (t) => {
  const service = setup(t);
  const a = service.createDemo('A');
  // Listed in the order that cannot be applied first to last.
  const columns = ['Planung', 'Begehung', 'Freigabe', 'Abnahme', 'Ort'];
  const back = returned(service, a, columns, { Planung: 'erledigt', Begehung: 'Erledigt', Freigabe: 'Erledigt', Abnahme: 'Erledigt', Ort: 'Aus der Datei' });
  service.setValue(a, 1, 2, 'Inzwischen geändert');
  const preview = service.previewDelegation(a, back);
  const state = Object.fromEntries(preview.map((c) => [c.column, c.state]));
  assert.deepEqual(state, { Planung: 'apply', Begehung: 'apply', Freigabe: 'apply', Abnahme: 'rejected', Ort: 'conflict' });
  assert.match(preview.find((c) => c.column === 'Abnahme').reason, /^Regel verletzt: Abnahme braucht: .*erledigt/);
  assert.equal(service.open(a).data.rows[1][3], 'Offen', 'a preview writes nothing');

  const before = revision(service, a);
  const safe = preview.filter((c) => c.state === 'apply').map((c) => c.key);
  assert.deepEqual(await service.applyDelegation(a, back, safe), { applied: 3, rejected: [] });
  const row = service.open(a).data.rows[1];
  assert.deepEqual([row[3], row[4], row[5], row[7], row[2]], ['Erledigt', 'Erledigt', 'Erledigt', 'Offen', 'Inzwischen geändert']);
  assert.equal(revision(service, a), before + 1);
  assert.ok(listSets(projectDir(service.backupRoot, a)).some((s) => s.manifest.revision === before), 'backed up before merging');

  // A conflict is applied only when named.
  const conflict = service.previewDelegation(a, back).find((c) => c.column === 'Ort');
  assert.equal((await service.applyDelegation(a, back, [conflict.key])).applied, 1);
  assert.equal(service.open(a).data.rows[1][2], 'Aus der Datei');
  assert.deepEqual(service.previewDelegation(a, back).map((c) => c.column), ['Abnahme']);
});

test('Rückimport: fremde Datei, andere Objekte und gelöschte Felder verändern nichts', async (t) => {
  const service = setup(t);
  const a = service.createDemo('A'), b = service.createDemo('B');
  const back = returned(service, a, ['Ort'], { Ort: 'X' });
  assert.throws(() => service.previewDelegation(b, back), /anderen Projekt/);
  assert.throws(() => service.previewDelegation(a, { ...back, entry: [['NE4-002']] }), /unvollständig/);
  const data = service.open(a).data;
  const added = merge(data, { ...back, entry: [...back.entry, ['NE4-001', 'Y'], ['NE4-999', 'Z']] }, null);
  assert.deepEqual(added.changes.map((c) => [c.objectId, c.state]), [['NE4-002', 'apply'], ['NE4-001', 'rejected'], ['NE4-999', 'rejected']]);
  assert.equal(added.applied, 1);
  const renamed = merge({ ...data, headers: data.headers.map((h) => (h === 'Ort' ? 'Stadt' : h)) }, back, null);
  assert.match(renamed.changes[0].reason, /Feld gibt es/);
});

test('Delegationsdatei: Deckblatt mit Erklärungen und Beispiel, nur Eingabezellen entsperrt', (t) => {
  const service = setup(t);
  const a = service.createDemo('A'), out = join(tempDir(), 'd.xlsx');
  service.setHelp(a, 1, HELP);
  const modes = service.open(a).data.headers.map((h) => (h === 'Montage' ? 'write' : h === 'Ort' ? 'omit' : 'read'));
  assert.throws(() => service.exportDelegation(a, out, [], modes), /mindestens ein Objekt/);
  assert.throws(() => service.exportDelegation(a, out, [0], modes.map(() => 'read')), /zum Ausfüllen/);
  service.exportDelegation(a, out, [1, 3], modes);
  const file = readFileSync(out).toString('utf8'); // stored, uncompressed
  for (const text of ['Zusammenhänge', 'Arbeiten im Gebäude &lt;&amp; &quot;Montage&quot;&gt;', 'Erledigt = fertig', 'Beispiel (erfundene Werte)', 'Planung muss erledigt sein', 'state="veryHidden"', '<sheetProtection sheet="1"']) {
    assert.ok(file.includes(text), text);
  }
  const entry = file.split('<worksheet')[2];
  const styles = [...entry.matchAll(/<c r="([A-Z]+)(\d+)" s="(\d)"/g)];
  const unlocked = styles.filter((m) => m[3] === '2').map((m) => m[1] + m[2]);
  assert.equal(unlocked.length, 2, 'one writable column, two objects: ' + unlocked);
  assert.ok(!entry.includes('Musterstadt'), 'omitted fields are not handed over');
  assert.equal(revision(service, a), 2, 'delegating does not change the project');
});

test('reservierte Nummern: Export reserviert, Rückgabe legt neue Objekte an, Fremdes wird abgewiesen', async (t) => {
  const service = setup(t);
  const b = service.createExample('b'), out = join(tempDir(), 'r.xlsx');
  const data = () => service.open(b).data;
  const modes = data().headers.map((h) => (h === 'Straße' || h === 'Wohneinheiten' ? 'write' : 'read'));
  assert.throws(() => service.exportDelegation(b, out, [0], modes, { count: 3, delegation: '' }), /Namen/);
  assert.throws(() => service.exportDelegation(b, out, [0], modes, { count: 501, delegation: 'X' }), /1 bis 500/);
  const rev = revision(service, b);
  service.exportDelegation(b, out, [0, 1], modes, { count: 3, delegation: 'Team Nord' });
  assert.equal(revision(service, b), rev + 1, 'a reservation changes the project');
  const file = readFileSync(out).toString('utf8');
  for (const id of ['NE4-051', 'NE4-052', 'NE4-053']) assert.ok(file.includes(id), id);
  assert.ok(file.includes('Team Nord'));
  const counter = () => data().defs.counters[0];
  assert.deepEqual([counter().last, counter().reservations[0].from, counter().reservations[0].to], [53, 51, 53]);
  assert.throws(() => service.exportDelegation(b, out, [0], modes, { count: 2, delegation: 'Team Nord' }), /besteht schon/);

  const columns = ['Straße', 'Wohneinheiten'];
  const row = (id) => [id, ...columns.map((c) => data().rows[Number(id.slice(4)) - 1][data().headers.indexOf(c)])];
  const back = {
    project: b, columns, reservation: { delegation: 'Team Nord', counter: 'objekt' },
    original: [row('NE4-001'), row('NE4-002')],
    entry: [row('NE4-001'), row('NE4-002'), ['NE4-051', 'Neue Straße', '7'], ['NE4-052', '', ''], ['NE4-053', 'Zweite', 'abc'], ['NE4-077', 'Fremd', '3']],
  };
  const preview = service.previewDelegation(b, back);
  const created = Object.fromEntries(preview.filter((c) => c.column === '(neues Objekt)').map((c) => [c.objectId, c]));
  assert.deepEqual(Object.keys(created).sort(), ['NE4-051', 'NE4-053', 'NE4-077'], 'an unused reserved number is no object');
  assert.equal(created['NE4-077'].state, 'rejected');
  assert.match(created['NE4-077'].reason, /außerhalb/);
  assert.equal(created['NE4-051'].state, 'apply');
  assert.equal(created['NE4-053'].state, 'rejected');
  assert.match(created['NE4-053'].reason, /Keine Zahl/);
  assert.equal(data().rows.length, 50, 'a preview writes nothing');

  const result = await service.applyDelegation(b, back, [created['NE4-051'].key]);
  assert.equal(result.applied, 1);
  const rows = data().rows;
  assert.equal(rows.length, 51);
  assert.deepEqual([rows[50][0], rows[50][1], rows[50][3]], ['NE4-051', 'Neue Straße', '7']);
  assert.deepEqual(counter().reservations[0].used, [51]);
  // Applying the same return again must not create the object twice.
  assert.equal(service.previewDelegation(b, back).some((c) => c.objectId === 'NE4-051'), false);
  // The main counter keeps skipping the reserved block.
  service.addObject(b, revision(service, b), '', 'Neu');
  assert.equal(data().rows[51][0], 'NE4-054');
});
