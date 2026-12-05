// Runs a script with Electron's bundled Node (node:sqlite as shipped).
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';

const electron = createRequire(import.meta.url)('electron');
process.exit(spawnSync(electron, process.argv.slice(2), { stdio: 'inherit', env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' } }).status ?? 1);
