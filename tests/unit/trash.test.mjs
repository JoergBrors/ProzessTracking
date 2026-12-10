// Object management: delete, trash, restore, purge and protection against old files (ADR 0030).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import { AppService } from '../../dist/service/app-service.js';
import { listSets, projectDir } from '../../dist/service/backup.js';
import { readPtdb } from '../../dist/service/ptdb.js';
import { tempDir } from './helpers.mjs';

function setup(t, dir = tempDir()) {
  const service = new AppService(dir);
  t.after(() => service.close());
  return service;
}
const revision = (s, id) => s.open(id).info.revision;
const data = (s, id) => s.open(id).data;
const ids = (s, id) => data(s, id).rows.map((r) => r[data(s, id).id]);
const identity = (s, id, object) => new Map(s.repo.identities(id).objects).get(object);
const del = (s, id, objects) => s.deleteObjects(id, revision(s, id), objects);
const uuidsInTrash = (s, id) => s.listTrash(id).map((e) => e.uuid);

test('Einzellöschung: Sicherung, Papierkorb, Historie und Wiederherstellung mit alter Identität', async (t) => {
  const service = setup(t);
  const a = service.createDemo('A');
  const before = data(service, a).rows[1].slice(), uuid = identity(service, a, 'NE4-002'), all = ids(service, a);
  assert.equal((await del(service, a, ['NE4-002'])).deleted, 1);
  assert.deepEqual(ids(service, a), all.filter((x) => x !== 'NE4-002'));
  assert.deepEqual(service.listTrash(a).map((e) => e.id), ['NE4-002']);
  assert.ok(listSets(projectDir(service.backupRoot, a)).length, 'safety copy');
  const last = service.history(a).at(-1);
  assert.deepEqual([last.event, last.object, last.objectId], ['Objekt gelöscht', 'NE4-002', uuid]);

  const result = await service.restoreObjects(a, revision(service, a), uuidsInTrash(service, a));
  assert.equal(result.restored, 1);
  assert.deepEqual(data(service, a).rows[1], before, 'same place, same values');
  assert.equal(identity(service, a, 'NE4-002'), uuid, 'stable identity');
  assert.deepEqual(service.listTrash(a), []);
  assert.equal(service.history(a).at(-1).event, 'Objekt wiederhergestellt');
});

test('Gesamtlöschung lässt Prozess, Felder und Konfiguration stehen; Mehrfachwiederherstellung', async (t) => {
  const service = setup(t);
  const b = service.createExample('b');
  const before = data(service, b);
  await del(service, b, ids(service, b));
  const empty = data(service, b);
  assert.equal(empty.rows.length, 0);
  for (const key of ['headers', 'steps', 'defs', 'help', 'layout', 'entry']) assert.deepEqual(empty[key], before[key], key);
  assert.equal(service.listTrash(b).length, before.rows.length);
  await service.restoreObjects(b, revision(service, b), uuidsInTrash(service, b));
  assert.deepEqual(data(service, b).rows, before.rows);
});

test('Auswirkungen werden genannt, abhängige Objekte bleiben, Verknüpfungen kommen zurück', async (t) => {
  const service = setup(t);
  const a = service.createDemo('A');
  const rel = { v: 1, blocks: [{ id: 'B1', name: 'Block' }], blockOf: { 'NE4-001': 'B1' }, links: [{ from: 'NE4-001', to: 'NE4-002', type: 'EA', lag: 0 }] };
  service.setRelations(a, revision(service, a), rel);
  const modes = data(service, a).headers.map((h) => (h === 'Ort' ? 'write' : 'read'));
  service.exportDelegation(a, join(tempDir(), 'd.xlsx'), [0], modes, undefined, { recipient: 'Team Nord' });
  const effects = service.previewDelete(a, ['NE4-001']);
  assert.deepEqual(effects.dependents.map((d) => d.id), ['NE4-002']);
  assert.deepEqual([effects.links, effects.blocks, effects.delegations[0].recipient], [1, 1, 'Team Nord']);
  assert.equal(data(service, a).rows[0][0], 'NE4-001', 'the preview writes nothing');

  await del(service, a, ['NE4-001']);
  assert.ok(ids(service, a).includes('NE4-002'), 'the dependent object is not deleted');
  assert.deepEqual(data(service, a).rel.links, []);
  await service.restoreObjects(a, revision(service, a), uuidsInTrash(service, a));
  assert.deepEqual(data(service, a).rel.links, rel.links);
  assert.deepEqual(data(service, a).rel.blockOf, rel.blockOf);
});

