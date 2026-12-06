import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { fetchState, getToken, withRetry } from '../../scripts/store/api.mjs';
import { checkMetadata } from '../../scripts/store/check-metadata.mjs';
import { createManifest, verifyManifest } from '../../scripts/store/manifest.mjs';
import { compareVersions, decide, splitDetails, storeVersionOf, unavailableMarkets } from '../../scripts/store/state.mjs';

const sub = (status, extra = {}) => ({ id: '1', status, targetPublishMode: 'Manual', applicationPackages: [{ fileName: 'a.appx', version: '0.9.0.0' }], statusDetails: { errors: [], warnings: [{ code: 'SalesUnsupportedWarning', details: 'x' }] }, ...extra });

test('Version: rc.5 und rc.6 ergeben dieselbe Store-Version, die Prüfung lehnt das ab', () => {
  assert.equal(storeVersionOf('0.9.0-rc.6'), '0.9.0.0');
  assert.equal(compareVersions('0.9.1.0', '0.9.0.0'), 1);
  const d = decide({ published: sub('Published'), pending: null }, storeVersionOf('0.9.0-rc.6'));
  assert.equal(d.status, 'failed'); assert.equal(d.version, 'not-higher');
  assert.equal(decide({ published: sub('Published'), pending: null }, '0.9.1.0').status, 'proceed');
});

test('Zertifizierung läuft: blockiert, aber kein Fehler; SalesUnsupportedWarning ist nicht fatal', () => {
  const d = decide({ published: sub('Published'), pending: sub('Certification', { id: '2' }) }, '0.9.1.0');
  assert.equal(d.status, 'blocked');
  assert.ok(d.notes.some((n) => n.includes('nicht fatal')));
  assert.equal(splitDetails(sub('Certification').statusDetails).fatalWarnings, 0);
});

test('Entwurf, fehlgeschlagene oder unbekannte Einreichung wird nie überschrieben: Entscheidung nötig', () => {
  for (const s of ['PendingCommit', 'CertificationFailed', 'Canceled', 'Neuer', undefined]) assert.equal(decide({ published: sub('Published'), pending: sub(s) }, '0.9.1.0').status, 'decide', String(s));
  const withError = sub('Certification', { statusDetails: { errors: [{ code: 'E', details: 'd' }], warnings: [] } });
  assert.equal(decide({ published: null, pending: withError }, '0.9.1.0').status, 'decide');
});

test('TargetPublishMode muss Manual sein; erste Veröffentlichung ohne Vorversion ist möglich', () => {
  assert.equal(decide({ published: sub('Published', { targetPublishMode: 'Immediate' }), pending: null }, '0.9.1.0').status, 'failed');
  assert.equal(decide({ published: null, pending: null }, '0.9.0.0').version, 'first');
});

test('Märkte mit NotAvailable werden gemeldet, nicht verändert', () => {
  const s = sub('Published', { pricing: { marketSpecificPricings: { DE: 'Tier1', CN: 'NotAvailable', AF: 'NotAvailable' } } });
  assert.deepEqual(unavailableMarkets(s), ['AF', 'CN']);
  const before = JSON.stringify(s); decide({ published: s, pending: null }, '0.9.1.0'); assert.equal(JSON.stringify(s), before);
});

test('Wiederholung: temporäre Fehler begrenzt, dauerhafte (403) sofort', async () => {
  let n = 0; const sleep = async () => {};
  assert.equal(await withRetry(async () => { if (++n < 3) { const e = new Error('x'); e.status = 503; throw e; } return 'ok'; }, { sleep }), 'ok'); assert.equal(n, 3);
  n = 0; await assert.rejects(withRetry(async () => { n++; const e = new Error('x'); e.status = 503; throw e; }, { attempts: 3, sleep })); assert.equal(n, 3);
  n = 0; await assert.rejects(withRetry(async () => { n++; const e = new Error('x'); e.status = 403; throw e; }, { sleep })); assert.equal(n, 1);
});

