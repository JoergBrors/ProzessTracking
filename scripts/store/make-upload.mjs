// Bundles the per-architecture packages into one .msixupload (a ZIP with the packages) for the Store.
// Usage: node scripts/store/make-upload.mjs <out.msixupload> <package.appx|msix> [...]
import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdtempSync, rmSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';
import { tmpdir } from 'node:os';

const [out, ...packages] = process.argv.slice(2);
if (!out || !packages.length) { console.error('Aufruf: make-upload.mjs <out.msixupload> <Paket> ...'); process.exit(2); }
for (const p of packages) if (!existsSync(p)) { console.error('Paket fehlt: ' + p); process.exit(1); }
const work = mkdtempSync(join(tmpdir(), 'pt-upload-'));
try {
  const names = packages.map((p) => basename(p));
  for (const p of packages) copyFileSync(p, join(work, basename(p)));
  const zip = join(work, 'upload.zip');
  if (process.platform === 'win32') {
    execFileSync('powershell', ['-NoProfile', '-NonInteractive', '-Command',
      `Compress-Archive -Path ${names.map((n) => `'${join(work, n)}'`).join(',')} -DestinationPath '${zip}' -CompressionLevel Optimal`]);
  } else {
    execFileSync('zip', ['-j', '-q', zip, ...names.map((n) => join(work, n))]);
  }
  copyFileSync(zip, resolve(out)); // copy, not rename: the temp folder can be on another drive
  console.log('Upload-Paket: ' + out + ' mit ' + names.join(', '));
} finally { rmSync(work, { recursive: true, force: true }); }
