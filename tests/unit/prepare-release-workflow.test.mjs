import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const code = readFileSync(new URL('../../.github/workflows/prepare-release.yml', import.meta.url), 'utf8').replaceAll('\r\n', '\n')
  .split('\n').filter((l) => !l.trim().startsWith('#')).join('\n');

test('Vorbereitung: startet nur durch den Tag p<Version> oder von Hand, nie durch Push auf Zweige oder Pull Request', () => {
  const on = code.slice(code.indexOf('\non:\n') + 5, code.indexOf('\npermissions:'));
  assert.deepEqual([...on.matchAll(/^ {2}(\w+):/gm)].map((m) => m[1]), ['push', 'workflow_dispatch']);
  assert.match(on, /tags: \["p\[0-9\]\+\.\[0-9\]\+\.\[0-9\]\+"\]/);
  assert.ok(!/branches|pull_request|"v\*"/.test(on));
});

test('Vorbereitung: keine Geheimnisse, kein Store, kein Release, kein v*-Tag, kein Merge', () => {
  assert.ok(!/secrets\.|environment:|STORE_PUBLISH|store-submit|store-deploy/.test(code));
  assert.ok(!/gh release|gh pr merge|git tag|git push origin v|--force/.test(code));
  // read access by default; write only in the job that opens the pull request (and for the called media workflow, see the comment there)
  assert.match(code, /^permissions:\n {2}contents: read/m);
  assert.equal([...code.matchAll(/contents: write/g)].length, 2);
  assert.equal([...code.matchAll(/pull-requests: write/g)].length, 1);
});

test('Vorbereitung: prüft Tag, package.json, main und freien v-Tag; Bilder nur mit Stabilitätslauf', () => {
  assert.match(code, /p\$version/);
  assert.match(code, /merge-base --is-ancestor/);
  assert.match(code, /ls-remote --exit-code --tags origin "refs\/tags\/v\$version"/);
  assert.match(code, /--update-snapshots/);
  assert.match(code, /Stability/);
  assert.match(code, /needs: \[check, baselines\]/);
});

test('Vorbereitung: macOS nur mit Schalter (Variable BUILD_MACOS oder Feld macos), Stempel je Plattform', () => {
  assert.match(code, /vars\.BUILD_MACOS == 'true' \|\| inputs\.macos == true/);
  assert.match(code, /matrix: \$\{\{ fromJSON\(needs\.check\.outputs\.matrix\) \}\}/);
  assert.match(code, /stamp --platform \$\{\{ matrix\.platform \}\}/);
  assert.match(code, /BASELINE\.\$\{\{ matrix\.platform \}\}\.json/);
  assert.ok(!/visual-baselines-stamp/.test(code));
});
