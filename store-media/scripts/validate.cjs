// Checks every produced file. FAIL stops the build; MANUAL needs a person. Passing is no promise of certification.
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { root, json, sha256, png, mp4Layout, parseVtt, checkCaptions } = require('./lib.cjs');

module.exports = async function validate(pack, options) {
  const req = json('store-media/config/microsoft-store-requirements.json');
  const shots = json('store-media/config/screenshots.json');
  const extra = json('store-media/locales/listing-extra.json');
  const results = [], probe = {};
  const add = (status, area, item, note = '') => results.push({ status, area, item, note });
  const check = (ok, area, item, note) => add(ok ? 'PASS' : 'FAIL', area, item, ok ? '' : note);
  const at = (...p) => path.join(pack, ...p);
  const image = (file, w, h, area) => {
    try {
      const i = png(at(file));
      check(i.width === w && i.height === h, area, file, `${i.width}x${i.height} statt ${w}x${h}`);
      check(i.bytes <= req.imageMaxBytes, area, file + ' Größe', 'zu groß');
      // a flat picture compresses to almost nothing
      check(i.bytes > Math.max(500, (w * h) / 400), area, file + ' Inhalt', 'wirkt leer');
    } catch (e) { add('FAIL', area, file, e.message); }
  };

  const scale = options.scale / 1.5, seen = new Map();
  for (const s of shots.scenarios) {
    const file = `02-screenshots/de-DE/${s.file}`;
    image(file, req.screenshot.width * scale, req.screenshot.height * scale, 'Screenshot');
    if (fs.existsSync(at(file))) {
      const hash = sha256(at(file));
      check(!seen.has(hash), 'Screenshot', s.file + ' einmalig', 'gleich wie ' + seen.get(hash));
      seen.set(hash, s.file);
    }
    for (const lang of ['de-DE', 'en-US']) check(s[lang]?.length > 0 && s[lang].length <= req.screenshot.captionMax, 'Metadaten', `Bildbeschreibung ${s.nr} ${lang}`, 'fehlt oder zu lang');
  }
  check(shots.recommended.length <= req.screenshot.max, 'Screenshot', 'Empfohlenes Set', 'zu viele');
  for (const px of req.icons) image(`03-store-logos/app-icon-${px}.png`, px, px, 'Logo');
  for (const px of req.brandingExtras) image(`08-branding-extras/app-icon-${px}.png`, px, px, 'Logo');
  for (const [w, h] of req.poster) image(`04-promotional-art/poster-art-${w}.png`, w, h, 'Grafik');
  image('04-promotional-art/super-hero-art-hd.png', ...req.heroArt[0], 'Grafik');
  image('04-promotional-art/super-hero-art-4k.png', ...req.heroArt[1], 'Grafik');

  if (!options.trailer) add('WARNING', 'Trailer', 'Trailer', 'nicht angefordert: Das Paket ist ohne Trailer unvollständig');
  else {
    const dir = '05-trailers/de-DE/', video = at(dir, 'trailer-de.mp4'), ffmpeg = process.env.FFMPEG || 'ffmpeg';
    const info = spawnSync(ffmpeg, ['-hide_banner', '-i', video], { encoding: 'utf8' }).stderr ?? '';
    const d = /Duration: (\d+):(\d+):([\d.]+)/.exec(info), duration = d ? +d[1] * 3600 + +d[2] * 60 + +d[3] : 0;
    const v = /Video: (.*)/.exec(info)?.[1] ?? '', a = /Audio: (.*)/.exec(info)?.[1] ?? '';
    Object.assign(probe, { tool: 'ffmpeg -i', duration, video: v, audio: a, ...mp4Layout(video), bytes: fs.statSync(video).size });
    const t = req.trailer, kbps = (s) => +(/(\d+) kb\/s/.exec(s)?.[1] ?? 0) * 1000;
    check(/h264 \(High\)/.test(v) && /avc1/.test(v), 'Trailer', 'H.264 High avc1', v);
    check(/yuv420p/.test(v) && !/(top|bottom) (coded )?first/.test(v), 'Trailer', '4:2:0 progressiv', v);
    check(v.includes(`${t.width}x${t.height}`), 'Trailer', 'Auflösung', v);
    check(new RegExp(`\\b${t.fps} fps`).test(v), 'Trailer', 'Bildrate', v);
    add(kbps(v) >= t.videoBitrate * 0.9 ? 'PASS' : 'WARNING', 'Trailer', 'Videobitrate', `${kbps(v) / 1e6} Mbit/s`);
    check(/^aac \(LC\)/.test(a) && a.includes(`${t.audioRate} Hz`) && a.includes('stereo'), 'Trailer', 'AAC-LC Stereo 48 kHz', a);
    add(kbps(a) >= t.audioBitrate * 0.85 ? 'PASS' : 'WARNING', 'Trailer', 'Audiobitrate', `${kbps(a) / 1000} kbit/s`);
    check(duration > 0 && duration <= t.maxSeconds + 0.5, 'Trailer', 'Dauer höchstens 60 s', duration + ' s');
    if (duration < t.targetMinSeconds) add('WARNING', 'Trailer', 'Dauer', `${duration} s liegt unter dem Ziel von ${t.targetMinSeconds} s`);
    check(probe.fastStart, 'Trailer', 'Fast Start', 'moov nicht vorn');
    add(probe.editList ? 'WARNING' : 'PASS', 'Trailer', 'Keine Edit List', probe.editList ? 'elst vorhanden' : '');
    check(probe.bytes <= t.maxBytes, 'Trailer', 'Dateigröße', 'über 2 GB');
    const keys = spawnSync(ffmpeg, ['-hide_banner', '-skip_frame', 'nokey', '-i', video, '-an', '-vf', 'showinfo', '-f', 'null', '-'], { encoding: 'utf8', maxBuffer: 64e6 }).stderr ?? '';
    const times = [...keys.matchAll(/pts_time:([\d.]+)/g)].map((m) => +m[1]);
    check(times.length > 1 && times.slice(1).every((x, i) => Math.abs(x - times[i] - t.gopFrames / t.fps) < 0.02), 'Trailer', 'GOP 15 Bilder', 'abweichender Keyframe-Abstand');
    try {
      const scenes = JSON.parse(fs.readFileSync(at(dir, 'scenes.json'), 'utf8'));
      probe.voice = scenes.voice;
      const problems = checkCaptions(parseVtt(fs.readFileSync(at(dir, 'trailer-de.vtt'), 'utf8')), duration, scenes.scenes.map((s) => s.say).join(' '));
      check(!problems.length, 'Untertitel', 'Zeiten und Wortlaut', problems.join('; '));
      check(scenes.scenes.every((s) => s.describe !== s.say), 'Barrierefreiheit', 'Audiodeskription ist ein eigener Text', 'gleich dem Sprechertext');
    } catch (e) { add('FAIL', 'Untertitel', 'trailer-de.vtt', e.message); }
    for (const f of ['trailer-de-audiodescription.mp3', 'trailer-de-transcript.txt']) check(fs.existsSync(at(dir, f)) && fs.statSync(at(dir, f)).size > 100, 'Barrierefreiheit', f, 'fehlt');
    image(dir + 'trailer-de-thumbnail.png', t.width, t.height, 'Trailer');
    for (const lang of ['de-DE', 'en-US']) check(extra[lang].trailerTitle.length <= t.titleMax, 'Metadaten', 'Trailertitel ' + lang, 'zu lang');
    add('MANUAL REVIEW REQUIRED', 'Trailer', 'Bild, Ton, Verständlichkeit und Synchronität ansehen und anhören');
  }

  const { checkMetadata } = await import('file:///' + path.join(root, 'scripts/store/check-metadata.mjs').replaceAll('\\', '/'));
  const problems = checkMetadata(JSON.parse(fs.readFileSync(path.join(root, 'store/metadata.json'), 'utf8')));
  check(!problems.length, 'Metadaten', 'Store-Texte', problems.join('; '));
  for (const [key, label] of [['supportUrl', 'Support-URL'], ['privacyPolicyUrl', 'URL der Datenschutzerklärung']]) if (!extra[key]) add('WARNING', 'Offene Angabe', label, 'nicht festgelegt; vor der Einreichung im Partner Center eintragen');
  add('MANUAL REVIEW REQUIRED', 'Screenshot', 'Alle Bilder ansehen: abgeschnittene Inhalte, Lesbarkeit, Aussage');
  add('MANUAL REVIEW REQUIRED', 'Metadaten', 'Aussagen gegen den Funktionsumfang prüfen; generative KI im Partner Center angeben');
  const status = results.some((r) => r.status === 'FAIL') ? 'FAIL' : results.some((r) => r.status === 'WARNING') ? 'WARNING' : 'PASS';
  return { status, results, probe };
};
