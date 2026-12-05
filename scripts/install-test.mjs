// Install, start, upgrade, start again; the project created in between must survive.
// usage: install-test.mjs <old installer> <new installer>   (.exe on Windows, .dmg on macOS)
import assert from 'node:assert/strict';
import { execFileSync, spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { demoData } from '../dist/domain/demo.js';
import { Repository } from '../dist/service/repository.js';

const [oldInstaller, newInstaller] = process.argv.slice(2).map((p) => resolve(p));
const root = mkdtempSync(join(tmpdir(), 'pt-install-'));
const target = join(root, 'app'), profile = join(root, 'profile');
const windows = process.platform === 'win32';
const step = (text) => console.log(new Date().toISOString().slice(11, 19), text);
// Never hang CI: every external command and the whole run are bounded.
setTimeout(() => { console.error('install test timed out'); process.exit(1); }, 6 * 60_000).unref();
/** All app processes must be gone before the installer may replace files. */
function killAll() {
  if (windows) spawnSync('taskkill', ['/F', '/T', '/IM', 'ProzessTracking.exe'], { stdio: 'ignore' });
}

function install(installer) {
  step('install ' + installer);
  if (windows) {
    try {
      execFileSync(installer, ['/S', '/D=' + target], { windowsVerbatimArguments: true, timeout: 150_000, stdio: 'inherit' });
    } catch (e) {
      // Annotations are readable without access to the job log.
      const tasks = spawnSync('tasklist', ['/V', '/FO', 'CSV', '/NH'], { encoding: 'utf8' }).stdout.split(String.fromCharCode(10))
        .filter((l) => /prozess|setup|.tmp|nsis|un_|elevate|werfault|consent/i.test(l)).map((l) => l.trim()).join(' || ');
      const script = "Get-CimInstance Win32_Process | Where-Object { $_.Name -match 'powershell|setup|cmd|nsis|Un_' } | ForEach-Object { $_.Name + ' <- ' + $_.ParentProcessId + ': ' + $_.CommandLine }";
      const lines = spawnSync('powershell', ['-NoProfile', '-Command', script], { encoding: 'utf8', timeout: 90_000 }).stdout;
      console.log('process command lines:', lines);
      console.log(`::warning title=Installer processes::${String(lines).replaceAll(String.fromCharCode(13), '').replaceAll(String.fromCharCode(10), ' || ').slice(0, 3000)}`);
      console.log(`::warning title=Installer::${e.code ?? e.status}; app installed: ${existsSync(join(target, 'ProzessTracking.exe'))}; processes: ${tasks}`);
      throw e;
    }
  }
  else {
    const mount = mkdtempSync(join(root, 'mount-'));
    execFileSync('hdiutil', ['attach', installer, '-nobrowse', '-readonly', '-mountpoint', mount]);
    try {
      rmSync(target, { recursive: true, force: true });
      execFileSync('ditto', [join(mount, 'ProzessTracking.app'), join(target, 'ProzessTracking.app')]);
    } finally {
      execFileSync('hdiutil', ['detach', mount]);
    }
    // Test builds without a Developer ID cannot load their framework under the hardened runtime: re-sign ad hoc.
    const app = join(target, 'ProzessTracking.app');
    const info = spawnSync('codesign', ['-dv', '--verbose=2', app], { encoding: 'utf8' }).stderr;
    if (!info.includes('Authority=Developer ID')) execFileSync('codesign', ['--force', '--deep', '--sign', '-', app]);
  }
}
const binary = () => (windows ? join(target, 'ProzessTracking.exe') : join(target, 'ProzessTracking.app/Contents/MacOS/ProzessTracking'));

async function start() {
  step('start ' + binary());
  const env = { ...process.env };
  delete env.ELECTRON_RUN_AS_NODE;
  const child = spawn(binary(), ['--user-data-dir=' + profile], { env, stdio: 'ignore' });
  let exited = false;
  child.on('exit', () => (exited = true));
  await new Promise((r) => setTimeout(r, 12000));
  assert.ok(!exited, 'app exited unexpectedly');
  assert.ok(existsSync(join(profile, 'prozesstracking.db')), 'database missing');
  child.kill();
  killAll();
  await new Promise((r) => setTimeout(r, 5000));
  step('stopped');
}

install(oldInstaller);
await start();
let repo = new Repository(join(profile, 'prozesstracking.db'));
const { uuid } = repo.create('Vor dem Upgrade', demoData());
repo.close();
install(newInstaller);
await start();
repo = new Repository(join(profile, 'prozesstracking.db'));
assert.deepEqual(repo.data(uuid).rows, demoData().rows);
repo.close();
console.log('Install, start and upgrade passed');
rmSync(root, { recursive: true, force: true, maxRetries: 5 });
process.exit(0);