test('endgültig löschen, ID-Schutz beim Anlegen, veralteter Stand und unbekannte Objekte', async (t) => {
  const service = setup(t);
  const a = service.createDemo('A');
  const stale = revision(service, a);
  await del(service, a, ['NE4-001', 'NE4-002']);
  await assert.rejects(() => service.deleteObjects(a, stale, ['NE4-003']), /inzwischen geändert/);
  await assert.rejects(() => del(service, a, ['gibt-es-nicht']), /gibt es nicht/);
  assert.throws(() => service.addObject(a, revision(service, a), 'NE4-001', 'Neu'), /Papierkorb/);
  const first = service.listTrash(a).find((e) => e.id === 'NE4-001');
  await service.purgeObjects(a, revision(service, a), [first.uuid]);
  assert.deepEqual(service.listTrash(a).map((e) => e.id), ['NE4-002']);
  assert.equal(data(service, a).trash.find((x) => x.id === 'NE4-001').values, undefined, 'no content stays');
  assert.equal(service.history(a).at(-1).event, 'Objekt endgültig gelöscht');
  await assert.rejects(() => service.restoreObjects(a, revision(service, a), [first.uuid]), /Papierkorb/);
  service.addObject(a, revision(service, a), 'NE4-001', 'bewusst neu');
});

test('Abbruch während des Löschens ändert nichts', async (t) => {
  const service = setup(t);
  const a = service.createDemo('A');
  const before = JSON.stringify(data(service, a));
  service.fault = (point) => { if (point === 'trash-inside') throw Error('Abbruch'); };
  await assert.rejects(() => del(service, a, ['NE4-001']), /Abbruch/);
  assert.equal(JSON.stringify(data(service, a)), before);
});

test('Papierkorb reist mit .ptdb und Kopie; Datenbankschema bleibt unverändert', async (t) => {
  const dir = tempDir(), service = setup(t, dir);
  const a = service.createDemo('A');
  await del(service, a, ['NE4-002']);
  const file = join(tempDir(), 'a.ptdb');
  service.exportProject(a, file, 'ptdb');
  assert.deepEqual(readPtdb(file).data.trash.map((x) => x.id), ['NE4-002']);
  const copy = service.importCopy(file);
  assert.deepEqual(service.listTrash(copy).map((e) => e.id), ['NE4-002']);
  const db = new DatabaseSync(file, { readOnly: true });
  assert.equal(db.prepare('PRAGMA user_version').get().user_version, 2);
  db.close();
  await service.remove(a);
  assert.equal(service.repo.meta('trash:' + a), null);
});

// ---------- old files must not bring deleted objects back ----------
function handout(service, uuid, rows, columns, reserve) {
  const d = data(service, uuid);
  const modes = d.headers.map((h) => (columns.includes(h) ? 'write' : 'read'));
  const { id } = service.exportDelegation(uuid, join(tempDir(), 'h.xlsx'), rows, modes, reserve);
  const issued = data(service, uuid).issued.find((i) => i.id === id);
  const original = issued.objects.map((o, i) => [o, ...issued.values[i]]);
  return { project: uuid, delegation: id, columns, original, entry: original.map((l) => l.slice()), keys: original.map(() => ''), fresh: issued.fresh ?? [] };
}
/** Adds a filled empty row of the handout to the returned file. */
const fill = (back, n, line) => { back.entry.push(line); back.keys.push(back.fresh[n]); };
const preview = (s, p, back) => s.previewDelegation(p, back);
const apply = (s, p, back) => s.applyDelegation(p, back, preview(s, p, back).filter((c) => c.state === 'apply').map((c) => c.key));
const NEW = '(neues Objekt)';

test('neue Objekte über leere Zeilen: anlegen, wiederholt einlesen, erweitern – ohne Dubletten', async (t) => {
  const service = setup(t);
  const a = service.createDemo('A');
  const count = ids(service, a).length;
  const back = handout(service, a, [], ['Name', 'Ort'].filter((h) => data(service, a).headers.includes(h)), { blank: 3 });
  assert.equal(back.fresh.length, 3);
  const width = back.columns.length;
  const line = (id, ...values) => [id, ...Array.from({ length: width }, (_, i) => values[i] ?? '')];
  fill(back, 0, line('NEU-1', 'Erstes'));
  fill(back, 1, line('', ''));
  assert.deepEqual(preview(service, a, back).map((c) => [c.objectId, c.column, c.state]), [['NEU-1', NEW, 'apply']]);
  await apply(service, a, back);
  assert.equal(ids(service, a).length, count + 1);
  assert.equal(service.history(a).at(-1).object, 'NEU-1');
  assert.deepEqual(preview(service, a, back), [], 'the same file again changes nothing');

  // the delegate extends the file: one value changed, one more object
  back.entry[0][1] = 'Erstes, geändert';
  fill(back, 2, line('NEU-2', 'Zweites'));
  const next = preview(service, a, back);
  assert.deepEqual(next.map((c) => c.objectId), ['NEU-1', 'NEU-2']);
  assert.equal(next[0].column, back.columns[0]);
  await service.applyDelegation(a, back, next.map((c) => c.key));
  assert.equal(ids(service, a).length, count + 2);

  // an overwritten id in an already used row stays the same object
  back.entry[0][0] = 'NEU-9';
  assert.deepEqual(preview(service, a, back), []);
});

