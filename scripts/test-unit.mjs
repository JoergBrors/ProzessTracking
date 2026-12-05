// Unit tests run under Electron's bundled Node, the runtime that ships.
import { spawnSync } from 'node:child_process';
import { readdirSync } from 'node:fs';
import { createRequire } from 'node:module';

const electron = createRequire(import.meta.url)('electron');
const files = readdirSync('tests/unit').filter((f) => f.endsWith('.test.mjs')).map((f) => 'tests/unit/' + f);
const result = spawnSync(electron, ['--test', '--test-reporter=spec', ...files], { stdio: 'inherit', env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' } });
process.exit(result.status ?? 1);
