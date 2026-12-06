// A really full volume: backup folder, target folder and database. usage: diskfull.mjs <empty small volume>
// Run on a small virtual disk only (CI creates one); it fills the volume completely.
import assert from 'node:assert/strict';
import { closeSync, mkdirSync, mkdtempSync, openSync, readdirSync, rmSync, statfsSync, unlinkSync, writeSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { demoData } from '../dist/domain/demo.js';
import { AppService } from '../dist/service/app-service.js';
import { listSets, projectDir } from '../dist/service/backup.js';

const volume = process.argv[2];
const size = (() => { const s = statfsSync(volume); return s.blocks * s.bsize; })();
assert.ok(size < 300_000_000, 'refusing to fill a volume larger than 300 MB: ' + size);

const filler = join(volume, 'filler.bin');
function fill() {
  const fd = openSync(filler, 'a');
  for (let chunk = 1 << 20; chunk >= 1; chunk >>= 1) {
    const data = Buffer.alloc(chunk, 1);
    try { for (;;) writeSync(fd, data); } catch (e) { assert.equal(e.code, 'ENOSPC'); }
  }
  try { closeSync(fd); } catch { /* the volume is full */ }
}

const data = demoData();
data.rows = Array.from({ length: 800 }, (_, i) => data.rows[0].map((v, c) => (c ? v + ' '.repeat(20) : 'ID' + i)));

// 1) backup folder and target folder on the full volume
const own = mkdtempSync(join(tmpdir(), 'pt-full-'));
let service = new AppService(own);
const root = join(volume, 'backups'), target = join(volume, 'target');
mkdirSync(target);
await service.setBackupRoot(root);
await service.setMirrorRoot(target);
const uuid = service.createFromImport('Voll', data);
await service.backup(uuid);
const before = listSets(projectDir(root, uuid))[0];
const mirrored = listSets(target)[0];
fill();
service.setValue(uuid, 0, 2, 'Neu');
await assert.rejects(service.backup(uuid), /Datenträger ist voll|disk is full/);
const after = listSets(projectDir(root, uuid)).filter((s) => s.valid);
assert.equal(after[0].manifest.createdAt, before.manifest.createdAt, 'the last valid backup must remain');
assert.deepEqual(listSets(target)[0], mirrored, 'the target folder keeps its set');
unlinkSync(filler);
await service.backup(uuid);
assert.equal(listSets(projectDir(root, uuid))[0].manifest.revision, 2);
service.close();
rmSync(own, { recursive: true, force: true });
for (const entry of readdirSync(volume)) if (['backups', 'target'].includes(entry)) rmSync(join(volume, entry), { recursive: true, force: true });
console.log('backup and target folder on a full volume: passed');

// 2) the database itself on the full volume
const home = join(volume, 'data');
mkdirSync(home);
service = new AppService(home);
const id = service.createFromImport('Voll', data);
fill();
let failed = null;
for (let i = 0; i < 5000 && !failed; i++) {
  try { service.setValue(id, i % 800, 2, 'Eingabe ' + 'x'.repeat(400) + i); } catch (e) { failed = e; }
}
assert.ok(failed, 'writing to a full volume must fail');
console.log('database write failed as expected: ' + failed.message);
try { service.close(); } catch { /* closing may need space */ }
unlinkSync(filler);
service = new AppService(home); // opens only if the integrity check passes
assert.equal(service.open(id).data.rows.length, 800);
service.close();
console.log('database on a full volume stays consistent: passed');
process.exit(0);
