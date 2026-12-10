// Measurements of docs/v3/backup.md section 26. Invented data in a temporary folder.
// Usage after `npm run build`: node scripts/perf-backup.mjs [folder of another built checkout, for comparison]
import { mkdtempSync, readdirSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { monitorEventLoopDelay } from 'node:perf_hooks';
import { pathToFileURL } from 'node:url';

const root = pathToFileURL(resolve(process.argv[2] ?? '.') + '/').href;
const { AppService } = await import(root + 'dist/service/app-service.js');
const SCENARIOS = [
  ['klein', 100, 30, 2000, 20], ['mittel', 1000, 50, 5000, 20], ['groß', 10000, 50, 10000, 20],
  ['Historie-Stress', 10000, 50, 20000, 20], ['lange Texte', 1000, 50, 5000, 2000],
];
const timed = async (work) => { const t = performance.now(); await work(); return Math.round(performance.now() - t); };
const bytes = (dir) => readdirSync(dir, { withFileTypes: true }).reduce((n, e) => n + (e.isDirectory() ? bytes(join(dir, e.name)) : statSync(join(dir, e.name)).size), 0);

for (const [name, objects, fields, entries, length] of SCENARIOS) {
  const dir = mkdtempSync(join(tmpdir(), 'pt-perf-'));
  const service = new AppService(dir, 3_600_000);
  const headers = Array.from({ length: fields }, (_, i) => (i ? 'Feld ' + i : 'ID'));
  const rows = Array.from({ length: objects }, (_, r) => headers.map((_, c) => (c === fields - 1 ? 'Offen' : c ? `Wert ${r}/${c}` : 'OBJ-' + r)));
  const uuid = service.createFromImport(name, { version: 1, headers, rows, id: 0, label: 1, steps: [{ col: fields - 1, required: true, deps: [] }] });
  const history = Array.from({ length: entries }, (_, i) => ({ revision: i, at: new Date().toISOString(), event: 'Wert geändert', object: 'OBJ-1', field: 'Feld 1', before: 'a'.repeat(length), after: 'b'.repeat(length), full: true }));
  const input = async (tag) => {
    const times = [];
    for (let i = 0; i < 5; i++) times.push(await timed(() => service.setValue(uuid, 1, 2, tag + i)));
    return times.sort((a, b) => a - b)[2];
  };
  const plain = await input('ohne');
  service.repo.setMeta('backup_policy', JSON.stringify({ historyLimit: entries }));
  service.repo.setMeta('hist:' + uuid, JSON.stringify(history));
  const loaded = await input('mit');
  const stored = service.history(uuid).length; // an older version keeps fewer than prepared
  const delay = monitorEventLoopDelay({ resolution: 5 });
  delay.enable();
  const project = await timed(() => service.backup(uuid));
  const full = await timed(() => service.backup('full'));
  await new Promise((done) => setTimeout(done, 30));
  delay.disable();
  const view = await timed(() => (service.listHistory ? service.listHistory(uuid, {}) : service.history(uuid)));
  console.log(JSON.stringify({
    szenario: name, objekte: objects, felder: fields, historie: stored,
    datenbankMB: +((statSync(join(dir, 'prozesstracking.db')).size + statSync(join(dir, 'prozesstracking.db-wal')).size) / 1e6).toFixed(1),
    historieMB: +(Buffer.byteLength(service.repo.meta('hist:' + uuid)) / 1e6).toFixed(1),
    eingabeOhneMs: plain, eingabeMitMs: loaded, projektsicherungMs: project, vollbackupMs: full,
    blockiertMs: Math.round(delay.max / 1e6), ansichtMs: view, speicherRssMB: Math.round(process.memoryUsage().rss / 1e6), sicherungenMB: +(bytes(service.backupRoot) / 1e6).toFixed(1),
  }));
  service.close();
  rmSync(dir, { recursive: true, force: true });
}
