// Checks the Store listing texts and that the package identity matches the repository variables.
// Usage: node scripts/store/check-metadata.mjs [--package path/to/package.appx]   (Windows: reads AppxManifest.xml from the package)
// Environment (optional, from repository variables): STORE_PACKAGE_NAME, STORE_PACKAGE_PUBLISHER, STORE_PUBLISHER_DISPLAY_NAME.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

/** Limits are deliberately tighter than the Partner Center's own, so that a text never fails at submission. */
export const LIMITS = { title: 100, shortDescription: 200, description: 10000, feature: 200, features: 20, releaseNotes: 1500, keywords: 7, keyword: 30 };
/** Markers of working notes that must never reach a public listing or release notes. */
export const EDITORIAL = /\b(TODO|FIXME|TBD|XXX|lorem ipsum|Platzhalter|placeholder|hier einf(ü|ue)gen|insert here|Entwurf|DRAFT)\b|<[A-Z_ ]{3,}>|\[(…|\.\.\.|ersetzen|replace)[^\]]*\]/i;
export const LANGUAGES = ['de-de', 'en-us'];

export function checkMetadata(meta) {
  const problems = [];
  const listings = meta?.listings ?? {};
  for (const lang of LANGUAGES) if (!listings[lang]) problems.push(`Sprache fehlt: ${lang}`);
  for (const lang of Object.keys(listings)) if (!LANGUAGES.includes(lang)) problems.push(`Unerwartete Sprache: ${lang}`);
  for (const [lang, l] of Object.entries(listings)) {
    const need = (key, max) => {
      if (typeof l[key] !== 'string' || !l[key].trim()) problems.push(`${lang}: ${key} fehlt`);
      else if (l[key].length > max) problems.push(`${lang}: ${key} hat ${l[key].length} Zeichen, erlaubt sind ${max}`);
    };
    need('title', LIMITS.title); need('shortDescription', LIMITS.shortDescription); need('description', LIMITS.description); need('releaseNotes', LIMITS.releaseNotes);
    if (!Array.isArray(l.features) || !l.features.length || l.features.length > LIMITS.features) problems.push(`${lang}: 1 bis ${LIMITS.features} Funktionen nötig`);
    else for (const f of l.features) if (typeof f !== 'string' || !f.trim() || f.length > LIMITS.feature) problems.push(`${lang}: ungültige Funktion „${String(f).slice(0, 30)}“`);
    if (!Array.isArray(l.keywords) || !l.keywords.length || l.keywords.length > LIMITS.keywords) problems.push(`${lang}: 1 bis ${LIMITS.keywords} Schlüsselwörter nötig`);
    else for (const k of l.keywords) if (typeof k !== 'string' || !k.trim() || k.length > LIMITS.keyword) problems.push(`${lang}: ungültiges Schlüsselwort „${k}“`);
    // No e-mail addresses, paths or tokens in public texts.
    const all = JSON.stringify(l);
    // No editorial working notes in public texts (placeholders, instructions to the author).
    if (EDITORIAL.test(all)) problems.push(`${lang}: redaktionelle Arbeitsanweisung oder Platzhalter im Text`);
    if (/[\w.+-]+@[\w-]+\.[\w.]+/.test(all) || /[A-Za-z]:\\\\/.test(all) || /https?:\/\/\S*(token|secret|key)=/i.test(all)) problems.push(`${lang}: persönliche oder geheime Angaben im Text`);
  }
  return problems;
}

/** Compares the identity in an AppxManifest.xml with the expected values. Empty expectations are skipped. */
export function checkIdentity(manifestXml, expected) {
  const problems = [];
  const identity = /<Identity\b[^>]*>/.exec(manifestXml)?.[0] ?? '';
  const attr = (name) => new RegExp(`\\b${name}="([^"]*)"`).exec(identity)?.[1];
  const display = /<PublisherDisplayName>([^<]*)</.exec(manifestXml)?.[1];
  const pairs = [['Name', attr('Name'), expected.name], ['Publisher', attr('Publisher'), expected.publisher], ['PublisherDisplayName', display, expected.displayName]];
  for (const [label, actual, wanted] of pairs) {
    if (!actual) problems.push(`${label} fehlt im Paket`);
    else if (wanted && actual !== wanted) problems.push(`${label} im Paket weicht von der Repository-Variable ab`);
  }
  if (!/^\d+\.\d+\.\d+\.0$/.test(attr('Version') ?? '')) problems.push('Paketversion muss a.b.c.0 sein');
  return problems;
}

if (process.argv[1]?.endsWith('check-metadata.mjs')) {
  const problems = checkMetadata(JSON.parse(readFileSync(new URL('../../store/metadata.json', import.meta.url), 'utf8')));
  const i = process.argv.indexOf('--package');
  if (i > 0) {
    const manifest = execFileSync('powershell', ['-NoProfile', '-NonInteractive', '-Command',
      `Add-Type -AssemblyName System.IO.Compression.FileSystem; $z = [IO.Compression.ZipFile]::OpenRead('${resolve(process.argv[i + 1])}'); $r = New-Object IO.StreamReader($z.GetEntry('AppxManifest.xml').Open()); $r.ReadToEnd(); $r.Close(); $z.Dispose()`], { encoding: 'utf8' });
    problems.push(...checkIdentity(manifest, {
      name: process.env['STORE_PACKAGE_NAME'], publisher: process.env['STORE_PACKAGE_PUBLISHER'], displayName: process.env['STORE_PUBLISHER_DISPLAY_NAME'],
    }));
  }
  if (problems.length) { for (const p of problems) console.error('::error::' + p); process.exit(1); }
  console.log('Store-Texte (de-de, en-us)' + (i > 0 ? ' und Paketidentität' : '') + ' sind in Ordnung.');
}
