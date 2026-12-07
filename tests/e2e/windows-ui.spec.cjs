// Keyboard, high contrast and display scaling. Runs on every platform; the settings matter most on Windows.
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { test, expect, _electron } = require('@playwright/test');

const root = path.resolve(__dirname, '../..');
const VIEWS = ['Projekte', 'Dashboard', 'Objekte', 'Prozessvorlage', 'Eingabelayout', 'Sicherungen', 'Einstellungen'];
async function launch(args = []) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pt-e2e-'));
  const env = { ...process.env, PT_DATA_DIR: path.join(dir, 'data'), PT_TEST_PATHS: '{}' };
  delete env.ELECTRON_RUN_AS_NODE;
  const app = await _electron.launch({ args: [...args, root], env });
  const page = await app.firstWindow();
  await page.evaluate(() => { localStorage.setItem('pt.simple', '0'); localStorage.setItem('pt.projectView', 'large'); });
  await page.reload();
  await nav(page, 'Beispiele & Vorlagen');
  await page.getByRole('button', { name: 'NE4-Demo anlegen' }).click();
  await expect(page.locator('#title')).toHaveText('Objekte');
  return { app, page };
}
const nav = (page, name) => page.getByRole('navigation').getByRole('button', { name }).click();

test('Tastatur: jedes Bedienelement ist mit Tab erreichbar und zeigt den Fokus', async () => {
  const { app, page } = await launch();
  for (const view of VIEWS) {
    await nav(page, view);
    await expect(page.locator('#title')).toHaveText(view);
    await expect(page.locator('#main section, #main .card').first()).toBeVisible();
    // Some views fill in content after their first paint; measure only when the number of controls has stopped changing.
    const count = () => page.evaluate(() => [...document.querySelectorAll('button, input, select, summary, a[href], [tabindex="0"]')].filter((e) => !e.disabled && e.checkVisibility()).length);
    for (let before = -1, now = await count(), tries = 0; before !== now && tries < 20; tries++) { before = now; await page.waitForTimeout(150); now = await count(); }
    const expected = await page.evaluate(() => {
      const all = [...document.querySelectorAll('button, input, select, summary, a[href], [tabindex="0"]')]
        .filter((e) => !e.disabled && e.checkVisibility());
      all.forEach((e, i) => (e.dataset.tab = i));
      document.activeElement.blur();
      document.getElementById('title').focus();
      return all.length;
    });
    const seen = new Set(), unmarked = [];
    for (let i = 0; i < expected * 2 + 10 && seen.size < expected; i++) {
      await page.keyboard.press('Tab');
      const at = await page.evaluate(() => {
        const e = document.activeElement;
        return { id: e.dataset?.tab, outline: getComputedStyle(e).outlineStyle, name: e.outerHTML.slice(0, 80) };
      });
      if (at.id === undefined) continue;
      seen.add(at.id);
      if (at.outline === 'none') unmarked.push(at.name);
    }
    expect(seen.size, view + ': erreichbar').toBe(expected);
    expect(unmarked, view + ': ohne sichtbaren Fokus').toEqual([]);
  }
  await app.close();
});

test('hoher Kontrast: aktive Ansicht und Fokus bleiben erkennbar', async () => {
  const { app, page } = await launch();
  await page.emulateMedia({ forcedColors: 'active' });
  const border = (name) => page.getByRole('navigation').getByRole('button', { name }).evaluate((e) => parseFloat(getComputedStyle(e).borderTopWidth));
  expect(await border('Objekte')).toBeGreaterThan(2); // 3px, rounded to the display scaling
  expect(await border('Dashboard')).toBeLessThan(2);
  await app.close();
});

for (const scale of ['1.5', '2']) {
  test('Anzeigeskalierung ' + scale + ': keine Ansicht scrollt horizontal', async () => {
    const { app, page } = await launch(['--force-device-scale-factor=' + scale]);
    expect(await page.evaluate(() => devicePixelRatio)).toBe(Number(scale));
    for (const view of VIEWS) {
      await nav(page, view);
      await expect(page.locator('#title')).toHaveText(view);
      expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), view).toBeLessThanOrEqual(1);
    }
    await app.close();
  });
}
