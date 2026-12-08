// Creates the product trailer for the Microsoft Store from the running application with synthetic demo data:
//   trailer-de.mp4                      video with spoken narration
//   trailer-de.vtt / .srt               closed captions (German)
//   trailer-de-audiodescription.mp3     audio description track (what is shown), same length as the video
//   trailer-de-thumbnail.png            thumbnail 1920x1080
//   trailer-de-audiodescription.vtt     text of the audio description
// Needs an ffmpeg (FFMPEG=<path>) and a voice: PIPER_MODEL (+ PIPER_PYTHON) or the Windows voice "Microsoft Hedda".
// Run: FFMPEG=... npm run trailer   (output: build.noindex/trailer)
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { _electron } = require('@playwright/test');

const root = path.resolve(__dirname, '..');
const out = process.env.TRAILER_OUT || path.join(root, 'build.noindex', 'trailer');
const ffmpeg = process.env.FFMPEG || 'ffmpeg';
const W = 1920, H = 1080, PAD = 0.15, TARGET = 57; // seconds; the Store allows 60

/** Story of the trailer. `say` is spoken and captioned; `describe` is the audio description for people who cannot see the picture. */
const card = (c, small) => c.page.evaluate((text) => {
  document.getElementById('brand-card')?.remove();
  const d = document.createElement('div');
  d.id = 'brand-card';
  d.style.cssText = 'position:fixed;inset:0;z-index:99999;background:#132842;color:#fff;display:flex;flex-direction:column;align-items:center;justify-content:center;font:700 96px system-ui';
  d.textContent = 'ProzessTracking';
  const s = document.createElement('div');
  s.style.cssText = 'font:400 40px system-ui;color:#7bd0d8;margin-top:24px';
  s.textContent = text;
  d.append(s);
  document.body.append(d);
}, small);
const SCENES = [
  { id: 'intro', say: 'ProzessTracking: Prozesse für viele Objekte verfolgen.', describe: 'Der Name auf dunklem Grund.',
    act: async (c) => { await card(c, 'Prozesse für viele Objekte'); await c.page.waitForTimeout(1500); await c.page.evaluate(() => document.getElementById('brand-card').remove()); } },
  { id: 'import', say: 'Übernehmen Sie vorhandene Excel-Listen.', describe: 'Eine Excel-Liste wird geöffnet.',
    act: async (c) => { await c.nav('Beispiele & Vorlagen'); await c.click(c.page.getByRole('button', { name: 'Übungsimport (Demo C)', exact: true })); await c.page.getByLabel('Tabellenblatt').waitFor(); await c.page.getByLabel('Tabellenblatt').selectOption({ label: 'Ausbauliste' }); } },
  { id: 'template', say: 'Legen Sie Ihre Prozessschritte selbst fest.', describe: 'Die Prozessvorlage eines Beispielprojekts.',
    act: async (c) => { await c.click(c.page.getByRole('button', { name: 'Import abbrechen', exact: true })); await c.click(c.page.getByRole('button', { name: 'Demo B anlegen', exact: true })); await c.page.locator('#title', { hasText: 'Objekte' }).waitFor(); await c.nav('Prozessvorlage'); } },
  { id: 'dependencies', say: 'Abhängigkeiten sehen Sie als Diagramm.', describe: 'Schritte, durch Pfeile verbunden.',
    act: async (c) => { await c.page.evaluate(() => (document.getElementById('pt-pointer').hidden = true)); // the thumbnail is taken here
      await c.page.locator('#dependencies').evaluate((e) => e.scrollIntoView({ block: 'start' })); } },
  { id: 'entry', say: 'Ein gesperrter Schritt zeigt, was noch fehlt.', describe: 'Ein Objekt mit rot markiertem Schritt.',
    act: async (c) => {
      await c.page.evaluate(() => (document.getElementById('pt-pointer').hidden = false));
      await c.nav('Objekte');
      await c.click(c.page.getByRole('region', { name: 'Objektliste' }).getByRole('button', { name: 'NE4-004', exact: true }));
      const flow = c.page.locator('details.group', { hasText: 'Prozessverlauf dieses Objekts' });
      await c.click(flow.getByRole('button', { name: /^Montage, gesperrt/ }));
    } },
  { id: 'dashboard', say: 'Das Dashboard zeigt Fortschritt und Fristen.', describe: 'Kennzahlen und eine Tabelle je Schritt.',
    act: async (c) => { await c.nav('Dashboard'); } },
  { id: 'delegation', say: 'Geben Sie Objekte als Excel-Datei weiter und lesen Sie die Ergebnisse zurück.', describe: 'Zwei Objekte werden zum Delegieren ausgewählt.',
    act: async (c) => { await c.nav('Objekte'); await c.click(c.page.getByLabel('NE4-002 zum Delegieren auswählen')); await c.click(c.page.getByLabel('NE4-004 zum Delegieren auswählen')); await c.click(c.page.getByRole('button', { name: /Ausgewählte delegieren/ })); } },
  { id: 'report', say: 'Im Portfolio vergleichen Sie Projekte und speichern sie als Excel.', describe: 'Eine Übersicht der Projekte.',
    act: async (c) => { await c.nav('Portfolio'); } },
  { id: 'end', say: 'ProzessTracking. Ihre Daten, Ihre Prozesse, Ihr Überblick.', describe: 'Der Name auf dunklem Grund.',
    act: async (c) => { await card(c, 'Ihre Daten. Ihre Prozesse. Ihr Überblick.'); } },
];

