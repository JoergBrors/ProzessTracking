// Store icons, poster art and super hero art from the versioned vector sources.
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { chromium } = require('@playwright/test');
const { root, json } = require('./lib.cjs');

module.exports = async function art(logos, promo, extras) {
  const req = json('store-media/config/microsoft-store-requirements.json');
  const icon = fs.readFileSync(path.join(root, 'build-resources/icon.svg'), 'utf8');
  for (const dir of [logos, promo, extras]) fs.mkdirSync(dir, { recursive: true });
  const browser = await chromium.launch();
  const render = async (html, width, height, file, transparent) => {
    const page = await browser.newPage({ viewport: { width, height } });
    await page.setContent(`<style>html,body{margin:0;width:${width}px;height:${height}px;overflow:hidden;background:transparent}svg{display:block}</style>${html}`);
    await page.screenshot({ path: file, omitBackground: transparent });
    await page.close();
  };
  const sized = (px) => icon.replace('width="1024" height="1024"', `width="${px}" height="${px}"`);
  for (const px of req.icons) await render(sized(px), px, px, path.join(logos, `app-icon-${px}.png`), true);
  for (const px of req.brandingExtras) await render(sized(px), px, px, path.join(extras, `app-icon-${px}.png`), true);
  for (const [w, h] of req.poster) {
    // name and logo stay in the upper two thirds: the Store may lay text over the bottom third
    await render(`<div style="width:${w}px;height:${h}px;background:linear-gradient(160deg,#0c1d33,#1b4a63);display:flex;flex-direction:column;align-items:center;font-family:system-ui;color:#fff">
      <div style="margin-top:${h * 0.14}px">${sized(Math.round(w * 0.62))}</div><div style="font-size:${w * 0.095}px;font-weight:700;margin-top:${h * 0.03}px">ProzessTracking</div></div>`, w, h, path.join(promo, `poster-art-${w}.png`), false);
  }
  await browser.close();
  execFileSync(process.execPath, [path.join(root, 'scripts/hero-art.cjs')]);
  const out = path.join(root, 'build.noindex/store-art');
  fs.copyFileSync(path.join(out, 'super-hero-art-1920x1080.png'), path.join(promo, 'super-hero-art-hd.png'));
  fs.copyFileSync(path.join(out, 'super-hero-art-3840x2160.png'), path.join(promo, 'super-hero-art-4k.png'));
};
