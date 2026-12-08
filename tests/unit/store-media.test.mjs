// Store media pipeline: central requirements, scenario list, media helpers, upload assistant and workflow guard.
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, writeFileSync, mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';

const require = createRequire(import.meta.url);
const { json, png, mp4Layout, parseVtt, checkCaptions } = require('../../store-media/scripts/lib.cjs');
const assistant = require('../../store-media/scripts/assistant.cjs');

test('Store-Medien: zehn Bilder, acht empfohlen, Beschreibungen in beiden Sprachen innerhalb der Grenze', () => {
  const req = json('store-media/config/microsoft-store-requirements.json'), shots = json('store-media/config/screenshots.json');
  assert.equal(shots.scenarios.length, 10);
  assert.equal(new Set(shots.scenarios.map((s) => s.file)).size, 10);
  assert.equal(shots.recommended.length, 8);
  for (const s of shots.scenarios) for (const l of ['de-DE', 'en-US']) assert.ok(s[l] && s[l].length <= req.screenshot.captionMax, s.nr + l);
  assert.deepEqual([req.trailer.width, req.trailer.height, req.trailer.maxSeconds], [1920, 1080, 60]);
});

test('Store-Medien: PNG, MP4 und Untertitel werden geprüft, Fehler fallen auf', () => {
  const dir = mkdtempSync(join(tmpdir(), 'pt-media-'));
  const file = (name, data) => { writeFileSync(join(dir, name), data); return join(dir, name); };
  assert.throws(() => png(file('x.png', 'kein Bild')));
  const box = (name) => { const b = Buffer.alloc(8); b.writeUInt32BE(8); b.write(name, 4); return b; };
  assert.equal(mp4Layout(file('a.mp4', Buffer.concat([box('ftyp'), box('moov'), box('mdat')]))).fastStart, true);
  assert.equal(mp4Layout(file('b.mp4', Buffer.concat([box('ftyp'), box('mdat'), box('moov')]))).fastStart, false);
  const cues = parseVtt('WEBVTT\n\n00:00:00.000 --> 00:00:02.000\nEins\n\n00:00:01.000 --> 00:00:09.000\nzwei\n');
  assert.equal(checkCaptions(cues, 5, 'Eins zwei').length, 2);
  assert.equal(checkCaptions(cues.slice(0, 1), 5, 'anders').length, 1);
  assert.throws(() => parseVtt('00:00:00.000 --> 00:00:02.000\nEins'));
  rmSync(dir, { recursive: true });
});

test('Store-Medien: Upload-Assistent kommt ohne Netz aus und maskiert Texte', () => {
  const dir = mkdtempSync(join(tmpdir(), 'pt-assist-'));
  mkdirSync(dir, { recursive: true });
  const shots = json('store-media/config/screenshots.json');
  const text = { 'product-name': '<script>x</script>', captions: {} };
  assistant.start(join(dir, 'START-HERE.html'), { version: '9.9.9', commit: 'abc', created: '', trailer: false }, { status: 'PASS' }, { 'de-DE': text }, shots, { publisher: 'p', copyright: 'c', supportContact: 's' });
  const html = readFileSync(join(dir, 'START-HERE.html'), 'utf8');
  assert.ok(!/https?:\/\//.test(html), 'keine externen Quellen');
  assert.ok(html.includes('&lt;script&gt;x') && html.includes('localStorage'));
  rmSync(dir, { recursive: true });
});

test('Store-Medien: Workflow startet nur manuell oder per Tag, ohne Geheimnisse und ohne Veröffentlichung', () => {
  const code = readFileSync(new URL('../../.github/workflows/store-media.yml', import.meta.url), 'utf8').replaceAll('\r\n', '\n')
    .split('\n').filter((l) => !l.trim().startsWith('#')).join('\n');
  const on = code.slice(code.indexOf('\non:\n') + 5, code.indexOf('\npermissions:'));
  assert.deepEqual([...on.matchAll(/^ {2}(\w+):/gm)].map((m) => m[1]), ['push', 'workflow_dispatch']);
  assert.match(on, /tags: \["v\*"\]/);
  assert.ok(!/branches|pull_request/.test(on));
  assert.ok(!/secrets\.|environment:|STORE_PUBLISH|store-submit|gh release (create|edit)/.test(code));
  assert.match(code, /isDraft.*= true/);
});

test('Store-Medien: Aufnahmen starten mit deutscher Sprache, auch auf englischen Runnern', () => {
  for (const f of ['store-media/scripts/screenshots.cjs', 'scripts/trailer.cjs']) assert.match(readFileSync(new URL('../../' + f, import.meta.url), 'utf8'), /'--lang=de-DE'/, f);
});