const ps = (script) => execFileSync('powershell', ['-NoProfile', '-NonInteractive', '-Command', script], { encoding: 'utf8' });

/** Exchangeable speech synthesis. "piper": offline neural voice (PIPER_PYTHON, PIPER_MODEL). "sapi": the Windows voice Hedda. No voice, no trailer. */
const TTS = {
  piper: (text, file) => execFileSync(process.env.PIPER_PYTHON || 'python', ['-m', 'piper', '-m', process.env.PIPER_MODEL, '--length-scale', '0.9', '-f', file], { input: text, encoding: 'utf8', stdio: ['pipe', 'ignore', 'pipe'], env: { ...process.env, PYTHONUTF8: '1' } }),
  sapi: (text, file) => {
    const t = text.replaceAll("'", "''");
    ps(`Add-Type -AssemblyName System.Speech; $s = New-Object System.Speech.Synthesis.SpeechSynthesizer; $s.SelectVoice('Microsoft Hedda Desktop'); $s.Rate = 3; $s.SetOutputToWaveFile('${file}'); $s.Speak('${t}'); $s.Dispose()`);
  },
};
const voice = process.env.TTS || (process.env.PIPER_MODEL ? 'piper' : 'sapi');
if (!TTS[voice]) throw Error('Unbekannte Sprachsynthese: ' + voice);
const speak = TTS[voice];
/** Length of a PCM WAV file in seconds. */
function wavSeconds(file) {
  const b = fs.readFileSync(file);
  const byteRate = b.readUInt32LE(28);
  let pos = 12;
  while (pos < b.length - 8) {
    const id = b.toString('ascii', pos, pos + 4), size = b.readUInt32LE(pos + 4);
    if (id === 'data') return size / byteRate;
    pos += 8 + size;
  }
  throw Error('Keine Audiodaten in ' + file);
}

const stamp = (s, comma) => {
  const ms = Math.round(s * 1000), p = (n, l = 2) => String(n).padStart(l, '0');
  return `${p(Math.floor(ms / 3600000))}:${p(Math.floor(ms / 60000) % 60)}:${p(Math.floor(ms / 1000) % 60)}${comma ? ',' : '.'}${p(ms % 1000, 3)}`;
};
/** Splits a sentence into caption lines of at most about 42 characters, two lines per cue. */
function cues(text, start, length) {
  // Balanced lines: as few as possible, about equally long.
  const words = text.split(' '), lines = [], width = Math.ceil(text.length / Math.ceil(text.length / 46)) + 3;
  let line = '';
  for (const w of words) { if ((line + ' ' + w).trim().length > width) { lines.push(line); line = w; } else line = (line + ' ' + w).trim(); }
  if (line) lines.push(line);
  const groups = [];
  for (let i = 0; i < lines.length; i += 2) groups.push(lines.slice(i, i + 2).join('\n'));
  const total = groups.reduce((n, g) => n + g.length, 0);
  let t = start;
  return groups.map((g) => { const d = length * g.length / total; const cue = { start: t, end: t + d, text: g }; t += d; return cue; });
}
const vtt = (list) => 'WEBVTT\n\n' + list.map((c) => `${stamp(c.start)} --> ${stamp(c.end)}\n${c.text}\n`).join('\n');
const srt = (list) => list.map((c, i) => `${i + 1}\n${stamp(c.start, true)} --> ${stamp(c.end, true)}\n${c.text}\n`).join('\n');

