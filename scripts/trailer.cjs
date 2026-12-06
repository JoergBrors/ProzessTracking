// Creates the product trailer for the Microsoft Store from the running application with synthetic demo data:
//   trailer-de.mp4                      video with spoken narration
//   trailer-de.vtt / .srt               closed captions (German)
//   trailer-de-audiodescription.mp4     the same video, narration plus audio description of what is shown
//   trailer-de-audiodescription.wav     the audio description track on its own
//   trailer-de-audiodescription.vtt     text of the audio description
// Needs Windows (offline voice "Microsoft Hedda") and an ffmpeg: set FFMPEG=<path to ffmpeg.exe>.
// Run: FFMPEG=... npm run trailer   (output: build.noindex/trailer)
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { _electron } = require('@playwright/test');

const root = path.resolve(__dirname, '..');
const out = path.join(root, 'build.noindex', 'trailer');
const ffmpeg = process.env.FFMPEG || 'ffmpeg';
const W = 1920, H = 1080, PAD = 0.6;

/** Story of the trailer. `say` is spoken and captioned; `describe` is the audio description for people who cannot see the picture. */
const SCENES = [
  { id: 'intro', say: 'ProzessTracking verfolgt Arbeitsprozesse für viele Objekte, zum Beispiel Wohneinheiten. Alle Daten bleiben auf Ihrem Computer.',
    describe: 'Zu sehen ist die Startseite mit leerer Projektliste und Schaltflächen, mit denen sich Beispielprojekte anlegen lassen.',
    act: async (c) => { await c.page.waitForTimeout(500); } },
  { id: 'demo', say: 'Mit einem Klick legen Sie ein Beispielprojekt an, ohne eigene Daten.',
    describe: 'Der Mauszeiger klickt auf die Schaltfläche Demo B anlegen. Die Objektliste öffnet sich.',
    act: async (c) => { await c.click(c.page.getByRole('button', { name: 'Demo B anlegen', exact: true })); await c.page.locator('#title', { hasText: 'Objekte' }).waitFor(); } },
  { id: 'list', say: 'Jedes Objekt hat einen Prozess mit Schritten, Fristen und einem Fortschritt. Die Liste lässt sich suchen, filtern und sortieren.',
    describe: 'Eine Tabelle zeigt Objekt-Nummern mit Namen, Fortschritt in Prozent und Status. Oben steht ein Suchfeld.',
    act: async (c) => { await c.page.getByLabel('Objekt suchen').fill('NE4'); await c.page.waitForTimeout(600); await c.page.getByLabel('Objekt suchen').fill(''); } },
  { id: 'flow', say: 'Der Prozessverlauf zeigt auf einen Blick, was erledigt ist, was in Arbeit ist und was noch fehlt.',
    describe: 'Ein Diagramm aus Kästchen und Pfeilen. Erledigte Schritte sind grün, gesperrte Schritte rot umrandet.',
    act: async (c) => { await c.click(c.page.getByRole('region', { name: 'Objektliste' }).getByRole('button', { name: 'NE4-004', exact: true })); await c.page.waitForTimeout(800); } },
  { id: 'blocked', say: 'Ein Klick auf einen gesperrten Schritt zeigt die fehlende Voraussetzung und führt direkt zum passenden Feld.',
    describe: 'Unter dem Diagramm erscheint eine Erklärung: Die Teamzuordnung muss ausgefüllt sein. Der Mauszeiger klickt auf Gehe zu Teamzuordnung.',
    act: async (c) => {
      const flow = c.page.locator('details.group', { hasText: 'Prozessverlauf dieses Objekts' });
      await c.click(flow.getByRole('button', { name: /^Montage, gesperrt/ }));
      await c.page.waitForTimeout(900);
      await c.click(flow.getByRole('button', { name: 'Gehe zu Teamzuordnung' }));
    } },
  { id: 'table', say: 'Die Eingabe funktioniert auch wie in Excel: als Tabelle, mit Einfügen aus der Zwischenablage.',
    describe: 'Die Liste wechselt zur Tabellenansicht mit bearbeitbaren Zellen in Spalten.',
    act: async (c) => { await c.click(c.page.getByRole('group', { name: 'Ansicht der Objekte' }).getByRole('button', { name: 'Tabelle', exact: true })); await c.page.waitForTimeout(800); } },
  { id: 'cards', say: 'Auf kleinen Bildschirmen zeigt die Kartenansicht für jedes Objekt den nächsten Schritt, den Sie direkt erledigen können.',
    describe: 'Die Objekte erscheinen als Karten mit Fortschrittsbalken und einer Schaltfläche für den nächsten Schritt.',
    act: async (c) => { await c.click(c.page.getByRole('group', { name: 'Ansicht der Objekte' }).getByRole('button', { name: 'Karten', exact: true })); await c.page.waitForTimeout(800); } },
  { id: 'dashboard', say: 'Das Dashboard fasst Fortschritt und Fristen aller Objekte zusammen.',
    describe: 'Kennzahlen zeigen die Zahl der Objekte, der abgeschlossenen und der blockierten, dazu eine Tabelle mit dem Stand je Prozessschritt.',
    act: async (c) => { await c.nav('Dashboard'); } },
  { id: 'backup', say: 'Sicherungen mit Prüfsumme schützen Ihre Daten, auch in einem zweiten Ordner, zum Beispiel in der Cloud.',
    describe: 'Die Seite Sicherungen zeigt die Sicherungsordner und eine Liste der Wiederherstellungspunkte.',
    act: async (c) => { await c.nav('Sicherungen'); } },
  { id: 'help', say: 'Eine eingebaute Hilfe mit Einführung erklärt jedes Feld und jede Regel.',
    describe: 'Links steht die Liste der Kapitel, rechts der Text mit einem Bild, in dem nummerierte Markierungen die Bedienung erklären.',
    act: async (c) => { await c.nav('Hilfe & Anleitung'); } },
  { id: 'end', say: 'ProzessTracking. Offline, sicher und übersichtlich.',
    describe: 'Auf dunklem Grund steht der Name ProzessTracking.',
    act: async (c) => {
      await c.page.evaluate(() => {
        document.documentElement.style.overflow = 'hidden';
        const d = document.createElement('div');
        d.style.cssText = 'position:fixed;inset:0;z-index:99999;background:#132842;color:#fff;display:flex;flex-direction:column;align-items:center;justify-content:center;font:700 96px system-ui';
        d.innerHTML = 'ProzessTracking<small style="font:400 40px system-ui;color:#7bd0d8;margin-top:24px">Offline. Sicher. Übersichtlich.</small>';
        document.body.append(d);
      });
    } },
];

