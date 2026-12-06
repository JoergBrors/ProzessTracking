// Unit tests run under Electron's bundled Node, the runtime that ships.
import { spawnSync } from 'node:child_process';
import { readdirSync } from 'node:fs';
import { createRequire } from 'node:module';

const electron = createRequire(import.meta.url)('electron');
const files = readdirSync('tests/unit').filter((f) => f.endsWith('.test.mjs')).map((f) => 'tests/unit/' + f);
const result = spawnSync(electron, ['--test', '--test-reporter=spec', ...files], { encoding: 'utf8', maxBuffer: 20_000_000, env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' } });
process.stdout.write(result.stdout ?? '');
process.stderr.write(result.stderr ?? '');
// In CI, failures also become an annotation, which is readable without access to the job log.
if (process.env.CI && result.status !== 0) {
  const failures = String(result.stdout).split('failing tests:')[1] ?? String(result.stderr) ?? '';
  console.log('::error title=Unit tests::' + failures.slice(0, 3500).replaceAll('%', '%25').replaceAll(String.fromCharCode(13), '').replaceAll(String.fromCharCode(10), '%0A'));
}
process.exit(result.status ?? 1);
