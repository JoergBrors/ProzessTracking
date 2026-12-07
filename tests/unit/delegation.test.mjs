import { satisfied } from '../../dist/domain/rules.js';
import { masterSheets, projectFromMaster } from '../../dist/domain/v2/master.js';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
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
  const modes = data.headers.map((h) => (columns.includes(h) ? 'write' : 'read'));
  const { id } = service.exportDelegation(uuid, join(tempDir(), 'h.xlsx'), [1], modes);
  const original = [['NE4-002', ...columns.map((c) => data.rows[1][data.headers.indexOf(c)])]];
  return { project: uuid, delegation: id, columns, original, entry: [['NE4-002', ...columns.map((c, i) => changes[c] ?? original[0][i + 1])]] };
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
  const demo = service.open(a).data, col = demo.headers.indexOf('Montage');
  const fillable = [1, 3].filter((r) => demo.rows[r][col] !== 'Offen' || demo.steps.find((x) => x.col === col).deps.every((d) => satisfied(demo, demo.rows[r], d))).length;
  assert.equal(unlocked.length, fillable, 'one writable column, only objects whose predecessor is done: ' + unlocked);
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
  const issued = service.exportDelegation(b, out, [0, 1], modes, { count: 3, delegation: 'Team Nord' }).id;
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
    project: b, delegation: issued, columns, reservation: { delegation: 'Team Nord', counter: 'objekt' },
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

// F01: the returned file is never the authority about what was handed out.
test('Manipulation: Ausgangswerte, Spalten, Objekte und Reservierung aus der Datei erweitern den Umfang nicht', async (t) => {
  const service = setup(t);
  const a = service.createDemo('A');
  const back = returned(service, a, ['Ort'], { Ort: 'Neu' });
  const rows = () => service.open(a).data.rows;
  // 1. unknown or missing delegation id
  assert.throws(() => service.previewDelegation(a, { ...back, delegation: '' }), /nicht ausgegeben/);
  assert.throws(() => service.previewDelegation(a, { ...back, delegation: 'erfunden' }), /nicht ausgegeben/);
  // 2. forged handed-out value: the entered value is still compared with the stored baseline
  const forged = { ...back, original: [['NE4-002', 'Neu']], entry: [['NE4-002', 'Neu']] };
  assert.equal(service.previewDelegation(a, forged).filter((c) => c.state === 'apply').length, 1);
  // 3. an extra column claimed as editable is ignored; a baseline column that was removed is refused
  const wide = { ...back, columns: ['Ort', 'Montage'], original: [['NE4-002', 'x', 'y']], entry: [['NE4-002', 'Neu', 'Erledigt']] };
  assert.deepEqual(service.previewDelegation(a, wide).map((c) => c.column), ['Ort']);
  assert.throws(() => service.previewDelegation(a, { ...back, columns: ['Montage'], original: [['NE4-002', 'x']], entry: [['NE4-002', 'x']] }), /Spalten/);
  // 4. an object that was not delegated stays untouched even if the file lists it as handed out
  const other = { ...back, original: [['NE4-002', 'a'], ['NE4-001', 'b']], entry: [['NE4-002', 'Neu'], ['NE4-001', 'Fremd']] };
  const preview = service.previewDelegation(a, other);
  assert.deepEqual(preview.map((c) => [c.objectId, c.state]), [['NE4-002', 'apply'], ['NE4-001', 'rejected']]);
  await service.applyDelegation(a, other, preview.map((c) => c.key));
  assert.notEqual(rows()[0][2], 'Fremd');
  // 5. a reservation invented in the file is not honoured
  const invented = { ...back, reservation: { delegation: 'Ich', counter: 'objekt' }, entry: [['NE4-002', 'Neu'], ['NE4-900', 'Neu']] };
  assert.equal(service.previewDelegation(a, invented).find((c) => c.objectId === 'NE4-900').state, 'rejected');
  // the baseline survives a restart of the repository data and a copy
  assert.equal(service.open(a).data.issued.length, 1);
  assert.equal(service.open(service.duplicate(a)).data.issued.length, 1);
});

