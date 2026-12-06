// Creates the "Super hero art" for the Microsoft Store listing: 16:9 PNG without any text.
// Run: node scripts/hero-art.cjs   (output: build.noindex/store-art)
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('@playwright/test');

const out = path.resolve(__dirname, '..', 'build.noindex', 'store-art');
// A process flow as picture: steps (rounded boxes) joined by arrows, done steps green, open step amber, blocked step red.
const box = (x, y, w, h, fill, stroke, dash) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="26" fill="${fill}" stroke="${stroke}" stroke-width="8"${dash ? ' stroke-dasharray="22 14"' : ''}/>`;
const arrow = (x1, y1, x2, y2) => `<path d="M${x1} ${y1}L${x2} ${y2}" stroke="#7bd0d8" stroke-width="8" stroke-linecap="round" marker-end="url(#a)"/>`;
const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1920" height="1080" viewBox="0 0 1920 1080">
<defs>
  <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#0c1d33"/><stop offset="1" stop-color="#1b4a63"/></linearGradient>
  <marker id="a" markerUnits="userSpaceOnUse" markerWidth="30" markerHeight="30" refX="22" refY="15" orient="auto"><path d="M0 2L28 15L0 28z" fill="#7bd0d8"/></marker>
</defs>
<rect width="1920" height="1080" fill="url(#bg)"/>
<g opacity=".16" stroke="#fff" stroke-width="2"><path d="M0 180H1920M0 360H1920M0 540H1920M0 720H1920M0 900H1920M320 0V1080M640 0V1080M960 0V1080M1280 0V1080M1600 0V1080"/></g>
<g transform="translate(0 20)">
  ${arrow(430, 520, 560, 520)}${arrow(800, 520, 930, 420)}${arrow(800, 520, 930, 640)}${arrow(1170, 420, 1300, 520)}${arrow(1170, 640, 1300, 520)}${arrow(1540, 520, 1630, 520)}
  ${box(190, 430, 240, 180, '#d8f3e3', '#2e9e66')}
  ${box(560, 430, 240, 180, '#d8f3e3', '#2e9e66')}
  ${box(930, 330, 240, 180, '#d8f3e3', '#2e9e66')}
  ${box(930, 550, 240, 180, '#fdecc2', '#d99a1c')}
  ${box(1300, 430, 240, 180, '#fbd5d5', '#c93c3c')}
  ${box(1630, 430, 130, 180, '#e6edf3', '#8fa4b5', true)}
  <g stroke="#2e9e66" stroke-width="20" fill="none" stroke-linecap="round" stroke-linejoin="round"><path d="M270 520l40 40 80-90"/><path d="M640 520l40 40 80-90"/><path d="M1010 420l40 40 80-90"/></g>
  <circle cx="1050" cy="640" r="42" fill="none" stroke="#d99a1c" stroke-width="18"/>
  <path d="M1380 520h80" stroke="#c93c3c" stroke-width="20" stroke-linecap="round"/>
</g>
</svg>`;

(async () => {
  fs.mkdirSync(out, { recursive: true });
  const browser = await chromium.launch();
  for (const scale of [1, 2]) {
    const page = await browser.newPage({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: scale });
    await page.setContent(`<body style="margin:0">${svg}</body>`);
    const name = scale === 1 ? 'super-hero-art-1920x1080.png' : 'super-hero-art-3840x2160.png';
    await page.screenshot({ path: path.join(out, name) });
    await page.close();
  }
  await browser.close();
  console.log('Written to ' + out);
})();
