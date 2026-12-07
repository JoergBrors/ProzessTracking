// Reads a master workbook that this application has just written (stored ZIP, inline texts, own styles) and checks that the project
// can be rebuilt from the file. Not a general XLSX reader: files of users are read by the renderer.
import { crc32 } from 'node:zlib';
import type { ProjectData } from '../domain/model.js';
import { formatKind, numericCell } from '../domain/v2/cells.js';
import { checkMaster } from '../domain/v2/contract.js';
import { projectFromMaster } from '../domain/v2/master.js';

function entries(file: Buffer): Map<string, string> {
  const out = new Map<string, string>();
  for (let at = 0; file.readUInt32LE(at) === 0x04034b50;) {
    const crc = file.readUInt32LE(at + 14), size = file.readUInt32LE(at + 18), nameLength = file.readUInt16LE(at + 26);
    const start = at + 30 + nameLength + file.readUInt16LE(at + 28), data = file.subarray(start, start + size);
    if (data.length !== size || crc32(data) !== crc) throw Error('XLSX-Prüfung: Eintrag beschädigt.');
    out.set(file.toString('utf8', at + 30, at + 30 + nameLength), data.toString('utf8'));
    at = start + size;
  }
  return out;
}
const unescape = (s: string) => s.replace(/&(amp|lt|gt|quot|apos);/g, (_, n: string) => ({ amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" })[n]!);
const column = (ref: string) => [...ref.match(/^[A-Z]+/)![0]].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0) - 1;
// the number formats of the cell styles this application writes (see STYLES in xlsx.ts)
const KINDS = [formatKind(0), formatKind(49), formatKind(164, 'yyyy\\-mm\\-dd'), formatKind(165, '#,##0.00\\ "€"'), formatKind(166, '0.0#######%'), formatKind(0)];

export function readOwnWorkbook(file: Buffer): Record<string, string[][]> {
  const zip = entries(file), sheets: Record<string, string[][]> = {};
  const names = [...(zip.get('xl/workbook.xml') ?? '').matchAll(/<sheet name="([^"]*)"/g)].map((m) => unescape(m[1]!));
  names.forEach((name, i) => {
    const rows: string[][] = [];
    for (const row of (zip.get(`xl/worksheets/sheet${i + 1}.xml`) ?? '').matchAll(/<row r="\d+">(.*?)<\/row>/gs)) {
      const values: string[] = [];
      for (const cell of row[1]!.matchAll(/<c r="([A-Z]+\d+)"(?: s="(\d+)")?(?: t="(\w+)")?>(.*?)<\/c>/gs)) {
        const [, ref, style, type, body] = cell;
        const raw = unescape((type === 'inlineStr' ? /<t[^>]*>(.*?)<\/t>/s : /<v>(.*?)<\/v>/s).exec(body!)?.[1] ?? '');
        if (!raw.trim()) continue;
        values[column(ref!)] = type ? raw : numericCell(raw, KINDS[Number(style ?? 0)] ?? 'number', { typed: true });
      }
      if (values.some((v) => v?.trim())) rows.push(Array.from(values, (v) => v ?? ''));
    }
    if (rows.length) sheets[name] = rows;
  });
  return sheets;
}

const number = (v: string) => (/^-?\d+(\.\d+)?$/.test(v) ? String(Number(v)) : v.trim());
/** What must survive: fields, values, structure, risks, resources, budget and milestones. */
const core = (d: ProjectData) => JSON.stringify([
  d.headers, d.rows.map((r) => r.map(number)), d.steps.map((s) => [s.col, s.required, [...s.deps].sort()]),
  d.rel?.blocks.map((b) => [b.id, b.name]) ?? [], Object.entries(d.rel?.blockOf ?? {}).sort(), (d.rel?.links ?? []).map((l) => [l.from, l.to, l.type, l.lag].join()).sort(),
  d.rel?.risks?.map((r) => r.risk) ?? [], d.rel?.mgmt?.resources?.map((r) => r.name) ?? [], (d.rel?.mgmt?.assignments ?? []).map((a) => `${a.object} ${a.resource}`).sort(),
  d.rel?.mgmt?.budget?.map((b) => [b.name, b.planned]) ?? [], d.rel?.tracking?.milestones.map((m) => [m.name, m.due]) ?? [],
]);

/** Throws unless the file satisfies the Excel contract and the project read from it matches. */
export function verifyMasterFile(file: Buffer, data: ProjectData): void {
  const sheets = readOwnWorkbook(file);
  const problem = checkMaster(sheets).find((f) => f.severity === 'error' && f.code !== 'counter-behind');
  if (problem) throw Error('Rücklese-Prüfung: ' + problem.message);
  if (core(projectFromMaster(sheets).data) !== core(data)) throw Error('Rücklese-Prüfung: Die Master-Datei ergibt nicht dasselbe Projekt.');
}
