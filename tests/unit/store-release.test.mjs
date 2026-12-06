import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { checkIdentity, checkMetadata } from '../../scripts/store/check-metadata.mjs';
import { mergeListings } from '../../scripts/store/merge-metadata.mjs';

const meta = () => JSON.parse(readFileSync(new URL('../../store/metadata.json', import.meta.url), 'utf8'));

test('Store-Texte: Deutsch und Englisch vollständig und innerhalb der Grenzen', () => {
  assert.deepEqual(checkMetadata(meta()), []);
});

test('Store-Texte: fehlende Sprache, zu lange Texte und persönliche Angaben werden gefunden', () => {
  const a = meta(); delete a.listings['en-us'];
  assert.ok(checkMetadata(a).some((p) => p.includes('en-us')));
  const b = meta(); b.listings['de-de'].releaseNotes = 'x'.repeat(1501);
  assert.ok(checkMetadata(b).some((p) => p.includes('releaseNotes')));
  const c = meta(); c.listings['de-de'].description += ' Kontakt: jemand@example.org';
  assert.ok(checkMetadata(c).some((p) => p.includes('persönliche')));
  const d = meta(); d.listings['en-us'].keywords = Array.from({ length: 8 }, (_, i) => 'k' + i);
  assert.ok(checkMetadata(d).some((p) => p.includes('Schlüsselwörter')));
});

const manifest = (name, publisher, display, version = '0.9.0.0') => `<Package><Identity Name="${name}" Publisher="${publisher}" Version="${version}" /><Properties><PublisherDisplayName>${display}</PublisherDisplayName></Properties></Package>`;
test('Paketidentität: stimmt mit den Repository-Variablen überein oder wird gemeldet', () => {
  const x = manifest('A.B', 'CN=1', 'Ich');
  assert.deepEqual(checkIdentity(x, { name: 'A.B', publisher: 'CN=1', displayName: 'Ich' }), []);
  assert.deepEqual(checkIdentity(x, {}), [], 'empty expectations are skipped');
  assert.equal(checkIdentity(x, { name: 'A.B', publisher: 'CN=2', displayName: 'Ich' }).length, 1);
  assert.equal(checkIdentity(manifest('A.B', 'CN=1', 'Ich', '0.9.0-rc.5'), {}).length, 1, 'a package version must be a.b.c.0');
});

test('Zusammenführen: setzt nur vorhandene Felder, behält Schreibweise und fremde Felder, meldet Fehlendes', () => {
  const submission = {
    Pricing: { PriceId: 'Free' },
    Listings: {
      'de-de': { BaseListing: { Title: 'alt', Description: 'alt', ReleaseNotes: 'alt', Keywords: [], Images: ['bleibt'], PrivacyPolicy: 'bleibt' } },
      'en-us': { baseListing: { title: 'old', description: 'old', releaseNotes: 'old', keywords: [] } },
    },
  };
  const { submission: out, report } = mergeListings(submission, meta(), { 'de-de': 'Neu in dieser Version' });
  assert.equal(out.Listings['de-de'].BaseListing.Title, 'ProzessTracking');
  assert.equal(out.Listings['de-de'].BaseListing.ReleaseNotes, 'Neu in dieser Version', 'release notes can be replaced per release');
  assert.deepEqual(out.Listings['de-de'].BaseListing.Images, ['bleibt']);
  assert.equal(out.Listings['de-de'].BaseListing.PrivacyPolicy, 'bleibt');
  assert.equal(out.Listings['en-us'].baseListing.description.slice(0, 20), 'ProzessTracking foll', 'the casing of the submission is kept');
  assert.equal(out.Pricing.PriceId, 'Free');
  assert.ok(report.skipped.some((s) => s.includes('ShortDescription')), 'fields the submission lacks are reported, not invented');
  assert.equal(submission.Listings['de-de'].BaseListing.Title, 'alt', 'the input is not changed');
});

test('Zusammenführen: ohne Listings oder ohne passende Felder gibt es einen Fehler', () => {
  assert.throws(() => mergeListings({ Pricing: {} }, meta()), /Listings/);
  assert.throws(() => mergeListings({ Listings: { 'de-de': { BaseListing: { Images: [] } } } }, meta()), /Kein Feld/);
  const bad = meta(); delete bad.listings['de-de'];
  assert.throws(() => mergeListings({ Listings: {} }, bad), /ungültig/);
});
