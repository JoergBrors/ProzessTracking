// Writes the Excel examples of docs/v3/beispiele from the invented demo project: a handout and the same file filled in.
// Run after `npm run build`: node scripts/node.mjs scripts/delegation-examples.mjs
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { AppService } from '../dist/service/app-service.js';
import { zip } from '../dist/service/xlsx.js';

const out = resolve('docs/v3/beispiele'), dir = mkdtempSync(join(tmpdir(), 'pt-ex-'));
mkdirSync(out, { recursive: true });
const service = new AppService(dir);
try {
  const project = service.createDemo('Beispielprojekt');
  const data = service.open(project).data, label = data.headers[data.label];
  const handout = join(out, 'delegation-ausgabe.xlsx');
  const modes = data.headers.map((h) => (h === label || h === 'Ort' ? 'write' : 'read'));
  service.exportDelegation(project, handout, [0], modes, { blank: 3 }, { recipient: 'Team Nord', description: 'Beispiel' });

  // the parts of the workbook (a zip without compression)
  const file = readFileSync(handout), parts = {};
  for (let at = 0; file.readUInt32LE(at) === 0x04034b50;) {
    const size = file.readUInt32LE(at + 18), name = file.readUInt16LE(at + 26), start = at + 30 + name + file.readUInt16LE(at + 28);
    parts[file.toString('utf8', at + 30, at + 30 + name)] = file.subarray(start, start + size);
    at = start + size;
  }
  // columns of the entry sheet: ID first; rows 3 and 4 are the first empty rows
  let sheet = parts['xl/worksheets/sheet2.xml'].toString('utf8');
  const fill = (ref, value) => {
    const cell = new RegExp(`(<c r="${ref}" s="\\d+" t="inlineStr"><is><t xml:space="preserve">)[^<]*(</t>)`);
    if (!cell.test(sheet)) throw Error('Zelle fehlt: ' + ref);
    sheet = sheet.replace(cell, `$1${value}$2`);
  };
  fill('A3', 'NEU-001');
  fill('A4', 'NE4-001'); // a duplicate, shown as such in the preview
  parts['xl/worksheets/sheet2.xml'] = sheet;
  writeFileSync(join(out, 'delegation-rueckgabe.xlsx'), zip(parts));
} finally {
  service.close();
  rmSync(dir, { recursive: true, force: true });
}
