// Guard for the manual test-package workflow: it must never be able to deploy to a Store, publish a release or start by itself.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const text = readFileSync(new URL('../../.github/workflows/test-packages.yml', import.meta.url), 'utf8').replaceAll('\r\n', '\n');
const lines = text.split('\n').filter((l) => !l.trim().startsWith('#'));
const code = lines.join('\n');

/** Values of the `options:` list of one workflow input (block list, trailing comments removed). */
function optionsOf(name) {
  const start = lines.findIndex((l) => l === `      ${name}:`);
  assert.ok(start >= 0, name);
  const at = lines.findIndex((l, i) => i > start && l.trim() === 'options:');
  const out = [];
  for (let i = at + 1; i < lines.length && /^ {10}- /.test(lines[i]); i++) out.push(lines[i].replace(/^ {10}- /, '').split('#')[0].trim());
  return out.length ? out : lines[at].trim() === 'options:' ? [] : [];
}

test('Testpakete: nur manueller Start mit Auswahl, nie automatisch', () => {
  const top = lines.slice(lines.indexOf('on:') + 1);
  const triggers = [];
  for (const l of top) { if (/^\S/.test(l)) break; if (/^ {2}\w/.test(l)) triggers.push(l.trim().replace(':', '')); }
  assert.deepEqual(triggers, ['workflow_dispatch']);
  assert.deepEqual(optionsOf('target'), ['windows-exe', 'windows-msi', 'windows-msix', 'windows-all', 'macos-dmg', 'all']);
  const arch = lines.findIndex((l) => l === '      arch:');
  assert.match(lines.slice(arch, arch + 8).join('\n'), /options: \[x64, arm64, both\]/);
  assert.match(code, /run_tests:\n(?: {8}.*\n)*? {8}type: boolean/);
});

test('Testpakete: keine Store-Auslieferung, kein Release, keine Geheimnisse, nur Leserechte', () => {
  assert.match(code, /^permissions:\n {2}contents: read\n/m);
  assert.ok(!/^\s+(environment|permissions):/m.test(code.replace(/^permissions:\n {2}contents: read\n/m, '')), 'keine Umgebung (sie enthält die Store-Zugangsdaten), keine erweiterten Rechte');
  assert.ok(!/secrets\./.test(code), 'keine Secrets');
  assert.ok(!/microsoft-store|store-submit|store-deploy|scripts\/store|STORE_PUBLISH|vars\.STORE/i.test(code), 'keine Store-Verweise');
  assert.ok(!/gh release|action-gh-release|--publish always|--publish onTag/.test(code), 'kein Release');
  assert.ok(/--publish never/.test(code));
});
