// Windows: the packaged app must take over data from the former roaming directory. Writes to the real profile,
// therefore only on disposable CI runners. usage: migration-smoke.mjs <ProzessTracking.exe>
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { demoData } from '../dist/domain/demo.js';
import { Repository } from '../dist/service/repository.js';

assert.ok(process.env.CI && process.platform === 'win32', 'only for Windows CI runners');
const former = join(process.env.APPDATA, 'prozesstracking'), current = join(process.env.LOCALAPPDATA, 'ProzessTracking');
assert.ok(!existsSync(former) && !existsSync(current), 'profile is not empty');
mkdirSync(former, { recursive: true });
let repo = new Repository(join(former, 'prozesstracking.db'));
const { uuid } = repo.create('Bestand', demoData());
repo.close();

const child = spawn(process.argv[2], [], { stdio: 'inherit' });
const db = join(current, 'prozesstracking.db');
for (let i = 0; i < 60 && !existsSync(db); i++) await new Promise((r) => setTimeout(r, 500));
await new Promise((r) => setTimeout(r, 3000));
spawnSync('taskkill', ['/F', '/T', '/PID', String(child.pid)], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 2000));
assert.ok(existsSync(db), 'no database in LOCALAPPDATA');
assert.ok(existsSync(join(former, 'prozesstracking.db')), 'former database must stay');
repo = new Repository(db);
assert.equal(repo.info(uuid).name, 'Bestand');
repo.close();
// The following install test starts from an empty profile.
for (const dir of [former, current]) rmSync(dir, { recursive: true, force: true, maxRetries: 10 });
console.log('Migration from the roaming profile passed');
process.exit(0);
