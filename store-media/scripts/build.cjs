// Builds the Microsoft Store publishing package: art, screenshots, trailer, texts, validation, upload assistant, ZIP.
// Run after "npm run build": node store-media/scripts/build.cjs [--no-trailer] [--4k]
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { root, json, sha256, png } = require('./lib.cjs');
const art = require('./art.cjs');
const screenshots = require('./screenshots.cjs');
const validate = require('./validate.cjs');
const assistant = require('./assistant.cjs');

async function main() {
  const options = { trailer: !process.argv.includes('--no-trailer'), scale: process.argv.includes('--4k') ? 3 : 1.5 };
  const version = json('package.json').version;
  const wanted = process.env.PT_VERSION;
  if (wanted && wanted !== version) throw Error(`Angefordert ist Version ${wanted}, der Stand enthält ${version}.`);
  const git = (...a) => execFileSync('git', a, { cwd: root, encoding: 'utf8' }).trim();
  const commit = git('rev-parse', 'HEAD'), dirty = git('status', '--porcelain', '--untracked-files=no') !== '';
  const base = path.join(root, 'build.noindex/store-media'), name = 'ProzessTracking-MicrosoftStore-Publishing', pack = path.join(base, name);
  fs.rmSync(base, { recursive: true, force: true });
  const folder = (...p) => { const d = path.join(pack, ...p); fs.mkdirSync(d, { recursive: true }); return d; };
  const at = (dir, file) => path.join(folder(dir), file);

  console.log('Grafiken');
  await art(folder('03-store-logos'), folder('04-promotional-art'), folder('08-branding-extras'));
  console.log('Screenshots');
  await screenshots(folder('02-screenshots', 'de-DE'), options.scale);
  if (options.trailer) {
    console.log('Trailer');
    const out = path.join(base, 'trailer');
    execFileSync(process.execPath, [path.join(root, 'scripts/trailer.cjs')], { stdio: 'inherit', env: { ...process.env, TRAILER_OUT: out } });
    for (const f of ['trailer-de.mp4', 'trailer-de-thumbnail.png', 'trailer-de.vtt', 'trailer-de-audiodescription.mp3', 'trailer-de-transcript.txt', 'scenes.json']) fs.copyFileSync(path.join(out, f), at('05-trailers/de-DE', f));
  }

  console.log('Texte');
  const listings = json('store/metadata.json').listings, extra = json('store-media/locales/listing-extra.json'), shots = json('store-media/config/screenshots.json');
  const texts = {};
  for (const [lang, key] of [['de-DE', 'de-de'], ['en-US', 'en-us']]) {
    const l = listings[key], captions = Object.fromEntries(shots.scenarios.map((s) => [s.file, s[lang]])), dir = `01-store-listing/${lang}`;
    const files = { 'product-name': l.title, description: l.description, 'short-description': l.shortDescription, 'whats-new': extra.firstSubmission ? '' : l.releaseNotes, 'product-features': l.features.join('\n'), 'search-terms': l.keywords.join('\n'), 'trailer-title': extra[lang].trailerTitle };
    for (const [f, value] of Object.entries(files)) if (value) fs.writeFileSync(at(dir, f + '.txt'), value + '\n');
    texts[lang] = { ...files, captions };
    fs.writeFileSync(at(dir, 'screenshot-captions.json'), JSON.stringify(captions, null, 1));
    fs.writeFileSync(at(dir, 'store-listing.json'), JSON.stringify({ language: lang, ...files, captions, publisher: extra.publisher, copyright: extra.copyright, supportContact: extra.supportContact, supportUrl: extra.supportUrl || null, privacyPolicyUrl: extra.privacyPolicyUrl || null }, null, 1));
    fs.writeFileSync(at(dir, 'store-listing.md'), Object.entries(files).filter(([, v]) => v).map(([k, v]) => `## ${k}\n\n${v}\n`).join('\n'));
  }
  for (const f of ['partner-center-upload-guide.md', 'publishing-checklist.md', 'microsoft-store-requirements.md']) fs.copyFileSync(path.join(root, 'docs/publishing/microsoft-store', f), at('07-documentation', f));
  fs.writeFileSync(at('07-documentation', 'release-notes.md'), `# ${version}\n\n${listings['de-de'].releaseNotes}\n\n${listings['en-us'].releaseNotes}\n`);

  console.log('Prüfung');
  const report = await validate(pack, options);
  const info = { version, commit, dirty, created: new Date().toISOString(), trailer: options.trailer, scale: options.scale };
  const checks = (file) => at('06-validation', file);
  fs.writeFileSync(checks('build-information.json'), JSON.stringify(info, null, 1));
  fs.writeFileSync(checks('validation-report.json'), JSON.stringify({ ...info, status: report.status, results: report.results }, null, 1));
  if (options.trailer) fs.writeFileSync(checks('ffprobe-report.json'), JSON.stringify(report.probe, null, 1));
  assistant.report(checks('validation-report.html'), info, report);
  if (report.status === 'FAIL') {
    console.error(report.results.filter((r) => r.status === 'FAIL'));
    throw Error('Technische Pflichtprüfungen sind fehlgeschlagen; es wird kein Paket erstellt.');
  }
  await assistant.contactSheet(pack, checks('contact-sheet.png'), shots.scenarios);
  assistant.start(path.join(pack, 'START-HERE.html'), info, report, texts, shots, extra);
  fs.writeFileSync(path.join(pack, 'README.md'), `# ProzessTracking ${version} – Microsoft-Store-Paket\n\nÖffnen Sie START-HERE.html. Commit ${commit}${dirty ? ' mit nicht eingecheckten Änderungen' : ''}. Prüfstand: ${report.status}.\nNichts wird automatisch eingereicht.\n`);
  const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]));
  const rel = (f) => path.relative(pack, f).replaceAll('\\', '/');
  const csv = (v) => `"${String(v).replaceAll('"', '""')}"`;
  fs.writeFileSync(checks('media-inventory.csv'), ['file,bytes,sha256', ...walk(pack).map((f) => [rel(f), fs.statSync(f).size, sha256(f)].map(csv).join(','))].join('\n') + '\n');
  const screenshotsInfo = shots.scenarios.map((s) => {
    const img = png(path.join(pack, '02-screenshots/de-DE', s.file));
    return { file: s.file, title: s.title, captions: { 'de-DE': s['de-DE'], 'en-US': s['en-US'] }, storeOrder: shots.recommended.indexOf(s.nr) + 1 || null, scenario: s.scenario, commit, version, resolution: `${img.width}x${img.height}`, bytes: img.bytes };
  });
  fs.writeFileSync(path.join(pack, 'manifest.json'), JSON.stringify({ ...info, status: report.status, screenshots: screenshotsInfo, files: walk(pack).map(rel) }, null, 1));
  fs.writeFileSync(path.join(pack, 'SHA256SUMS.txt'), walk(pack).filter((f) => !f.endsWith('SHA256SUMS.txt')).map((f) => `${sha256(f)}  ${rel(f)}`).join('\n') + '\n');

  const zip = `ProzessTracking-${version}-MicrosoftStore-Publishing.zip`;
  // bsdtar of Windows and macOS writes ZIP when the name ends in .zip
  execFileSync(process.platform === 'win32' ? 'C:\\Windows\\System32\\tar.exe' : 'bsdtar', ['-a', '-cf', zip, name], { cwd: base });
  fs.copyFileSync(checks('validation-report.html'), path.join(base, `ProzessTracking-${version}-StoreMedia-Validation.html`));
  fs.writeFileSync(path.join(base, `ProzessTracking-${version}-StoreMedia-SHA256SUMS.txt`), `${sha256(path.join(base, zip))}  ${zip}\n`);
  console.log(`${report.status}: ${path.join(base, zip)} (${(fs.statSync(path.join(base, zip)).size / 1e6).toFixed(1)} MB)`);
}
main().catch((e) => { console.error(e.message ?? e); process.exit(1); });
