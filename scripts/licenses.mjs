// Fails on a dependency with a licence outside the allow list.
import { readFileSync } from 'node:fs';

const allowed = /^\(?(MIT|ISC|Apache-2\.0|BSD-2-Clause|BSD-3-Clause|0BSD|BlueOak-1\.0\.0|CC0-1\.0|CC-BY-4\.0|Python-2\.0|MPL-2\.0|WTFPL|Unlicense)/;
const lock = JSON.parse(readFileSync('package-lock.json', 'utf8'));
const bad = [], count = {};
for (const [path, meta] of Object.entries(lock.packages)) {
  if (!path) continue;
  let license = meta.license;
  if (!license) {
    try { license = JSON.parse(readFileSync(path + '/package.json', 'utf8')).license; } catch { if (meta.optional) continue; }
  }
  count[license] = (count[license] || 0) + 1;
  if (!license || !allowed.test(license)) bad.push(path + ': ' + license);
}
console.log(count);
if (bad.length) { console.error('Not allowed:\n' + bad.join('\n')); process.exit(1); }
