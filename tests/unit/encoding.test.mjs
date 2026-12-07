// Guard against double-encoded UTF-8 ("Â·", "â€¦") in the user interface.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import test from 'node:test';

test('Quelltexte ohne doppelt kodierte Umlaute und Sonderzeichen', () => {
  const root = new URL('../../src/', import.meta.url);
  const bad = readdirSync(root, { recursive: true }).filter((f) => /\.(ts|cts|html|css)$/.test(f))
    .filter((f) => /Ã[\u0080-¿Œ-™]|Â[ -¿]|â[€œ]/.test(readFileSync(new URL(f.split(String.fromCharCode(92)).join('/'), root), 'utf8')));
  assert.deepEqual(bad, []);
});
