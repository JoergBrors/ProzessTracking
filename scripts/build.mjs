import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';

const require = createRequire(import.meta.url);
const tsc = join(dirname(require.resolve('typescript/package.json')), 'bin', 'tsc');
rmSync('dist', { recursive: true, force: true });
execFileSync(process.execPath, [tsc, '-p', '.'], { stdio: 'inherit' });
for (const file of ['package.json', 'renderer/index.html', 'renderer/app.css']) cpSync(join('src', file), join('dist', file));
cpSync('build-resources/icon.png', 'dist/icon.png');
if (existsSync('src/renderer/help')) cpSync('src/renderer/help', 'dist/renderer/help', { recursive: true });
// Demo workbooks ship inside the application package.
const { demoWorkbooks } = await import('./demo-workbooks.mjs');
demoWorkbooks('dist/demo');
