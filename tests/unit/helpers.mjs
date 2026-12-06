import { spawn } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

export const fixture = (name) => JSON.parse(readFileSync(new URL('../fixtures/' + name, import.meta.url), 'utf8'));

// Removed at process exit: Windows cannot delete a directory while a database in it is still open.
const dirs = [];
process.on('exit', () => {
  for (const dir of dirs) {
    try { rmSync(dir, { recursive: true, force: true }); } catch { /* temporary data only */ }
  }
});
export function tempDir() {
  const dir = mkdtempSync(join(tmpdir(), 'pt-test-'));
  dirs.push(dir);
  return dir;
}

/** Windows only. Holds a file as Excel does: readable, but not writable, replaceable or deletable. */
export function lockFile(path, share = 'Read') {
  const script = "$f = [IO.File]::Open($env:PT_LOCK, 'Open', 'Read', $env:PT_SHARE); 'locked'; [Console]::Out.Flush(); Start-Sleep 60";
  const child = spawn('powershell', ['-NoProfile', '-Command', script], { env: { ...process.env, PT_LOCK: path, PT_SHARE: share }, stdio: ['ignore', 'pipe', 'inherit'] });
  return new Promise((resolve, reject) => {
    child.once('exit', () => reject(Error('lock failed: ' + path)));
    child.stdout.once('data', () => resolve(() => new Promise((done) => { child.once('exit', done); child.kill(); })));
  });
}