// F03: a new object without a valid reservation is rejected visibly.
test('Neue Objekte ohne Reservierung oder mit ungültiger Nummer werden sichtbar abgewiesen', async (t) => {
  const service = setup(t);
  const b = service.createExample('b'), out = join(tempDir(), 'r.xlsx');
  const data = () => service.open(b).data;
  const modes = data().headers.map((h) => (h === 'Straße' ? 'write' : 'read'));
  const plain = service.exportDelegation(b, out, [0], modes).id; // no reservation
  const columns = ['Straße'];
  const entry = [['NE4-001', 'Alt'], ['NE4-077', 'Neu ohne Reservierung']];
  const none = { project: b, delegation: plain, columns, original: [], entry };
  const preview = service.previewDelegation(b, none);
  assert.equal(preview.find((c) => c.objectId === 'NE4-077').state, 'rejected');
  assert.equal((await service.applyDelegation(b, none, preview.map((c) => c.key))).applied, 1, 'only the existing object changes');
  assert.equal(data().rows.length, 50);
  // with a reservation: wrong step, closed and repeated numbers
  const withRes = service.exportDelegation(b, out, [0], modes, { count: 2, delegation: 'Team' }).id;
  const ids = ['NE4-051', 'NE4-052'];
  const good = { project: b, delegation: withRes, columns, original: [], entry: [[ids[0], 'A'], [ids[0], 'Doppelt']] };
  const dup = service.previewDelegation(b, good).filter((c) => c.objectId === ids[0]);
  assert.ok(dup.every((c) => c.state === 'rejected') && dup.some((c) => /mehrfach/.test(c.reason)));
  const c0 = data().defs.counters[0];
  service.setDefinitions(b, revision(service, b), { ...data().defs, counters: [{ ...c0, reservations: c0.reservations.map((r) => ({ ...r, closed: true })) }] });
  const closed = service.previewDelegation(b, { ...good, entry: [[ids[1], 'B']] });
  assert.match(closed.find((c) => c.objectId === ids[1]).reason, /geschlossen/);
  // the reservation was removed from the number range: every new object is rejected, none disappears silently
  service.setDefinitions(b, revision(service, b), { ...data().defs, counters: [{ ...c0, reservations: [] }] });
  const gone = service.previewDelegation(b, { ...good, entry: [[ids[1], 'B']] });
  assert.equal(gone.find((c) => c.objectId === ids[1]).state, 'rejected');
  assert.match(gone.find((c) => c.objectId === ids[1]).reason, /eservierung/);
});

// F07: failure injection at every interruption point of publishing a delegation file.
test('Ausgabe: Fehler an jedem Unterbrechungspunkt verliert keine Baseline und vergibt keine Nummer doppelt', async (t) => {
  for (const point of ['after-file', 'after-prepare', 'after-publish']) {
    const service = setup(t);
    const b = service.createExample('b'), out = join(tempDir(), 'r.xlsx');
    const data = () => service.open(b).data;
    const modes = data().headers.map((h) => (h === 'Straße' ? 'write' : 'read'));
    service.fault = (p) => { if (p === point) throw new Error('Unterbrechung ' + point); };
    assert.throws(() => service.exportDelegation(b, out, [0], modes, { count: 3, delegation: 'Team' }), /Export fehlgeschlagen/, point);
    service.fault = undefined;
    const issued = data().issued ?? [];
    const counter = () => data().defs.counters[0];
    if (point === 'after-file') {
      assert.equal(issued.length, 0, 'nothing stored before the baseline');
      assert.equal(counter().reservations.length, 0, 'no reservation without baseline');
      assert.equal(existsSync(out), false);
    } else if (point === 'after-prepare') {
      assert.equal(existsSync(out), false, 'file was not published');
      assert.equal(issued.at(-1).state, 'failed');
      assert.equal(counter().reservations[0].closed, true, 'reservation closed, numbers burnt');
    } else {
      assert.equal(existsSync(out), true, 'the file was published');
      assert.equal(issued.at(-1).state, 'prepared', 'crash before the confirmation: still usable');
      const back = { project: b, delegation: issued.at(-1).id, columns: ['Straße'], original: [], entry: [['NE4-001', 'Neu']] };
      assert.equal(service.previewDelegation(b, back).length, 1);
    }
    // a failed baseline is refused on return; a new hand-out never reuses a burnt number
    if (point === 'after-prepare') assert.throws(() => service.previewDelegation(b, { project: b, delegation: issued.at(-1).id, columns: ['Straße'], original: [], entry: [] }), /nie ausgegeben/);
    const burnt = counter().last;
    const second = service.exportDelegation(b, join(tempDir(), 'z.xlsx'), [0], modes, { count: 2, delegation: 'Team Zwei' });
    assert.ok(second.id);
    const fresh = counter().reservations.find((r) => r.delegation === 'Team Zwei');
    assert.ok(fresh.from > burnt || point === 'after-file', point + ': no overlap with burnt numbers');
    assert.equal(data().issued.at(-1).state, 'issued');
  }
});

