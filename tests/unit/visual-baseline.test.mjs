import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { checkStamp, platformsFor, sourceHash, stampFile } from '../../scripts/visual-baseline.mjs';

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

const stamp = (root, platform, hash = sourceHash(root)) => writeFileSync(join(root, stampFile(platform)), JSON.stringify({ platform, sourceHash: hash }));

test('Referenzbilder: eine Änderung an Oberfläche, Demodaten oder Test macht den Stempel ungültig', () => {
  const root = tree();
  assert.equal(checkStamp(root, ['win32']).ok, false, 'ohne Stempel');
  stamp(root, 'win32');
  assert.equal(checkStamp(root, ['win32']).ok, true);
  writeFileSync(join(root, 'src', 'renderer', 'app.css'), 'body{color:red}');
  assert.equal(checkStamp(root, ['win32']).ok, false);
  writeFileSync(join(root, 'src', 'renderer', 'app.css'), 'body{}');
  assert.equal(checkStamp(root, ['win32']).ok, true);
  writeFileSync(join(root, 'src', 'domain', 'demos.ts'), 'neue Demodaten');
  assert.equal(checkStamp(root, ['win32']).ok, false);
  writeFileSync(join(root, 'src', 'domain', 'demos.ts'), 'demo');
  assert.equal(checkStamp(root, ['win32']).ok, true);
  mkdirSync(join(root, 'tests', 'e2e'), { recursive: true });
  writeFileSync(join(root, 'tests', 'e2e', 'features.spec.cjs'), 'anderer Test');
  assert.equal(checkStamp(root, ['win32']).ok, false, 'der vergleichende Test gehört zum Stempel');
});

test('Referenzbilder: jede Plattform hat ihren Stempel; macOS wird nur verlangt, wenn es gebaut wird', () => {
  const root = tree();
  stamp(root, 'win32');
  assert.deepEqual(platformsFor(false), ['win32']);
  assert.deepEqual(platformsFor(true), ['win32', 'darwin']);
  assert.equal(checkStamp(root, platformsFor(false)).ok, true, 'ohne macOS genügt Windows');
  const both = checkStamp(root, platformsFor(true));
  assert.equal(both.ok, false);
  assert.match(both.message, /darwin/);
  stamp(root, 'darwin', 'alter Hash');
  assert.match(checkStamp(root, platformsFor(true)).message, /darwin: veraltet/);
  stamp(root, 'darwin');
  assert.equal(checkStamp(root, platformsFor(true)).ok, true);
  // Windows changes later, macOS stays behind: with macOS built, that is reported
  writeFileSync(join(root, 'src', 'renderer', 'app.css'), 'body{x}');
  stamp(root, 'win32');
  assert.match(checkStamp(root, platformsFor(true)).message, /darwin: veraltet/);
  assert.equal(checkStamp(root, platformsFor(false)).ok, true);
});