async function main() {
  fs.rmSync(out, { recursive: true, force: true });
  fs.mkdirSync(out, { recursive: true });
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pt-trailer-'));

  // 1. Voices first: their length decides how long each scene stays.
  for (const s of SCENES) {
    s.sayFile = path.join(dir, s.id + '-say.wav'); s.descFile = path.join(dir, s.id + '-desc.wav');
    speak(s.say, s.sayFile); speak(s.describe, s.descFile);
    s.sayLen = wavSeconds(s.sayFile); s.descLen = wavSeconds(s.descFile);
  }

  // 2. Record the application.
  const data = path.join(dir, 'data');
  const env = { ...process.env, PT_DATA_DIR: data, PT_TEST_PATHS: JSON.stringify({ mirrorRoot: path.join(dir, 'OneDrive'), backupRoot: path.join(dir, 'Sicherungen') }) };
  delete env.ELECTRON_RUN_AS_NODE;
  fs.mkdirSync(path.join(dir, 'OneDrive'));
  const app = await _electron.launch({ args: ['--force-device-scale-factor=1', '--lang=de-DE', root], env, recordVideo: { dir: path.join(dir, 'video'), size: { width: W, height: H } } });
  const page = await app.firstWindow();
  await page.evaluate(() => localStorage.setItem('pt.simple', '0'));
  await page.reload();
  page.on('dialog', (d) => d.accept());
  await app.evaluate(({ BrowserWindow }, [w, h]) => { const win = BrowserWindow.getAllWindows()[0]; win.setContentSize(w, h); win.center(); }, [W, H]);
  await page.setViewportSize({ width: W, height: H });
  await page.locator('#title', { hasText: 'Projekte' }).waitFor();
  await page.evaluate(() => {
    document.documentElement.dataset.theme = 'light';
    // Personal paths of this computer never appear in the picture.
    const mask = (root) => {
      const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
      for (let n = walker.nextNode(); n; n = walker.nextNode()) {
        const v = n.textContent;
        if (!v.includes('pt-trailer-')) continue;
        n.textContent = v.replace(/[A-Za-z]:\\[^\s]*?pt-trailer-[A-Za-z0-9_-]+\\data/g, 'C:\\Users\\Beispiel\\AppData\\Local\\ProzessTracking').replace(/[A-Za-z]:\\[^\s]*?pt-trailer-[A-Za-z0-9_-]+/g, 'D:\\Ablage');
      }
    };
    new MutationObserver(() => mask(document.body)).observe(document.body, { subtree: true, childList: true, characterData: true });
    mask(document.body);
    // A visible mouse pointer for the picture.
    const dot = document.createElement('div');
    dot.id = 'pt-pointer';
    dot.style.cssText = 'position:fixed;z-index:100000;width:28px;height:28px;margin:-14px 0 0 -14px;border-radius:50%;border:4px solid #e11d48;background:rgba(225,29,72,.25);pointer-events:none;left:-50px;top:-50px';
    document.body.append(dot);
    addEventListener('mousemove', (e) => { dot.style.left = e.clientX + 'px'; dot.style.top = e.clientY + 'px'; }, true);
  });
  let mouse = { x: W / 2, y: H / 2 };
  const ctx = {
    page,
    nav: async (name) => { await ctx.click(page.getByRole('navigation', { name: 'Hauptnavigation' }).getByRole('button', { name })); await page.waitForTimeout(500); },
    /** Moves the pointer visibly, then clicks. */
    click: async (locator) => {
      await locator.scrollIntoViewIfNeeded();
      const box = await locator.boundingBox();
      const x = box.x + box.width / 2, y = box.y + box.height / 2;
      await page.mouse.move(mouse.x, mouse.y);
      await page.mouse.move(x, y, { steps: 30 });
      mouse = { x, y };
      await page.waitForTimeout(350);
      await locator.click();
    },
  };
  const t0 = Date.now();
  const clock = () => (Date.now() - t0) / 1000;
  for (const [i, s] of SCENES.entries()) {
    s.start = clock();
    // The narration starts with the scene while the pointer acts; the description follows.
    s.sayAt = s.start;
    s.descAt = s.sayAt + s.sayLen + 0.2;
    // a scene lasts at least until its share of the target time, so the total does not depend on the voice
    const end = Math.max(s.descAt + s.descLen + PAD, (TARGET * (i + 1)) / SCENES.length);
    await s.act(ctx);
    await page.waitForTimeout(Math.max(0, (end - clock()) * 1000));
    s.end = clock();
  }
  const video = await page.video().path();
  await app.close();

  // 3. Captions and texts.
  const say = SCENES.flatMap((s) => cues(s.say, s.sayAt, s.sayLen));
  const desc = SCENES.flatMap((s) => cues(s.describe, s.descAt, s.descLen));
  fs.writeFileSync(path.join(out, 'trailer-de.vtt'), vtt(say));
  fs.writeFileSync(path.join(out, 'trailer-de.srt'), srt(say));
  fs.writeFileSync(path.join(out, 'trailer-de-audiodescription.vtt'), vtt(desc));

  // 4. Mix: every WAV is delayed to its point in time.
  const total = SCENES.at(-1).end;
  const mix = (items, file) => {
    const args = ['-y', '-loglevel', 'error', '-f', 'lavfi', '-t', String(total), '-i', 'anullsrc=r=44100:cl=mono'];
    items.forEach((i) => args.push('-i', i.file));
    const parts = items.map((i, n) => `[${n + 1}:a]aresample=44100,aformat=channel_layouts=mono,adelay=${Math.round(i.at * 1000)}[a${n}]`);
    args.push('-filter_complex', parts.join(';') + ';[0:a]' + items.map((_, n) => `[a${n}]`).join('') + `amix=inputs=${items.length + 1}:normalize=0:duration=first[m]`, '-map', '[m]', '-t', String(total), file);
    execFileSync(ffmpeg, args);
  };
  const narration = path.join(dir, 'narration.wav'), description = path.join(dir, 'description.wav');
  const sayItems = SCENES.map((s) => ({ file: s.sayFile, at: s.sayAt })), descItems = SCENES.map((s) => ({ file: s.descFile, at: s.descAt }));
  mix(sayItems, narration);
  mix(descItems, description);

  // 5. Files as the Microsoft Store asks for them (Partner Center, trailer requirements):
  // MP4, 1920x1080, H.264 High progressive, 2 B frames, closed GOP of half the frame rate, CABAC, 50 Mbit/s, 4:2:0;
  // AAC-LC stereo 48 kHz 384 kbit/s at about -16 LUFS; moov atom in front, no edit lists. Audio description: MP3.
  const loud = 'loudnorm=I=-16:TP=-1.5:LRA=11';
  execFileSync(ffmpeg, ['-y', '-loglevel', 'error', '-i', video, '-i', narration, '-map', '0:v', '-map', '1:a', '-vf', `scale=${W}:${H},fps=30,format=yuv420p`,
    '-c:v', 'libx264', '-profile:v', 'high', '-preset', 'slow', '-bf', '2', '-g', '15', '-flags', '+cgop', '-sc_threshold', '0', '-coder', 'cabac',
    '-b:v', '50M', '-minrate', '50M', '-maxrate', '50M', '-bufsize', '50M', '-x264-params', 'nal-hrd=cbr', '-c:a', 'aac', '-profile:a', 'aac_low', '-ac', '2', '-ar', '48000', '-b:a', '384k', '-af', loud,
    '-movflags', '+faststart', '-use_editlist', '0', '-shortest', path.join(out, 'trailer-de.mp4')]);
  execFileSync(ffmpeg, ['-y', '-loglevel', 'error', '-i', description, '-af', loud, '-ac', '2', '-ar', '48000', '-c:a', 'libmp3lame', '-b:a', '192k', path.join(out, 'trailer-de-audiodescription.mp3')]);
  // Thumbnail: a still image of the trailer, 1920x1080 PNG.
  execFileSync(ffmpeg, ['-y', '-loglevel', 'error', '-ss', String(SCENES[3].start + 1.5), '-i', video, '-frames:v', '1', '-vf', `scale=${W}:${H}`, path.join(out, 'trailer-de-thumbnail.png')]);
  fs.rmSync(narration); fs.rmSync(description);
  fs.writeFileSync(path.join(out, 'trailer-de-transcript.txt'), ['Sprechertext', ...SCENES.map((s) => s.say), '', 'Audiodeskription', ...SCENES.map((s) => s.describe), ''].join('\n'));
  fs.writeFileSync(path.join(out, 'scenes.json'), JSON.stringify({ voice, duration: total, scenes: SCENES.map((s) => ({ id: s.id, start: s.start, end: s.end, say: s.say, describe: s.describe })) }, null, 1));
  fs.writeFileSync(path.join(out, 'README.txt'), [
    'ProzessTracking – Trailer für den Microsoft Store (Deutsch, Beispieldaten)', '',
    'Upload im Partner Center (Store-Eintrag > Trailer):',
    'trailer-de.mp4                     Video (MP4, 1920 x 1080, H.264/AAC), gesprochener Text',
    'trailer-de-thumbnail.png           Vorschaubild (PNG, 1920 x 1080)',
    'trailer-de.vtt                     Untertitel (Closed Captions, WebVTT)',
    'trailer-de-audiodescription.mp3    Audiodeskription (MP3)', '',
    'Titel (höchstens 255 Zeichen): ProzessTracking in 60 Sekunden', '',
    'Nur zur Information: trailer-de.srt (Untertitel als SRT), trailer-de-audiodescription.vtt (Text der Audiodeskription).',
    `Erzeugt mit: npm run trailer. Stimme: ${voice} (offline).` + ' Alle Daten im Bild sind Beispieldaten. Keine Altersfreigabe im Bild.', ''].join('\n'));
  console.log('Trailer written to ' + out + ' (' + total.toFixed(1) + ' s)');
}
main().catch((e) => { console.error(e); process.exit(1); });
