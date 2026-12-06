// Release manifest for Store artifacts: commit, version and SHA-256 of every file, so that a later deployment
// can prove it deploys exactly what was built and tested.  create <dir> <commit> <version> | verify <dir> <expectedCommit>
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const sha = (f) => createHash('sha256').update(readFileSync(f)).digest('hex');
export function createManifest(dir, commit, version) {
  const files = Object.fromEntries(readdirSync(dir).filter((f) => f !== 'manifest.json').sort().map((f) => [f, sha(join(dir, f))]));
  return { commit, version, files };
}
export function verifyManifest(dir, manifest, expectedCommit) {
  const problems = [];
  if (!/^[0-9a-f]{40}$/.test(manifest?.commit ?? '')) problems.push('Manifest ohne gültigen Commit');
  else if (expectedCommit && manifest.commit !== expectedCommit) problems.push(`Commit im Manifest (${manifest.commit}) ist nicht der erwartete (${expectedCommit})`);
  const names = Object.keys(manifest?.files ?? {});
  if (!names.length) problems.push('Manifest ohne Dateien');
  for (const [f, h] of Object.entries(manifest?.files ?? {})) {
    let actual; try { actual = sha(join(dir, f)); } catch { problems.push('Datei fehlt: ' + f); continue; }
    if (actual !== h) problems.push('Prüfsumme weicht ab: ' + f);
  }
  for (const f of readdirSync(dir)) if (f !== 'manifest.json' && !names.includes(f)) problems.push('Datei nicht im Manifest: ' + f);
  return problems;
}
if (process.argv[1]?.endsWith('manifest.mjs')) {
  const [cmd, dir, a, b] = process.argv.slice(2);
  if (cmd === 'create') { writeFileSync(join(dir, 'manifest.json'), JSON.stringify(createManifest(dir, a, b), null, 2)); console.log('Manifest geschrieben'); }
  else if (cmd === 'verify') {
    const p = verifyManifest(dir, JSON.parse(readFileSync(join(dir, 'manifest.json'), 'utf8')), a);
    if (p.length) { for (const x of p) console.error('::error::' + x); process.exit(1); }
    console.log('Manifest geprüft: Commit und SHA-256 stimmen.');
  } else { console.error('Aufruf: manifest.mjs create|verify <Ordner> ...'); process.exit(2); }
}
