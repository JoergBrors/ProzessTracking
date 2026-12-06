import assert from 'node:assert/strict';
import { join } from 'node:path';
import test from 'node:test';
import { AppService } from '../../dist/service/app-service.js';
import { tempDir } from './helpers.mjs';

// Store (MSIX) build: the app's data folder is removed on uninstall, so backups must live outside of it.
test('Store-Fassung: Standardordner außerhalb der Programmdaten, Warnung nur solange alles innen liegt', async (t) => {
  const data = tempDir(), outside = tempDir(), mirror = tempDir();
  const service = new AppService(data, undefined, outside);
  t.after(() => service.close());
  let s = service.settings();
  assert.equal(s.store, true);
  assert.equal(s.backupRoot, outside, 'the default backup folder is outside the package');
  assert.equal(s.dataLoss, false);

  await service.setBackupRoot(join(data, 'Backups'));
  assert.equal(service.settings().dataLoss, true, 'inside the data folder: data would be lost with the uninstall');

  await service.setMirrorRoot(mirror);
  assert.equal(service.settings().dataLoss, false, 'a synchronised copy outside protects the data');
  await service.setMirrorRoot(null);
  assert.equal(service.settings().dataLoss, true);

  await service.setBackupRoot(outside);
  assert.equal(service.settings().dataLoss, false);
});

test('Normale Fassung: keine Store-Warnung, Sicherung wie bisher im Datenordner', (t) => {
  const data = tempDir();
  const service = new AppService(data);
  t.after(() => service.close());
  const s = service.settings();
  assert.equal(s.store, false);
  assert.equal(s.dataLoss, false);
  assert.equal(s.backupRoot, join(data, 'Backups'));
});
