// Visual baselines and the release gate.
//   node scripts/visual-baseline.mjs hash    prints the hash of the sources that decide how the compared views look
//   node scripts/visual-baseline.mjs stamp [--platform win32|darwin]   writes tests/visual/BASELINE.<platform>.json (run by the workflow "Prepare release" after it made the images)
//   node scripts/visual-baseline.mjs check [--platforms win32,darwin]   exits 1 if the images are older than the sources (used by `npm run release:check` and by the CI)
// The images themselves are only ever made on the CI runners (CLAUDE.md); this file only decides whether they are still current.
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(fileURLToPath(import.meta.url), '..', '..');
/** One stamp per platform: a platform that is not built keeps its old stamp (and its old images) until it is built again. */
export const PLATFORMS = ['win32', 'darwin'];
export const stampFile = (platform) => join('tests', 'visual', `BASELINE.${platform}.json`);

// Files whose content changes the compared views: the renderer (without the help texts and pictures), the demo data and the comparing test itself.
const INCLUDED = [join('src', 'renderer'), join('src', 'domain', 'demos.ts'), 'playwright.config.cjs', join('tests', 'e2e', 'features.spec.cjs')];
const SKIPPED = [join('src', 'renderer', 'help'), join('src', 'renderer', 'help-content.ts')];

function files(root, path, out = []) {
  const full = join(root, path);
  if (SKIPPED.some((s) => path === s)) return out;
  if (!existsSync(full)) return out;
  if (readdirSafe(full) === null) { out.push(path); return out; }
  for (const name of readdirSync(full).sort()) files(root, join(path, name), out);
  return out;
}
function readdirSafe(full) {
  try { return readdirSync(full); } catch { return null; }
}

/** SHA-256 over path and content of the relevant files. Line endings are normalised, so Windows and macOS agree. */
export function sourceHash(root = ROOT) {
  const hash = createHash('sha256');
  const list = INCLUDED.flatMap((p) => files(root, p)).filter((p) => /\.(ts|css|html|cjs)$/.test(p)).sort();
  for (const path of list) {
    hash.update(path.split(sep).join('/') + '\0');
    hash.update(readFileSync(join(root, path), 'utf8').replace(/\r\n/g, '\n') + '\0');
  }
  return hash.digest('hex');
}

/** Which platforms have to be current: Windows always, macOS only if it is built (repository variable BUILD_MACOS). */
export const platformsFor = (macEnabled) => (macEnabled ? ['win32', 'darwin'] : ['win32']);

export function checkStamp(root = ROOT, platforms = PLATFORMS) {
  const now = sourceHash(root), problems = [];
  for (const platform of platforms) {
    const file = join(root, stampFile(platform));
    if (!existsSync(file)) { problems.push(`${stampFile(platform)} fehlt`); continue; }
    if (JSON.parse(readFileSync(file, 'utf8')).sourceHash !== now) problems.push(`${platform}: veraltet`);
  }
  return problems.length
    ? { ok: false, platforms, message: `Referenzbilder nicht aktuell (${problems.join(', ')}). Die Oberfläche oder der Test hat sich geändert. Vor dem Tag v<Version> den Tag p<Version> setzen (Workflow "Prepare release") und den PR mit den neuen Bildern mergen.` }
    : { ok: true, platforms, message: `Referenzbilder passen zu den Quellen (${platforms.join(', ')}).` };
}

const argument = (name) => { const i = process.argv.indexOf('--' + name); return i > 0 ? process.argv[i + 1] : undefined; };

if (process.argv[1] && fileURLToPath(import.meta.url) === join(process.argv[1])) {
  const mode = process.argv[2];
  if (mode === 'hash') console.log(sourceHash());
  else if (mode === 'stamp') {
    const platform = argument('platform') ?? process.platform;
    if (!PLATFORMS.includes(platform)) { console.error('--platform win32 | darwin'); process.exit(2); }
    writeFileSync(join(ROOT, stampFile(platform)), JSON.stringify({ platform, sourceHash: sourceHash(), note: 'Von scripts/visual-baseline.mjs stamp; die Bilder entstehen im Workflow "Prepare release".' }, null, 2) + '\n');
    console.log('Geschrieben: ' + relative(ROOT, join(ROOT, stampFile(platform))));
  } else if (mode === 'check') {
    const platforms = (argument('platforms') ?? PLATFORMS.join(',')).split(',').filter(Boolean);
    const r = checkStamp(ROOT, platforms);
    console.log(r.message);
    process.exit(r.ok ? 0 : 1);
  } else { console.error('Aufruf: hash | stamp [--platform p] | check [--platforms a,b]'); process.exit(2); }
}
