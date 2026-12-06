// make <dir>: writes a project file on this OS. verify <dir>: restores every file found, e.g. from another OS.
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { AppService } from '../dist/service/app-service.js';

const [mode, dir] = process.argv.slice(2);
const data = JSON.parse(readFileSync('tests/fixtures/rules.json', 'utf8')).project;
data.headers[1] = 'Team-Nr. Straße ß';
data.excelColumns = data.headers.map((header, i) => ({ index: i * 2, header }));
data.layout = [{ col: 3, group: 'Montage Ü', width: 'wide' }];
const own = mkdtempSync(join(tmpdir(), 'pt-x-'));
const service = new AppService(own);
const plain = (d) => JSON.parse(JSON.stringify(d));
if (mode === 'make') {
  mkdirSync(dir, { recursive: true });
  const id = service.createFromImport('Plattformtest', structuredClone(data));
  service.exportProject(id, join(dir, process.platform + '.ptdb'), 'ptdb');
} else {
  const files = readdirSync(dir, { recursive: true }).filter((f) => String(f).endsWith('.ptdb'));
  assert.ok(files.length >= 2, 'expected files from both systems');
  for (const file of files) {
    const id = service.importCopy(join(dir, String(file)));
    assert.deepEqual(plain(service.open(id).data), plain(data), String(file));
    console.log('restored on ' + process.platform + ': ' + file);
  }
}
service.close();
rmSync(own, { recursive: true, force: true });
