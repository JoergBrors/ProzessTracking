// Install, start, upgrade, uninstall, reinstall; the project created in between must survive.
// usage: install-test.mjs <old installer> <new installer>   (.exe on Windows, .dmg on macOS)
// On CI the app runs with its real data directory; locally a temporary one is used.
import assert from 'node:assert/strict';
import { execFileSync, spawn, spawnSync } from 'node:child_process';

import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { demoData } from '../dist/domain/demo.js';
import { Repository } from '../dist/service/repository.js';

const [oldInstaller, newInstaller] = process.argv.slice(2).map((p) => resolve(p));
const root = mkdtempSync(join(tmpdir(), 'pt-install-'));
const windows = process.platform === 'win32';
const target = join(root, 'app');
const real = !!process.env.CI;
const profile = !real ? join(root, 'profile') : windows ? join(process.env.LOCALAPPDATA, 'ProzessTracking') : join(homedir(), 'Library/Application Support/ProzessTracking');
if (real) assert.ok(!existsSync(join(profile, 'prozesstracking.db')), 'profile is not empty: ' + profile);
const step = (text) => console.log(new Date().toISOString().slice(11, 19), text);
// Never hang CI: every external command and the whole run are bounded.
setTimeout(() => { console.error('install test timed out'); process.exit(1); }, 9 * 60_000).unref();
/** All app processes must be gone before the installer may replace files. */
function killAll() {
  if (windows) spawnSync('taskkill', ['/F', '/T', '/IM', 'ProzessTracking.exe'], { stdio: 'ignore' });
}
// Annotations are readable without access to the job log.
const annotate = (title, text) => console.log(`::warning title=${title}::${String(text).replaceAll(String.fromCharCode(13), '').replaceAll(String.fromCharCode(10), ' || ').slice(0, 3500)}`);

/** Runs a silent installer or uninstaller; records the process list while it is still running if it takes too long. */
async function silent(file, args) {
  const child = spawn(file, args, { windowsVerbatimArguments: true, stdio: 'inherit' });
  const done = new Promise((res, rej) => { child.on('exit', res); child.on('error', rej); });
  const sample = setTimeout(() => {
    const script = "Get-CimInstance Win32_Process | Where-Object { $_.CreationDate -gt (Get-Date).AddMinutes(-3) -and $_.CommandLine -notmatch 'Get-CimInstance Win32_Process \\| Where' } | ForEach-Object { $_.Name + ' pid=' + $_.ProcessId + ' parent=' + $_.ParentProcessId + ' cpu=' + [int](($_.KernelModeTime + $_.UserModeTime) / 1e7) + 's: ' + $_.CommandLine }";
    annotate('Installer still running', spawnSync('powershell', ['-NoProfile', '-Command', script], { encoding: 'utf8', timeout: 45_000 }).stdout);
  }, 90_000);
  const limit = setTimeout(() => spawnSync('taskkill', ['/F', '/T', '/PID', String(child.pid)], { stdio: 'ignore' }), 150_000);
  const code = await done;
  clearTimeout(sample);
  clearTimeout(limit);
  assert.equal(code, 0, `${file} ended with ${code}; installed: ${existsSync(join(target, 'ProzessTracking.exe'))}`);
}

async function install(installer) {
  step('install ' + installer);
  if (windows) await silent(installer, ['/S', '/currentuser', '/D=' + target]);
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
  const child = spawn(binary(), real ? [] : ['--user-data-dir=' + profile], { env, stdio: 'ignore' });
  let exited = false;
  child.on('exit', () => (exited = true));
  await new Promise((r) => setTimeout(r, 12000));
  assert.ok(!exited, 'app exited unexpectedly');
  assert.ok(existsSync(join(profile, 'prozesstracking.db')), 'database missing in ' + profile);
  child.kill();
  killAll();
  await new Promise((r) => setTimeout(r, 5000));
  step('stopped');
}

const database = () => new Repository(join(profile, 'prozesstracking.db'));
let uuid;
function verify(stage) {
  const repo = database();
  assert.deepEqual(repo.data(uuid).rows, demoData().rows, stage);
  repo.close();
}

await install(oldInstaller);
await start();
const repo = database();
uuid = repo.create('Vor dem Upgrade', demoData()).uuid;
repo.close();
await install(newInstaller);
await start();
verify('after upgrade');
if (windows) {
  const key = spawnSync('reg', ['query', 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall', '/s', '/f', 'ProzessTracking', '/d'], { encoding: 'utf8' }).stdout;
  annotate('Uninstall registry entry', key);
  assert.match(key, /HKEY_CURRENT_USER/, 'no per-user uninstall entry');
  step('uninstall');
  // _?= keeps the uninstaller in place so that it can be waited for.
  await silent(join(target, 'Uninstall ProzessTracking.exe'), ['/S', '/currentuser', '_?=' + target]);
  assert.ok(!existsSync(binary()), 'app still installed');
  verify('after uninstall');
  await install(newInstaller);
  await start();
  verify('after reinstall');
}
console.log(windows ? 'Install, start, upgrade, uninstall and reinstall passed' : 'Install, start and upgrade passed');
rmSync(root, { recursive: true, force: true, maxRetries: 5 });
process.exit(0);
