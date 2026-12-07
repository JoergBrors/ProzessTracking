// Regression for the performance findings of phase P: long dependency chains and many objects must neither overflow the stack nor run quadratically.
import assert from 'node:assert/strict';
import test from 'node:test';
import { checkMaster } from '../../dist/domain/v2/contract.js';
import { masterSheets } from '../../dist/domain/v2/master.js';
import { hasCycle, validateRelations } from '../../dist/domain/v2/relations.js';

const N = 20000;
const ids = Array.from({ length: N }, (_, i) => 'P-' + String(i + 1).padStart(6, '0'));
const chain = ids.slice(1).map((o, i) => ({ from: ids[i], to: o, type: 'EA', lag: 0 }));
const rel = (links) => ({ v: 1, blocks: [], blockOf: {}, links });

test('Abhängigkeiten: Kette mit 20000 Gliedern ist zyklenfrei, ohne Stapelüberlauf', () => {
  assert.equal(hasCycle(chain), false);
  const start = Date.now();
  validateRelations(rel(chain), ids);
  assert.ok(Date.now() - start < 3000, 'validation of 20000 links is linear (was quadratic)');
});

test('Abhängigkeiten: Zyklus wird erkannt und die schließende Verbindung genannt', () => {
  const links = [...chain.slice(0, 500), { from: ids[500], to: ids[10], type: 'EA', lag: 0 }, ...chain.slice(500, 600)];
  assert.equal(hasCycle(links), true);
  assert.throws(() => validateRelations(rel(links), ids), new RegExp(`${ids[500]} → ${ids[10]} erzeugt einen Zyklus`));
});

test('Mastervertrag: 20000 Objekte mit langer Kette in kurzer Zeit geprüft; doppelte IDs werden weiter gefunden', () => {
  const headers = ['Objekt-ID', 'Name'];
  const data = { version: 1, headers, id: 0, label: 1, steps: [], rows: ids.map((id, i) => [id, 'O' + i]), rel: rel(chain) };
  const sheets = masterSheets(data, { id: 'u', name: 'P', revision: 1 });
  const start = Date.now();
  assert.deepEqual(checkMaster(sheets).filter((f) => f.severity === 'error' && f.code !== 'counter-behind'), []);
  assert.ok(Date.now() - start < 5000);
  sheets['Arbeitspakete'].push([...sheets['Arbeitspakete'][1]]);
  assert.ok(checkMaster(sheets).some((f) => f.code === 'duplicate-id'));
});