test('neue Objekte: fehlende ID, Dublette und möglicher Namensvetter', async (t) => {
  const service = setup(t);
  const a = service.createDemo('A');
  const d = data(service, a), name = d.headers[d.label];
  const back = handout(service, a, [], [name], { blank: 4 });
  fill(back, 0, ['', 'Ohne Nummer']);
  fill(back, 1, ['NE4-001', 'Doppelt']);
  fill(back, 2, ['NEU-1', d.rows[0][d.label]]);
  fill(back, 3, ['NEU-1', 'Nochmal']);
  const changes = preview(service, a, back);
  assert.deepEqual(changes.map((c) => c.state), ['rejected', 'rejected', 'conflict', 'rejected']);
  assert.match(changes[0].reason, /fehlt/);
  assert.match(changes[1].reason, /Dublette/);
  assert.match(changes[2].reason, /Mögliche Dublette/);
  assert.match(changes[3].reason, /mehrfach/);
  assert.equal(new Set(changes.map((c) => c.key)).size, 4, 'every line can be chosen on its own');
});

test('alte Delegationsdateien legen gelöschte Objekte nicht wieder an', async (t) => {
  const service = setup(t);
  const a = service.createDemo('A');
  const name = data(service, a).headers[data(service, a).label];
  const old = handout(service, a, [1], [name]);
  old.entry[0][1] = 'aus alter Datei';
  const blank = handout(service, a, [], [name], { blank: 1 });
  fill(blank, 0, ['NE4-002', 'wieder da?']);
  await del(service, a, ['NE4-002']);
  const count = ids(service, a).length;
  for (const back of [old, blank]) {
    const [change] = preview(service, a, back);
    assert.equal(change.state, 'rejected');
    assert.match(change.reason, /Papierkorb/);
    await service.applyDelegation(a, back, [change.key]);
  }
  assert.equal(ids(service, a).length, count);
  await service.purgeObjects(a, revision(service, a), uuidsInTrash(service, a));
  assert.match(preview(service, a, blank)[0].reason, /endgültig gelöscht/);
  // deliberately created again under the same id: the old file does not write into the new object
  service.addObject(a, revision(service, a), 'NE4-002', 'neues Objekt');
  const [change] = preview(service, a, old);
  assert.equal(change.state, 'rejected');
  assert.match(change.reason, /neu angelegt/);
});

test('Delegation aus einem Bestand ohne neue Angaben bleibt lesbar', async (t) => {
  const service = setup(t);
  const a = service.createDemo('A');
  const name = data(service, a).headers[data(service, a).label];
  const back = handout(service, a, [1], [name]);
  service.repo.saveIssued(a, data(service, a).issued.map(({ uuids, fresh, created, ...old }) => old));
  back.entry[0][1] = 'neu';
  delete back.keys;
  assert.equal((await apply(service, a, back)).applied, 1);
});

test('Massenlöschung steht als ein Eintrag mit allen IDs in der Historie', async (t) => {
  const service = setup(t);
  const a = service.createDemo('A');
  for (let i = 0; i < 101; i++) service.addObject(a, revision(service, a), 'M-' + i, 'x');
  const before = service.history(a).length, all = ids(service, a);
  await del(service, a, all);
  const added = service.history(a).slice(before);
  assert.deepEqual(added.map((e) => [e.event, e.object]), [['Objekt gelöscht', `${all.length} Objekte`]]);
  assert.ok(added[0].after.includes('M-100'));
});

test('offene Datei: beliebig viele Zeilen ohne Schlüssel, ohne vorbereitete Zeilen, wiederholt ohne Dubletten', async (t) => {
  const service = setup(t);
  const a = service.createDemo('A');
  const d = data(service, a), name = d.headers[d.label], count = d.rows.length, out = join(tempDir(), 'o.xlsx');
  const modes = d.headers.map((h) => (h === name ? 'write' : 'read'));
  const { id } = service.exportDelegation(a, out, [], modes, { blank: 0, open: true });
  const xml = readFileSync(out).toString('utf8');
  assert.match(xml, /<col min="1" max="1"[^>]* style="2"/, 'the id column stays writable below the last row');
  const back = { project: a, delegation: id, columns: [name], original: [], entry: Array.from({ length: 250 }, (_, i) => ['O-' + i, 'Objekt ' + i]) };
  assert.equal((await apply(service, a, back)).applied, 250);
  back.entry.push(['O-250', 'Nachtrag']);
  assert.deepEqual(preview(service, a, back).map((c) => c.objectId), ['O-250']);
  await apply(service, a, back);
  assert.equal(ids(service, a).length, count + 251);
});
