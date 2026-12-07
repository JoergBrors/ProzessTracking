import assert from 'node:assert/strict';
import { join } from 'node:path';
import test from 'node:test';
import { depthOf, emptyRelations, objectsIn, outline, removeBlock, validateRelations, wouldCycle } from '../../dist/domain/v2/relations.js';
import { AppService } from '../../dist/service/app-service.js';
import { readPtdb } from '../../dist/service/ptdb.js';
import { tempDir } from './helpers.mjs';

const ids = ['A', 'B', 'C', 'D'];
const rel = (over = {}) => ({ ...emptyRelations(), ...over });

test('Struktur: Themenblöcke und Abhängigkeiten werden geprüft', () => {
  const ok = rel({ blocks: [{ id: 'b1', name: 'Bau' }, { id: 'b2', name: 'Montage', parent: 'b1' }], blockOf: { A: 'b2', B: 'b1' }, links: [{ from: 'A', to: 'B', type: 'EA', lag: 2 }] });
  assert.doesNotThrow(() => validateRelations(ok, ids));
  const bad = (r, re) => assert.throws(() => validateRelations(r, ids), re);
  bad(rel({ blocks: [{ id: 'b1', name: 'X' }, { id: 'b1', name: 'Y' }] }), /mehrfach/);
  bad(rel({ blocks: [{ id: 'b1', name: 'X', parent: 'nix' }] }), /Obergruppe/);
  bad(rel({ blocks: [{ id: 'b1', name: 'X', parent: 'b2' }, { id: 'b2', name: 'Y', parent: 'b1' }] }), /zyklisch|tief/);
  bad(rel({ blockOf: { Z: 'b1' }, blocks: [{ id: 'b1', name: 'X' }] }), /Objekt Z/);
  bad(rel({ blockOf: { A: 'b9' } }), /Themenblock b9/);
  bad(rel({ links: [{ from: 'A', to: 'Q', type: 'EA', lag: 0 }] }), /Objekt gibt es nicht/);
  bad(rel({ links: [{ from: 'A', to: 'B', type: 'XX', lag: 0 }] }), /Typ/);
  bad(rel({ links: [{ from: 'A', to: 'B', type: 'EA', lag: 1.5 }] }), /Versatz/);
  bad(rel({ links: [{ from: 'A', to: 'A', type: 'EA', lag: 0 }] }), /Zyklus/);
  bad(rel({ links: [{ from: 'A', to: 'B', type: 'EA', lag: 0 }, { from: 'A', to: 'B', type: 'AA', lag: 0 }] }), /mehrfach/);
  bad(rel({ links: [{ from: 'A', to: 'B', type: 'EA', lag: 0 }, { from: 'B', to: 'C', type: 'EA', lag: 0 }, { from: 'C', to: 'A', type: 'EA', lag: 0 }] }), /Zyklus/);
  assert.equal(wouldCycle([{ from: 'A', to: 'B' }, { from: 'B', to: 'C' }], 'C', 'A'), true);
  assert.equal(wouldCycle([{ from: 'A', to: 'B' }], 'A', 'C'), false);
});

test('Struktur: Gliederungsnummern, Tiefe, Objekte je Block, Block entfernen', () => {
  const r = rel({ blocks: [{ id: 'b1', name: 'Bau' }, { id: 'b2', name: 'Montage', parent: 'b1' }, { id: 'b3', name: 'Planung' }, { id: 'b4', name: 'Kabel', parent: 'b2' }], blockOf: { A: 'b4', B: 'b1', C: 'b3' } });
  assert.deepEqual([...outline(r.blocks)], [['b1', '1'], ['b2', '1.1'], ['b4', '1.1.1'], ['b3', '2']]);
  assert.equal(depthOf(r.blocks, 'b4'), 3);
  assert.deepEqual(objectsIn(r, 'b1').sort(), ['A', 'B']);
  const without = removeBlock(r, 'b2');
  assert.equal(without.blocks.find((b) => b.id === 'b4').parent, 'b1', 'sub-blocks move up');
  assert.doesNotThrow(() => validateRelations(without, ids));
  assert.equal(removeBlock(r, 'b1').blocks.find((b) => b.id === 'b2').parent, undefined);
});

test('Struktur im Dienst: speichern, Sicherung/Weitergabe, UUID-Erhalt, ungültig ändert nichts', (t) => {
  const service = new AppService(tempDir());
  t.after(() => { try { service.close(); } catch { /* closed */ } });
  const uuid = service.createExample('b');
  const revision = () => service.repo.info(uuid).revision;
  const r = rel({ blocks: [{ id: 'b1', name: 'Straße 1' }], blockOf: { 'NE4-001': 'b1' }, links: [{ from: 'NE4-001', to: 'NE4-002', type: 'EA', lag: 1 }] });
  service.setRelations(uuid, revision(), r);
  assert.deepEqual(service.repo.data(uuid).rel, r);
  const before = revision();
  assert.throws(() => service.setRelations(uuid, before, rel({ links: [{ from: 'NE4-001', to: 'NE4-999', type: 'EA', lag: 0 }] })), /gibt es nicht/);
  assert.equal(revision(), before);
  const file = join(tempDir(), 's.ptdb');
  service.exportProject(uuid, file, 'ptdb');
  assert.deepEqual(readPtdb(file).data.rel, r);
  // Adding an object keeps the structure.
  service.addObject(uuid, revision(), '', 'Neu');
  assert.deepEqual(service.repo.data(uuid).rel, r);
  service.setRelations(uuid, revision(), null);
  assert.equal(service.repo.data(uuid).rel, undefined);
});
