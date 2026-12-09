import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { checkStamp, sourceHash, STAMP } from '../../scripts/visual-baseline.mjs';

function tree(css = 'body{}', ts = 'export {};') {
  const root = mkdtempSync(join(tmpdir(), 'ptvis-'));
  mkdirSync(join(root, 'src', 'renderer', 'help'), { recursive: true });
  mkdirSync(join(root, 'src', 'domain'), { recursive: true });
  mkdirSync(join(root, 'tests', 'visual'), { recursive: true });
  writeFileSync(join(root, 'src', 'renderer', 'app.css'), css);
  writeFileSync(join(root, 'src', 'renderer', 'app.ts'), ts);
  writeFileSync(join(root, 'src', 'renderer', 'help-content.ts'), 'text');
  writeFileSync(join(root, 'src', 'renderer', 'help', 'a.png'), 'png');
  writeFileSync(join(root, 'src', 'domain', 'demos.ts'), 'demo');
  writeFileSync(join(root, 'playwright.config.cjs'), 'cfg');
  return root;
}

test('Referenzbilder: Hash ist stabil, ignoriert Zeilenenden, Hilfetexte und Hilfebilder', () => {
  const a = tree(), b = tree('body{}'.replace(/\n/g, '\r\n'));
  assert.equal(sourceHash(a), sourceHash(b));
  writeFileSync(join(b, 'src', 'renderer', 'help-content.ts'), 'anderer Text');
  writeFileSync(join(b, 'src', 'renderer', 'help', 'a.png'), 'anderes Bild');
  assert.equal(sourceHash(a), sourceHash(b));
  assert.equal(sourceHash(tree('a{}\r\nb{}')), sourceHash(tree('a{}\nb{}')));
});

test('Referenzbilder: eine Änderung an Oberfläche oder Demodaten macht den Stempel ungültig', () => {
  const root = tree();
  assert.equal(checkStamp(root).ok, false, 'ohne Stempel');
  writeFileSync(join(root, STAMP), JSON.stringify({ sourceHash: sourceHash(root) }));
  assert.equal(checkStamp(root).ok, true);
  writeFileSync(join(root, 'src', 'renderer', 'app.css'), 'body{color:red}');
  assert.equal(checkStamp(root).ok, false);
  writeFileSync(join(root, 'src', 'renderer', 'app.css'), 'body{}');
  assert.equal(checkStamp(root).ok, true);
  writeFileSync(join(root, 'src', 'domain', 'demos.ts'), 'neue Demodaten');
  assert.equal(checkStamp(root).ok, false);
  writeFileSync(join(root, 'src', 'domain', 'demos.ts'), 'demo');
  assert.equal(checkStamp(root).ok, true);
  mkdirSync(join(root, 'tests', 'e2e'), { recursive: true });
  writeFileSync(join(root, 'tests', 'e2e', 'features.spec.cjs'), 'anderer Test');
  assert.equal(checkStamp(root).ok, false, 'der vergleichende Test gehört zum Stempel');
});
