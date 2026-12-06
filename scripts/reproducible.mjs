// Packages the app twice and lists the files that differ. Informative only. usage: node scripts/reproducible.mjs
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, rmSync, statSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, relative } from 'node:path';

const builder = createRequire(import.meta.url).resolve('electron-builder/out/cli/cli.js');
const platform = process.platform === 'win32' ? '--win' : '--mac';
const run = (out) => {
  rmSync(out, { recursive: true, force: true });
  execFileSync(process.execPath, ['scripts/build.mjs'], { stdio: 'ignore' });
  execFileSync(process.execPath, [builder, platform, '--dir', '--publish', 'never', '-c.directories.output=' + out, '-c.mac.identity=null'], { stdio: 'ignore', env: { ...process.env, CSC_IDENTITY_AUTO_DISCOVERY: 'false' } });
};
const files = (dir, base = dir) => readdirSync(dir).flatMap((n) => {
  const path = join(dir, n);
  return statSync(path, { throwIfNoEntry: false })?.isDirectory() ? files(path, base) : [[relative(base, path), createHash('sha256').update(readFileSync(path)).digest('hex')]];
});
run('build.noindex/repro-1');
await new Promise((r) => setTimeout(r, 2000));
run('build.noindex/repro-2');
const a = new Map(files('build.noindex/repro-1')), b = new Map(files('build.noindex/repro-2'));
const different = [...new Set([...a.keys(), ...b.keys()])].filter((k) => a.get(k) !== b.get(k) && !k.startsWith('builder-'));
console.log(`${a.size} files compared, ${different.length} differ` + (different.length ? ':\n  ' + different.join('\n  ') : ''));
