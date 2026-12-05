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
