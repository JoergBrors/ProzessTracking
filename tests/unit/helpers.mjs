import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

export const fixture = (name) => JSON.parse(readFileSync(new URL('../fixtures/' + name, import.meta.url), 'utf8'));
export function tempDir(t) {
  const dir = mkdtempSync(join(tmpdir(), 'pt-test-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}
