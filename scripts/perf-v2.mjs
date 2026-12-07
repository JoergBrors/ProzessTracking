// V2 measurement scenarios with synthetic projects of increasing size (run: npm run perf:v2). Prints a Markdown table; numbers are for this machine only.
import { mkdtempSync, rmSync } from 'node:fs';
import { cpus, tmpdir, totalmem } from 'node:os';
import { join } from 'node:path';
import { masterSheets } from '../dist/domain/v2/master.js';
import { checkMaster } from '../dist/domain/v2/contract.js';
import { planOf } from '../dist/domain/v2/planning.js';
import { reportOf } from '../dist/domain/v2/reporting.js';
import { violations } from '../dist/domain/rules.js';
import { AppService } from '../dist/service/app-service.js';
import { masterBook } from '../dist/service/master-book.js';
import { readBack } from '../dist/service/xlsx.js';

const SIZES = (process.argv[2] ?? '1000,5000,20000').split(',').map(Number);
const HEAD = ['Objekt-ID', 'Name', 'Team', 'Dauer', 'Termin', 'Betrag', 'Status'];
const results = [];
const peak = { rss: 0 };
const mem = () => { peak.rss = Math.max(peak.rss, process.memoryUsage().rss); };
const time = async (label, fn) => { const t = performance.now(); const v = await fn(); mem(); results.at(-1).cells[label] = Math.round(performance.now() - t); return v; };

for (const n of SIZES) {
  const dir = mkdtempSync(join(tmpdir(), 'pt-perf2-'));
  const syncDir = mkdtempSync(join(tmpdir(), 'pt-perf2-sync-'));
  const service = new AppService(dir);
  results.push({ n, cells: {} });
  const rows = Array.from({ length: n }, (_, i) => ['P-' + String(i + 1).padStart(6, '0'), 'Objekt ' + (i + 1), ['Backend', 'Qualität'][i % 2], String(1 + (i % 9)), '', String(((i % 50) + 1) * 100) + '.00', ['Offen', 'Erledigt'][i % 2]]);
  const id = await time('Import (Daten)', () => service.createFromImport('Gross ' + n, { version: 1, headers: HEAD, id: 0, label: 1, steps: [{ col: 6, required: true, deps: [] }], rows }));
  const info = () => service.open(id).info;
  service.setDefinitions(id, info().revision, {
    v: 1, fields: [{ col: 0, type: 'Auto-ID', counter: 'NK1' }, { col: 2, type: 'Einzelauswahl', list: 'T' }, { col: 3, type: 'Zahl' }, { col: 4, type: 'Datum' }, { col: 5, type: 'Währung' }],
    lists: [{ id: 'T', name: 'Teams' }], entries: [{ id: 'B', list: 'T', display: 'Backend', active: true }, { id: 'Q', list: 'T', display: 'Qualität', active: true }],
    regexes: [], formulas: [], counters: [{ id: 'NK1', name: 'Objekte', schema: 'P-{SEQ:6}', start: 1, step: 1, last: n, reset: 'Nie', reservations: [] }],
  });
  const ids = rows.map((r) => r[0]);
  service.setRelations(id, info().revision, { v: 1, blocks: [], blockOf: {}, links: ids.slice(1).map((o, i) => ({ from: ids[i], to: o, type: 'EA', lag: 0 })),
    plan: { start: '2027-01-04', durationCol: 3, dateCol: null, defaultDays: 2, workdays: [1, 2, 3, 4, 5], holidays: [] } });
  await time('Projekt öffnen', () => service.open(id));
  const data = service.repo.data(id);
  await time('Termine berechnen', () => planOf(data));
  await time('Regelprüfung (alle)', () => data.rows.forEach((r) => violations(data, r)));
  await time('Bericht', () => reportOf(data, { id: 'A', name: 'Alle', sections: ['Kennzahlen', 'Objekte', 'Termine'], fields: [] }, 'P', '2027-01-04'));
  const sheets = await time('Master: Blätter', () => masterSheets(data, { id, name: 'P', revision: info().revision }));
  await time('Master: Vertragsprüfung', () => checkMaster(sheets));
  const file = await time('Master: XLSX schreiben', () => masterBook(data, sheets, 'kompatibel'));
  await time('XLSX lesen (1. Blatt)', () => readBack(file));
  await time('Wert ändern', () => service.setValue(id, Math.floor(n / 2), 1, 'Geändert'));
  await time('Master-Import', () => service.importMaster('Kopie', sheets));
  await time('Automatischer Master-Export (1 Projekt)', () => service.setMasterRoot(syncDir).then(() => service.exportMasterNow(id)));
  const edited = structuredClone(sheets); edited['Arbeitspakete'][2][1] = 'Extern';
  await time('Merge-Vorschau', () => service.previewMasterMerge(id, edited));
  await time('Sicherung', () => service.backup(id));
  results.at(-1).cells['Spitze RSS MB'] = Math.round(peak.rss / 1048576);
  service.close();
  rmSync(dir, { recursive: true, force: true });
  rmSync(syncDir, { recursive: true, force: true });
}
const labels = Object.keys(results[0].cells);
console.log(`Umgebung: Node ${process.version}, ${process.platform} ${process.arch}, ${cpus().length} × ${cpus()[0]?.model.trim()}, ${Math.round(totalmem() / 1073741824)} GB RAM\n`);
console.log('| Szenario | ' + results.map((r) => r.n + ' Objekte').join(' | ') + ' |');
console.log('|---|' + results.map(() => '---:').join('|') + '|');
for (const l of labels) console.log(`| ${l}${l.includes('MB') ? '' : ' (ms)'} | ` + results.map((r) => r.cells[l]).join(' | ') + ' |');
