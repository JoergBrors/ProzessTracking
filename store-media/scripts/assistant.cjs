// Offline upload assistant (START-HERE.html), validation report and contact sheet. No server, no external resources.
const path = require('node:path');
const fs = require('node:fs');
const { pathToFileURL } = require('node:url');
const { chromium } = require('@playwright/test');

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const page = (title, body) => `<!doctype html><html lang="de"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${esc(title)}</title>
<style>body{font:15px/1.5 system-ui;max-width:60rem;margin:2rem auto;padding:0 1rem;color:#14243b}img,video{max-width:100%;border:1px solid #c9d3e0}table{border-collapse:collapse;width:100%}td,th{border:1px solid #c9d3e0;padding:.3rem .5rem;text-align:left;vertical-align:top}textarea{width:100%;font:inherit}.FAIL{background:#fde3de}.WARNING,.MANUAL{background:#fdefc9}.PASS{background:#d9f2e4}</style>${body}</html>`;
const table = (results) => `<table><tr><th>Status</th><th>Bereich</th><th>Gegenstand</th><th>Hinweis</th></tr>${results.map((r) => `<tr class="${r.status.split(' ')[0]}"><td>${r.status}</td><td>${esc(r.area)}</td><td>${esc(r.item)}</td><td>${esc(r.note)}</td></tr>`).join('')}</table>`;
const head = (info, report) => `<p>Version ${info.version} · Commit ${info.commit}${info.dirty ? ' (mit nicht eingecheckten Änderungen)' : ''} · ${info.created} · Prüfstand <strong>${report.status}</strong>. Ein bestandener Build garantiert keine Zertifizierung.</p>`;

exports.report = (file, info, report) => fs.writeFileSync(file, page('Prüfbericht Store-Medien', `<h1>Prüfbericht Store-Medien</h1>${head(info, report)}${table(report.results)}`));

exports.contactSheet = async (pack, file, scenarios) => {
  const browser = await chromium.launch();
  const p = await browser.newPage({ viewport: { width: 1200, height: 800 } });
  const html = path.join(pack, '06-validation', '.sheet.html');
  fs.writeFileSync(html, `<meta charset="utf-8"><body style="margin:12px;display:grid;grid-template-columns:1fr 1fr;gap:12px;font:14px system-ui">${scenarios.map((s) => `<figure style="margin:0"><img style="width:100%" src="${pathToFileURL(path.join(pack, '02-screenshots/de-DE', s.file))}"><figcaption>${s.file}</figcaption></figure>`).join('')}`);
  await p.goto(pathToFileURL(html).href);
  await p.screenshot({ path: file, fullPage: true });
  await browser.close();
  fs.rmSync(html);
};

const CHECKLIST = ['Prüfbericht ohne FAIL gelesen', 'Alle Screenshots angesehen', 'Trailer mit Ton und Untertiteln angesehen', 'Audiodeskription angehört', 'Store-Texte gegen den Funktionsumfang geprüft', 'Datenschutz-URL eingetragen', 'Support-Angabe eingetragen', 'Generative KI im Partner Center angegeben', 'Altersfreigabe geprüft', 'Paketversion passt zu diesen Medien'];
const STEPS = ['Partner Center öffnen und neue Einreichung anlegen (selbst anmelden).', 'Das MSIX-Paket derselben Version hochladen.', 'Je Sprache die Texte aus den Feldern unten einfügen.', 'Screenshots in der empfohlenen Reihenfolge hochladen und beschreiben.', 'Store-Logos und Grafiken hochladen.', 'Trailer mit Vorschaubild, Titel, Untertiteln und Audiodeskription hinzufügen.', 'Datenschutz-URL, Support und Angabe zu generativer KI prüfen.', 'Erst nach der Checkliste selbst einreichen.'];