test('Zwischenstände: dieselbe Datei erneut zurücklesen, auch mit zurückgesetztem Wert', async (t) => {
  const service = setup(t);
  const a = service.createDemo('A');
  const first = returned(service, a, ['Ort'], { Ort: 'Zwischenstand' });
  const original = first.original[0][1];
  const apply = async (file) => service.applyDelegation(a, file, service.previewDelegation(a, file).filter((c) => c.state === 'apply').map((c) => c.key));
  assert.equal((await apply(first)).applied, 1);
  const second = { ...first, entry: [[first.entry[0][0], original]] };
  assert.deepEqual(service.previewDelegation(a, second).map((c) => [c.after, c.state]), [[original, 'conflict']], 'a set-back is not preselected (review CR-13)');
  assert.equal((await service.applyDelegation(a, second, service.previewDelegation(a, second).map((c) => c.key))).applied, 1, 'chosen on purpose it is applied');
  assert.equal(service.open(a).data.rows[1][2], original);
  const row = service.delegations(a)[0];
  assert.deepEqual(row.returns.map((z) => [z.no, z.lines.length, z.lines[0].result]), [[1, 1, 'übernommen'], [2, 1, 'übernommen']]);
  const issued = service.open(a).data.issued[0];
  assert.equal(issued.values[0][0], original, 'the handed-out state never changes');
});

test('Rückläufer: identisch ändert nichts, ein älterer ist nicht vorausgewählt', async (t) => {
  const service = setup(t);
  const a = service.createDemo('A');
  const first = returned(service, a, ['Ort'], { Ort: 'Stand 1' });
  const second = { ...first, entry: [[first.entry[0][0], 'Stand 2']] };
  const apply = async (file) => service.applyDelegation(a, file, service.previewDelegation(a, file).filter((c) => c.state !== 'rejected').map((c) => c.key)); // doubtful values are chosen on purpose
  await apply(first);
  await apply(second);
  assert.deepEqual(service.previewDelegation(a, second), [], 'identical return');
  const rev = revision(service, a);
  assert.equal((await service.applyDelegation(a, second, [])).applied, 0);
  assert.equal(revision(service, a), rev, 'identical return writes nothing');
  const old = service.previewDelegation(a, first);
  assert.deepEqual(old.map((c) => c.state), ['conflict']);
  assert.match(old[0].reason, /Älterer Rückläufer/);
  const early = service.previewDelegation(a, { ...second, entry: [[first.entry[0][0], 'nie gelesen']], modified: '2000-01-01T00:00:00.000Z' });
  assert.equal(early[0].state, 'conflict', 'a field returned before is not preselected without proof that the file is newer (CR-23)');
});

test('Rückgabe ist eine Transaktion: ein Fehler beim Speichern ändert weder Werte noch Vergleichsstand noch Historie', async (t) => {
  const service = setup(t);
  const a = service.createDemo('A');
  const back = returned(service, a, ['Ort'], { Ort: 'Neu' });
  const state = () => JSON.stringify([service.open(a).data, service.history(a)]);
  const before = state(), keys = service.previewDelegation(a, back).map((c) => c.key);
  service.fault = (point) => { if (point === 'apply-inside') throw Error('Abbruch'); };
  await assert.rejects(() => service.applyDelegation(a, back, keys), /Abbruch/);
  service.fault = undefined;
  assert.equal(state(), before);
});

test('Historie vollständig, auch in der Master-Excel mit sehr großer Delegation', async (t) => {
  const service = setup(t);
  const a = service.createDemo('A');
  const back = returned(service, a, ['Ort'], { Ort: 'x' });
  for (let n = 1; n <= 120; n++) {
    const file = { ...back, entry: [[back.entry[0][0], 'Stand ' + n]] };
    await service.applyDelegation(a, file, service.previewDelegation(a, file).map((c) => c.key));
  }
  const data = service.open(a).data;
  assert.equal(data.issued[0].returns.length, 120);
  const big = { ...data, issued: [{ ...data.issued[0], objects: Array.from({ length: 3000 }, (_, i) => 'OBJEKT-' + i), values: Array.from({ length: 3000 }, () => ['x'.repeat(30)]), base: undefined }] };
  delete big.issued[0].base;
  const sheets = masterSheets(big, { id: a, name: 'A', revision: 1 });
  assert.ok(Object.values(sheets).every((rows) => rows.every((r) => r.every((c) => String(c).length <= 32000))), 'no cell beyond the Excel limit');
  assert.equal(sheets['Delegationshistorie'].length, 121);
  const copy = projectFromMaster(sheets).data;
  assert.deepEqual(copy.issued[0].values, big.issued[0].values);
  assert.deepEqual(copy.issued[0].returns, big.issued[0].returns);
});