const ps = (script) => execFileSync('powershell', ['-NoProfile', '-NonInteractive', '-Command', script], { encoding: 'utf8' });

/** Speaks the text with the offline German voice into a WAV file. */
function speak(text, file) {
  const t = text.replaceAll("'", "''");
  ps(`Add-Type -AssemblyName System.Speech; $s = New-Object System.Speech.Synthesis.SpeechSynthesizer; $s.SelectVoice('Microsoft Hedda Desktop'); $s.Rate = 2; $s.SetOutputToWaveFile('${file}'); $s.Speak('${t}'); $s.Dispose()`);
}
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
  const words = text.split(' '), lines = [];
  let line = '';
  for (const w of words) { if ((line + ' ' + w).trim().length > 42) { lines.push(line); line = w; } else line = (line + ' ' + w).trim(); }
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
  const app = await _electron.launch({ args: ['--force-device-scale-factor=1', root], env, recordVideo: { dir: path.join(dir, 'video'), size: { width: W, height: H } } });
  const page = await app.firstWindow();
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
  for (const s of SCENES) {
    s.start = clock();
    // The narration starts with the scene while the pointer acts; the description follows.
    s.sayAt = s.start;
    s.descAt = s.sayAt + s.sayLen + 0.3;
    const end = s.descAt + s.descLen + PAD;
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
  const total = SCENES.at(-1).end + 0.5;
  const mix = (items, file) => {
    const args = ['-y', '-loglevel', 'error', '-f', 'lavfi', '-t', String(total), '-i', 'anullsrc=r=44100:cl=mono'];
    items.forEach((i) => args.push('-i', i.file));
    const parts = items.map((i, n) => `[${n + 1}:a]aresample=44100,aformat=channel_layouts=mono,adelay=${Math.round(i.at * 1000)}[a${n}]`);
    args.push('-filter_complex', parts.join(';') + ';[0:a]' + items.map((_, n) => `[a${n}]`).join('') + `amix=inputs=${items.length + 1}:normalize=0:duration=first[m]`, '-map', '[m]', '-t', String(total), file);
    execFileSync(ffmpeg, args);
  };
  const narration = path.join(out, 'narration.wav'), description = path.join(out, 'trailer-de-audiodescription.wav'), both = path.join(dir, 'both.wav');
  const sayItems = SCENES.map((s) => ({ file: s.sayFile, at: s.sayAt })), descItems = SCENES.map((s) => ({ file: s.descFile, at: s.descAt }));
  mix(sayItems, narration);
  mix(descItems, description);
  mix([...sayItems, ...descItems], both);

  // 5. The two videos.
  const encode = (audio, file) => execFileSync(ffmpeg, ['-y', '-loglevel', 'error', '-i', video, '-i', audio, '-map', '0:v', '-map', '1:a', '-vf', `scale=${W}:${H},fps=30,format=yuv420p`,
    '-c:v', 'libx264', '-preset', 'slow', '-crf', '20', '-c:a', 'aac', '-b:a', '160k', '-movflags', '+faststart', '-shortest', file]);
  encode(narration, path.join(out, 'trailer-de.mp4'));
  encode(both, path.join(out, 'trailer-de-audiodescription.mp4'));
  fs.rmSync(narration);
  fs.writeFileSync(path.join(out, 'README.txt'), [
    'ProzessTracking – Trailer für den Microsoft Store (Deutsch, Beispieldaten)', '',
    'trailer-de.mp4                     Video mit gesprochenem Text',
    'trailer-de.vtt / trailer-de.srt    Untertitel (Closed Captions) zum Video',
    'trailer-de-audiodescription.mp4    gleiches Video mit zusätzlicher Audiodeskription',
    'trailer-de-audiodescription.wav    nur die Audiodeskription (eigene Tonspur)',
    'trailer-de-audiodescription.vtt    Text der Audiodeskription', '',
    'Erzeugt mit: npm run trailer. Stimme: Microsoft Hedda (offline). Alle Daten im Bild sind Beispieldaten.', ''].join('\n'));
  console.log('Trailer written to ' + out + ' (' + total.toFixed(1) + ' s)');
}
main().catch((e) => { console.error(e); process.exit(1); });
