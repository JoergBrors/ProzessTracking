// Puts the listing texts of store/metadata.json into a submission JSON (output of `msstore submission get`).
// Only fields that already exist in the submission are set (case-insensitive, the casing of the submission is kept);
// everything else (images, privacy policy, pricing ...) stays untouched. Fields we have but the submission lacks are reported, not invented.
// Usage: node scripts/store/merge-metadata.mjs <submission.json> <out.json> [--release-notes-de "..." --release-notes-en "..."]
import { readFileSync, writeFileSync } from 'node:fs';
import { checkMetadata } from './check-metadata.mjs';

const FIELDS = { title: 'Title', shortDescription: 'ShortDescription', description: 'Description', releaseNotes: 'ReleaseNotes', features: 'Features', keywords: 'Keywords' };
const findKey = (obj, name) => Object.keys(obj ?? {}).find((k) => k.toLowerCase() === name.toLowerCase());

export function mergeListings(submission, meta, notes = {}) {
  const problems = checkMetadata(meta);
  if (problems.length) throw new Error('Store-Texte ungültig: ' + problems.join('; '));
  const out = structuredClone(submission);
  const listingsKey = findKey(out, 'Listings');
  if (!listingsKey) throw new Error('Die Einreichung enthält keine Listings: Sprachen müssen zuerst im Partner Center angelegt sein.');
  const report = { applied: [], skipped: [] };
  for (const [lang, texts] of Object.entries(meta.listings)) {
    const langKey = findKey(out[listingsKey], lang);
    if (!langKey) { report.skipped.push(`${lang}: Sprache fehlt in der Einreichung (im Partner Center anlegen)`); continue; }
    const baseKey = findKey(out[listingsKey][langKey], 'BaseListing');
    const base = baseKey ? out[listingsKey][langKey][baseKey] : null;
    if (!base) { report.skipped.push(`${lang}: kein BaseListing`); continue; }
    const values = { ...texts, ...(notes[lang] ? { releaseNotes: notes[lang] } : {}) };
    for (const [field, target] of Object.entries(FIELDS)) {
      const key = findKey(base, target);
      if (!key) { report.skipped.push(`${lang}: Feld ${target} gibt es in der Einreichung nicht`); continue; }
      base[key] = values[field];
      report.applied.push(`${lang}: ${key}`);
    }
  }
  if (!report.applied.length) throw new Error('Kein Feld konnte gesetzt werden: ' + report.skipped.join('; '));
  return { submission: out, report };
}

if (process.argv[1]?.endsWith('merge-metadata.mjs')) {
  const [input, output] = process.argv.slice(2);
  const flag = (name) => { const i = process.argv.indexOf(name); return i > 0 ? process.argv[i + 1] : undefined; };
  const meta = JSON.parse(readFileSync(new URL('../../store/metadata.json', import.meta.url), 'utf8'));
  const { submission, report } = mergeListings(JSON.parse(readFileSync(input, 'utf8')), meta, { 'de-de': flag('--release-notes-de'), 'en-us': flag('--release-notes-en') });
  writeFileSync(output, JSON.stringify(submission, null, 2));
  console.log('Gesetzt: ' + report.applied.join(', '));
  // Only the German market is released (owner's decision): a missing language is a notice, not a warning.
  for (const s of report.skipped) console.log((s.includes('Sprache fehlt') ? '::notice::' : '::warning::') + s);
}
