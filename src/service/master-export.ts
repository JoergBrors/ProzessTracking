// Automatic master workbook: one stable file per project in a chosen folder. Written next to the target, checked, then moved into place,
// so that the last valid file stays until a new complete one exists. A file locked by Excel is retried; the final failure is reported.
import { randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { readBack } from './xlsx.js';

/** File name that stays the same while the project exists: readable name plus the start of the project id. */
export function masterFileName(name: string, uuid: string): string {
  const safe = name.replace(/[<>:"/\|?*\u0000-\u001f]/g, '_').replace(/[. ]+$/g, '').trim().slice(0, 80) || 'Projekt';
  return `${safe} [${uuid.slice(0, 8)}].master.xlsx`;
}

const LOCKED = new Set(['EBUSY', 'EPERM', 'EACCES']);
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Throws unless the buffer is a complete workbook (every stored part has a valid checksum). */
export function checkWorkbook(file: Buffer): void {
  readBack(file); // verifies the CRC of every part; throws on damage
  if (!file.includes(Buffer.from('xl/workbook.xml')) || !file.includes(Buffer.from('xl/worksheets/sheet1.xml'))) throw Error('Die Arbeitsmappe ist unvollständig.');
}

/**
 * Publishes `file` as `<folder>/<name>`. Returns the number of attempts used.
 * Steps: write a temporary file in the same folder, check it, replace the target (retrying while it is locked).
 */
export async function publishMaster(file: Buffer, folder: string, name: string, options: { attempts?: number; delayMs?: number; fault?: (point: string) => void; /** throws if the target must not be replaced */ guard?: () => void } = {}): Promise<number> {
  const attempts = options.attempts ?? 4, delay = options.delayMs ?? 400;
  if (!existsSync(folder)) mkdirSync(folder, { recursive: true });
  const target = join(folder, name), tmp = join(folder, '.' + randomUUID().slice(0, 8) + '.tmp');
  try {
    writeFileSync(tmp, file);
    options.fault?.('after-write');
    checkWorkbook(readFileSync(tmp)); // what is on disk, not what was in memory
    for (let n = 1; ; n++) {
      try {
        options.fault?.('before-replace');
        options.guard?.(); // checked immediately before every attempt
        renameSync(tmp, target);
        return n;
      } catch (e) {
        if (!LOCKED.has((e as NodeJS.ErrnoException).code ?? '') || n >= attempts) throw e;
        await sleep(delay);
      }
    }
  } finally {
    rmSync(tmp, { force: true });
  }
}
