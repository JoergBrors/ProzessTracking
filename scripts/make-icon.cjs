// Renders build-resources/icon.svg to icon.png (1024 px); electron-builder derives .icns and .ico from it.
const fs = require('node:fs');
const { chromium } = require('@playwright/test');
(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1024, height: 1024 } });
  await page.setContent('<style>html,body{margin:0;background:transparent}svg{display:block}</style>' + fs.readFileSync('build-resources/icon.svg', 'utf8'));
  await page.screenshot({ path: 'build-resources/icon.png', omitBackground: true });
  await browser.close();
})();
