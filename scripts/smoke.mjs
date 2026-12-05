// Starts a packaged app with a temporary profile and checks that it creates its database and first full backup.
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const dir = mkdtempSync(join(tmpdir(), 'pt-smoke-'));
const child = spawn(process.argv[2], ['--user-data-dir=' + dir], { stdio: 'inherit' });
let exited = false;
child.on('exit', () => (exited = true));
const full = join(dir, 'Backups', 'full');
const ok = () => existsSync(join(dir, 'prozesstracking.db')) && existsSync(full) && readdirSync(full).some((f) => f.endsWith('.manifest.json'));
for (let i = 0; i < 60 && !ok() && !exited; i++) await new Promise((r) => setTimeout(r, 500));
const passed = ok() && !exited;
child.kill();
await new Promise((r) => setTimeout(r, 1500));
rmSync(dir, { recursive: true, force: true, maxRetries: 5 });
console.log(passed ? 'Smoke test passed' : 'Smoke test FAILED');
process.exit(passed ? 0 : 1);
