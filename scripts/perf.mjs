// Measures typical operations with a large synthetic project (run: npm run perf).
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { AppService } from '../dist/service/app-service.js';

const dir = mkdtempSync(join(tmpdir(), 'pt-perf-'));
const service = new AppService(dir);
const headers = Array.from({ length: 30 }, (_, i) => 'F' + i);
const data = { version: 1, headers, id: 0, label: 0, steps: headers.slice(20).map((_, i) => ({ col: 20 + i, required: true, deps: [] })),
  rows: Array.from({ length: 10000 }, (_, r) => headers.map((_, c) => (c ? (c >= 20 ? 'Offen' : 'Wert ' + r) : 'ID' + r))) };
const time = async (label, fn) => { const t = performance.now(); const v = await fn(); console.log(label.padEnd(18), Math.round(performance.now() - t) + ' ms'); return v; };
const id = await time('import', () => service.createFromImport('Gross', data));
await time('overview', () => service.overview());
await time('open', () => service.open(id));
await time('edit one value', () => service.setValue(id, 5000, 20, 'Erledigt'));
await time('rename field', () => service.renameFields(id, service.open(id).info.revision, headers.map((h) => h + 'x')));
await time('backup', () => service.backup(id));
service.close();
rmSync(dir, { recursive: true, force: true });
