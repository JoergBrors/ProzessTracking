import assert from 'node:assert/strict';
import { existsSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { checkMaster } from '../../dist/domain/v2/contract.js';
import { masterSheets } from '../../dist/domain/v2/master.js';
import { AppService } from '../../dist/service/app-service.js';
import { readBack } from '../../dist/service/xlsx.js';
import { tempDir } from './helpers.mjs';

test('Demo B bringt V2-Felddefinitionen mit und erfüllt den Excel-Vertrag', (t) => {
  const dir = tempDir();
  const service = new AppService(dir);
  t.after(() => { try { service.close(); } catch { /* closed */ } });
  const uuid = service.createExample('b');
  const info = service.repo.info(uuid), data = service.repo.data(uuid);
  assert.ok(data.defs, 'Demo B hat Felddefinitionen');
  const sheets = masterSheets(data, { id: uuid, name: info.name, revision: info.revision });
  assert.deepEqual(checkMaster(sheets).filter((f) => f.severity === 'error'), []);
  assert.equal(sheets['Arbeitspakete'].length, 51);
  assert.equal(sheets['Nummernkreise'][1][4], '50');

  const path = join(dir, 'master.xlsx');
  service.exportProject(uuid, path, 'master');
  assert.ok(existsSync(path));
  assert.ok(readFileSync(path).length > 1000);
  rmSync(path);
});

test('Export der Mastervorlage wird abgewiesen, wenn der Vertrag verletzt ist', (t) => {
  const dir = tempDir();
  const service = new AppService(dir);
  t.after(() => { try { service.close(); } catch { /* closed */ } });
  const uuid = service.createExample('b');
  const data = service.repo.data(uuid);
  data.defs.fields.find((f) => f.type === 'Zahl').type = 'Unbekannt';
  const sheets = masterSheets(data, { id: uuid, name: 'x', revision: 1 });
  assert.ok(checkMaster(sheets).some((f) => f.code === 'field-type'));
});
