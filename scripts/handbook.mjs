// Builds the manual (HTML and PDF), quick start, FAQ and demo workbooks from the same content as the in-app help.
// usage: npm run handbook   -> build.noindex/handbook/
import { spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, resolve } from 'node:path';
import { CHAPTERS, FAQ, QUICKSTART, TIPS } from '../dist/renderer/help-content.js';

const out = resolve('build.noindex/handbook');
const version = JSON.parse(readFileSync('package.json', 'utf8')).version;
rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });

const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const list = (items, tag = 'ol') => `<${tag}>` + items.map((s) => `<li>${esc(s)}</li>`).join('') + `</${tag}>`;
const pairs = (items) => '<dl>' + items.map(([a, b]) => `<dt>${esc(a)}</dt><dd>${esc(b)}</dd>`).join('') + '</dl>';
const image = (s) => `data:image/png;base64,${readFileSync(join('src/renderer/help', s.file)).toString('base64')}`;
const figure = (s) => `<figure><img src="${image(s)}" alt="${esc(s.alt)}"><figcaption><strong>${esc(s.caption)}</strong>${list(s.marks)}</figcaption></figure>`;
const chapter = (c, i) => `<section class="chapter" id="${c.id}"><h2>${i + 1}. ${esc(c.title)}</h2>
<h3>Ziel</h3><p>${esc(c.goal)}</p><h3>Voraussetzungen</h3><p>${esc(c.requirements)}</p><h3>Schritt für Schritt</h3>${list(c.steps)}
${c.shots.map(figure).join('')}<h3>Beispiel aus dem NE4-Ausbau</h3><p>${esc(c.example)}</p><h3>Erwartetes Ergebnis</h3><p>${esc(c.result)}</p><h3>Typische Fehler</h3>${pairs(c.errors)}</section>`;

const page = (title, body) => `<!doctype html><html lang="de"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>ProzessTracking – ${title}</title><style>
body{font:15px/1.5 "Segoe UI",system-ui,sans-serif;color:#14243b;max-width:52rem;margin:0 auto;padding:1.5rem}
h1{font-size:2rem;margin-bottom:.2rem}h2{border-bottom:3px solid #0f5f66;padding-bottom:.2rem;margin-top:2rem}h3{margin-bottom:.2rem}
figure{margin:1rem 0;break-inside:avoid}img{max-width:100%;max-height:19cm;border:1px solid #c9d3e0;border-radius:6px}
dt{font-weight:700;margin-top:.4rem}li{margin:.15rem 0}.muted{color:#4a5a70}
@media print{body{padding:0;font-size:11pt}.chapter,.break{break-before:page}h2,h3{break-after:avoid}}
</style></head><body><h1>ProzessTracking – ${title}</h1><p class="muted">Version ${version}. Alle Beispieldaten sind erfunden.</p>${body}</body></html>`;

const documents = {
  Anwenderhandbuch: page('Anwenderhandbuch', `<h2>Inhalt</h2>${'<ol>' + CHAPTERS.map((c) => `<li><a href="#${c.id}">${esc(c.title)}</a></li>`).join('') + '</ol>'}
${CHAPTERS.map(chapter).join('')}<section class="break"><h2>Begriffe</h2>${pairs(Object.values(TIPS).map(([title, text]) => [title, text]))}</section>
<section class="break"><h2>Häufige Fragen</h2>${pairs(FAQ)}</section>`),
  Schnellstart: page('Schnellstart', list(QUICKSTART) + figure(CHAPTERS[0].shots[0])),
  FAQ: page('Häufige Fragen', pairs(FAQ)),
};
for (const [name, html] of Object.entries(documents)) writeFileSync(join(out, name + '.html'), html);

// The practice workbooks, with today's dates.
const { demoWorkbooks } = await import('./demo-workbooks.mjs');
demoWorkbooks(out);

const electron = createRequire(import.meta.url)('electron');
const env = { ...process.env };
delete env.ELECTRON_RUN_AS_NODE;
const pdf = spawnSync(electron, [resolve('scripts/handbook-pdf.cjs'), out, ...Object.keys(documents)], { stdio: 'inherit', env, timeout: 180_000 });
if (pdf.status !== 0) throw Error('PDF generation failed');
console.log('Handbook written to ' + out);