exports.start = (file, info, report, texts, shots, extra) => {
  const area = (lang, key, label, value) => (value ? `<h4>${label}</h4><textarea id="${lang}-${key}" rows="${Math.min(14, value.split('\n').length + 2)}" readonly>${esc(value)}</textarea><button data-copy="${lang}-${key}">Kopieren</button>` : '');
  const rank = (s) => (shots.recommended.indexOf(s.nr) + 100) % 100;
  const ordered = [...shots.scenarios].sort((a, b) => rank(a) - rank(b));
  const trailer = info.trailer ? `<h2>Trailer</h2><video controls preload="metadata" poster="05-trailers/de-DE/trailer-de-thumbnail.png" src="05-trailers/de-DE/trailer-de.mp4"></video>
<p>Untertitel (Browser laden sie bei lokalen Dateien nicht ins Video):</p><textarea rows="8" readonly>${esc(fs.readFileSync(path.join(path.dirname(file), '05-trailers/de-DE/trailer-de.vtt'), 'utf8'))}</textarea>
<p>Audiodeskription</p><audio controls src="05-trailers/de-DE/trailer-de-audiodescription.mp3"></audio>` : '<h2>Trailer</h2><p>In diesem Paket nicht enthalten.</p>';
  fs.writeFileSync(file, page('Store-Upload ' + info.version, `<h1>ProzessTracking ${info.version}: Upload-Assistent</h1>${head(info, report)}
<p><a href="06-validation/validation-report.html">Prüfbericht</a></p>
<h2>Schritte</h2><ol>${STEPS.map((s) => `<li>${s}</li>`).join('')}</ol>
<h2>Checkliste</h2>${CHECKLIST.map((c, i) => `<label style="display:block"><input type="checkbox" data-check="${i}"> ${c}</label>`).join('')}
<h2>Texte</h2><label>Sprache <select id="lang">${Object.keys(texts).map((l) => `<option>${l}</option>`).join('')}</select></label>
${Object.entries(texts).map(([l, t]) => `<div data-lang="${l}">${area(l, 'name', 'Produktname', t['product-name'])}${area(l, 'short', 'Kurzbeschreibung', t['short-description'])}${area(l, 'desc', 'Beschreibung', t.description)}${area(l, 'new', 'Neuerungen', t['whats-new'])}${area(l, 'features', 'Funktionen', t['product-features'])}${area(l, 'terms', 'Suchbegriffe', t['search-terms'])}${area(l, 'trailer', 'Trailertitel', t['trailer-title'])}${area(l, 'captions', 'Bildbeschreibungen', Object.entries(t.captions).map(([f, c]) => f + ': ' + c).join('\n'))}</div>`).join('')}
<p>Herausgeber: ${esc(extra.publisher)} · ${esc(extra.copyright)} · Support: ${esc(extra.supportContact)}</p>
<h2>Screenshots (empfohlene Reihenfolge zuerst)</h2>${ordered.map((s) => `<figure><img src="02-screenshots/de-DE/${s.file}" alt="${esc(s['de-DE'])}"><figcaption>02-screenshots/de-DE/${s.file}${shots.recommended.includes(s.nr) ? ` · empfohlen als Nr. ${shots.recommended.indexOf(s.nr) + 1}` : ' · Reserve'}</figcaption></figure>`).join('')}
<h2>Logos und Grafiken</h2><p>${[71, 150, 300].map((n) => `<img src="03-store-logos/app-icon-${n}.png" alt="Icon ${n}">`).join(' ')}</p>
<p><img src="04-promotional-art/super-hero-art-hd.png" alt="Super hero art"></p><p><img style="width:15rem" src="04-promotional-art/poster-art-720.png" alt="Poster art"></p>
${trailer}
<script>const key='pt-store-${info.version}';let done={};try{done=JSON.parse(localStorage.getItem(key)||'{}')}catch{}
document.querySelectorAll('[data-check]').forEach(b=>{b.checked=!!done[b.dataset.check];b.onchange=()=>{done[b.dataset.check]=b.checked;try{localStorage.setItem(key,JSON.stringify(done))}catch{}}});
const lang=document.getElementById('lang'),show=()=>document.querySelectorAll('[data-lang]').forEach(d=>d.hidden=d.dataset.lang!==lang.value);lang.onchange=show;show();
document.querySelectorAll('[data-copy]').forEach(b=>b.onclick=()=>{const t=document.getElementById(b.dataset.copy);t.select();(navigator.clipboard?navigator.clipboard.writeText(t.value):Promise.reject()).catch(()=>document.execCommand('copy'));b.textContent='Kopiert'});</script>`));
};
