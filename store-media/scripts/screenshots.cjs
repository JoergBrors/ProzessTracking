// Takes the Store screenshots from the built application with its built-in fictitious demo projects (German user interface).
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { _electron } = require('@playwright/test');
const { root } = require('./lib.cjs');

/** 1280x720 layout pixels, scaled: 1.5 gives 1920x1080, 3 gives 3840x2160. */
module.exports = async function screenshots(out, scale = 1.5) {
  fs.mkdirSync(out, { recursive: true });
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pt-store-'));
  const data = path.join(dir, 'data');
  fs.mkdirSync(path.join(dir, 'OneDrive'));
  const env = { ...process.env, PT_DATA_DIR: data, PT_TEST_PATHS: JSON.stringify({ mirrorRoot: path.join(dir, 'OneDrive'), backupRoot: path.join(dir, 'Sicherungen') }) };
  delete env.ELECTRON_RUN_AS_NODE;
  const app = await _electron.launch({ args: ['--force-device-scale-factor=1', '--lang=de-DE', root], env });
  try {
    const page = await app.firstWindow();
    await page.evaluate(() => localStorage.setItem('pt.simple', '0'));
    await page.reload();
    page.on('dialog', (d) => d.accept());
    await page.locator('#title', { hasText: 'Projekte' }).waitFor();
    // layout and pixel density are set through the browser protocol: a window cannot be larger than the screen of the machine
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 720, deviceScaleFactor: scale, mobile: false });
    await page.evaluate(() => (document.documentElement.dataset.theme = 'light'));
    const button = (name) => page.getByRole('button', { name, exact: true });
    const nav = async (name) => {
      await page.getByRole('navigation', { name: 'Hauptnavigation' }).getByRole('button', { name }).click();
      await page.locator('#title', { hasText: name }).waitFor();
      await page.waitForTimeout(400);
    };
    const shot = async (file, top) => {
      await page.evaluate(([dataDir, tmp]) => {
        const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
        for (let n = walker.nextNode(); n; n = walker.nextNode()) n.textContent = n.textContent.replaceAll(dataDir, 'C:\\Users\\Beispiel\\AppData\\Local\\ProzessTracking').replaceAll(tmp, 'D:\\Ablage');
        document.getElementById('status').textContent = 'Bereit';
        document.activeElement?.blur();
        window.scrollTo(0, 0);
      }, [data, dir]);
      if (top) await top.evaluate((e) => e.scrollIntoView({ block: 'start' }));
      await page.waitForTimeout(500);
      const alert = (await page.locator('#alert').textContent()).trim();
      if (alert) throw Error(`${file}: sichtbare Fehlermeldung: ${alert}`);
      const { data: image } = await cdp.send('Page.captureScreenshot', { format: 'png' });
      fs.writeFileSync(path.join(out, file), Buffer.from(image, 'base64'));
    };
    const demo = async (name) => { await nav('Beispiele & Vorlagen'); await button(name).click(); await page.locator('#title', { hasText: 'Objekte' }).waitFor(); };

    await demo('Demo A anlegen');
    await demo('Demo B anlegen');
    await nav('Projekte');
    await shot('02-projects.png');
    await nav('Beispiele & Vorlagen');
    await button('Übungsimport (Demo C)').click();
    await page.getByLabel('Tabellenblatt').selectOption({ label: 'Ausbauliste' });
    for (const [label, value] of [['Kopfzeile (0 = keine)', '3'], ['Unterkopfzeile (0 = keine)', '4'], ['Erste Datenzeile', '6']]) {
      await page.getByLabel(label, { exact: true }).fill(value);
      await page.getByLabel(label, { exact: true }).press('Tab');
    }
    await shot('03-excel-import.png', page.locator('#main section', { hasText: 'Excel importieren' }).last());
    await button('Import abbrechen').click();

    await nav('Projekte');
    await page.getByRole('button', { name: 'Demo B – NE4-Ausbau öffnen' }).click();
    await page.locator('#title', { hasText: 'Objekte' }).waitFor();
    await nav('Dashboard');
    await shot('01-dashboard.png');
    await nav('Prozessvorlage');
    await shot('05-dependencies.png', page.locator('#dependencies'));
    await shot('04-process-template.png', page.locator('#main section', { has: page.getByRole('heading', { name: 'Prozessschritte und Regeln' }) }));
    await nav('Objekte');
    await page.getByRole('region', { name: 'Objektliste' }).getByRole('button', { name: 'NE4-004', exact: true }).click();
    const flow = page.locator('details.group', { hasText: 'Prozessverlauf dieses Objekts' });
    await flow.locator('.node.blocked').first().click();
    await shot('07-object-progress.png', flow);
    await page.locator('details.group > summary', { hasText: 'Prozessverlauf dieses Objekts' }).click();
    await shot('06-object-editor.png', page.getByRole('region', { name: 'Objektdetails' }));
    await page.getByLabel('NE4-002 zum Delegieren auswählen').check();
    await page.getByLabel('NE4-004 zum Delegieren auswählen').check();
    await page.getByRole('button', { name: /Ausgewählte delegieren/ }).click();
    const delegation = page.getByRole('region', { name: 'Delegation' });
    await shot('09-delegation.png', delegation);
    await delegation.getByRole('button', { name: 'Abbrechen' }).click();
    await nav('Felddefinitionen');
    await shot('08-field-configuration.png', page.getByLabel('Typ für Wohneinheiten'));
    await nav('Portfolio');
    await shot('10-reporting.png');
  } finally { await app.close(); }
};
