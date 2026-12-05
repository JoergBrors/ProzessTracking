// Writes SHA-256 sums for the installers of a directory; fails if there are none.
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const [dir, out] = process.argv.slice(2);
const files = readdirSync(dir).filter((f) => /\.(dmg|exe)$/.test(f));
if (!files.length) throw Error('no installers in ' + dir);
writeFileSync(join(dir, out), files.map((f) => createHash('sha256').update(readFileSync(join(dir, f))).digest('hex') + '  ' + f + '\n').join(''));