test('REST-Client: nur GET und Token-POST, Bearer-Token, strukturierte Antworten', async () => {
  const calls = [];
  const fetchFn = async (url, init = {}) => {
    calls.push([init.method ?? 'GET', new URL(url).pathname]);
    const u = new URL(url).pathname;
    const body = u.endsWith('/token') ? { access_token: 't' } : u.endsWith('/applications/P1') ? { id: 'P1', primaryName: 'N', lastPublishedApplicationSubmission: { id: '10' }, pendingApplicationSubmission: { id: '11' } } : u.endsWith('/10') ? sub('Published') : sub('Certification', { id: '11' });
    if (!u.endsWith('/token')) assert.equal(init.headers.Authorization, 'Bearer t');
    return { ok: true, status: 200, json: async () => body };
  };
  const token = await getToken({ tenant: 'T', client: 'C', secret: 'S' }, fetchFn);
  const st = await fetchState('P1', token, fetchFn);
  assert.equal(st.pending.status, 'Certification');
  assert.deepEqual(calls.filter(([m]) => m !== 'GET').map(([, p]) => p.endsWith('/token')), [true], 'only the token request is not a GET');
});

test('Manifest: Commit und SHA-256 werden geprüft, Änderungen und Fremddateien erkannt', () => {
  const dir = mkdtempSync(join(tmpdir(), 'pt-man-')); const commit = 'a'.repeat(40);
  writeFileSync(join(dir, 'p.msixupload'), 'inhalt');
  const m = createManifest(dir, commit, '0.9.1');
  assert.deepEqual(verifyManifest(dir, m, commit), []);
  assert.ok(verifyManifest(dir, m, 'b'.repeat(40)).some((p) => p.includes('Commit')));
  writeFileSync(join(dir, 'p.msixupload'), 'anders'); assert.ok(verifyManifest(dir, m, commit).some((p) => p.includes('Prüfsumme')));
  writeFileSync(join(dir, 'extra.txt'), 'x'); assert.ok(verifyManifest(dir, m, commit).some((p) => p.includes('nicht im Manifest')));
});

test('Texte: redaktionelle Arbeitsanweisungen werden abgewiesen', () => {
  const meta = JSON.parse(JSON.stringify({ listings: JSON.parse(require_('store/metadata.json')).listings }));
  assert.deepEqual(checkMetadata(meta), []);
  meta.listings['en-us'].releaseNotes = 'TODO: describe changes here';
  assert.ok(checkMetadata(meta).some((p) => p.includes('redaktionell')));
});
import { readFileSync } from 'node:fs';
function require_(p) { return readFileSync(new URL('../../' + p, import.meta.url), 'utf8'); }

test('Workflows: Umgebung bleibt, Einreichung nur bei Freigabe-Variable und Preflight "proceed", nie löschen, Manifest wird geprüft', () => {
  const wf = (n) => readFileSync(new URL('../../.github/workflows/' + n, import.meta.url), 'utf8');
  const submit = wf('store-submit.yml');
  assert.match(submit, /environment: microsoft-store-production/);
  assert.match(submit, /manifest\.mjs verify upload/);
  assert.match(submit, /preflight\.mjs/);
  for (const [, step] of submit.matchAll(/- name: Upload the package[^\n]*\n\s+if: ([^\n]+)/g)) assert.match(step, /PUBLISH_ENABLED == 'true'.*status == 'proceed'/);
  assert.doesNotMatch(submit, /submission delete|--force|git push|git tag/i);
  assert.match(wf('store.yml'), /uses: \.\/\.github\/workflows\/store-submit\.yml/);
  const deploy = wf('store-deploy.yml');
  assert.match(deploy, /expected_sha/); assert.match(deploy, /store-submit\.yml/); assert.doesNotMatch(deploy, /\n\s+environment:/, 'approval comes from the called job');
});

test('Status: Zertifizierung wird verständlich beschrieben; der Status-Workflow ist rein lesend', async () => {
  const { describe } = await import('../../scripts/store/status.mjs');
  const text = describe(sub('Certification', { id: '2' }), 'Offene Einreichung');
  assert.match(text, /Certification \(in Bearbeitung\)/); assert.match(text, /nicht fatal/);
  assert.equal(describe(null, 'X'), 'X: keine');
  const wf = readFileSync(new URL('../../.github/workflows/store-status.yml', import.meta.url), 'utf8');
  assert.match(wf, /environment: microsoft-store-production/); assert.doesNotMatch(wf, /msstore|publish|git push|git tag/);
});
