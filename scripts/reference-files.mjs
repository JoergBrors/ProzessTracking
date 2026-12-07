// Reference master files, generated from the schema contract (fictitious data only).
// `node scripts/reference-files.mjs [folder]` writes them; tests/e2e/reference.spec.cjs imports every one with the real reader.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { CATALOG } from '../dist/domain/v2/catalog.js';
import { masterSheets } from '../dist/domain/v2/master.js';
import { masterBook } from '../dist/service/master-book.js';
import { workbook } from '../dist/service/xlsx.js';

const TYPES = ['Text', 'Langtext', 'Zahl', 'Währung', 'Prozent', 'Datum', 'Ja/Nein', 'URL', 'E-Mail'];
const sample = ['kurz', 'zwei\nZeilen 😀', '1.234', '12.50', '25', '2027-02-28', 'Ja', 'https://example.org/', 'test@example.org'];
const project = (headers, rows, extra = {}) => ({ version: 1, headers, id: 0, label: 1, steps: [{ col: headers.length - 1, required: false, deps: [] }], rows, ...extra });

export function referenceFiles() {
  const book = (data, name) => { const sheets = masterSheets(data, { id: '00000000-0000-4000-8000-000000000001', name, revision: 1 }); return { sheets, file: masterBook(data, sheets, 'kompatibel') }; };
  const ok = {};
  const add = (key, data) => { ok[key] = { data, file: book(data, key).file }; };
  add('leer', project(['Objekt-ID', 'Name', 'Status'], []));
  add('minimal', project(['Objekt-ID', 'Name', 'Status'], [['0007', 'Beispiel', 'Offen']]));
  add('alle-feldtypen', project(['Objekt-ID', 'Name', ...TYPES.map((t) => 'F ' + t), 'Status'], [['A-1', 'Typen', ...sample, 'Offen']],
    { defs: { v: 1, lists: [], entries: [], regexes: [], formulas: [], counters: [], fields: TYPES.map((type, i) => ({ col: i + 2, type })) } }));
  for (const demo of CATALOG) add('demo-' + demo.id, demo.data('2027-01-04'));

  const base = book(ok.minimal.data, 'x').sheets;
  const rows = (sheets) => workbook(Object.entries(sheets).map(([name, r]) => ({ name, rows: r })));
  const { ['Felddefinitionen']: _gone, ...without } = base;
  const rejected = {
    'fehlendes-blatt': rows(without),
    'doppelte-spalte': rows({ ...base, 'Arbeitspakete': base['Arbeitspakete'].map((r) => [...r, r[1]]) }),
    'defekter-langtext': rows({ ...base, 'Zelltext': [['ID', 'Teil', 'Inhalt'], ['9', '1', 'ohne Verweis']] }),
    'kein-zip': Buffer.from('keine Excel-Datei'),
    'abgeschnitten': ok.minimal.file.subarray(0, ok.minimal.file.length >> 1),
  };
  return { ok, rejected };
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const out = process.argv[2] ?? 'build.noindex/reference';
  mkdirSync(out, { recursive: true });
  const { ok, rejected } = referenceFiles();
  for (const [k, v] of Object.entries(ok)) writeFileSync(join(out, k + '.master.xlsx'), v.file);
  for (const [k, v] of Object.entries(rejected)) writeFileSync(join(out, 'fehler-' + k + '.xlsx'), v);
  console.log(`${Object.keys(ok).length} gültige und ${Object.keys(rejected).length} fehlerhafte Dateien in ${out}`);
}
