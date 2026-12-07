const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { test, expect, _electron } = require('@playwright/test');
const { AxeBuilder } = require('@axe-core/playwright');
const { workbook, openApp } = require('../regression/helpers.cjs');

const root = path.resolve(__dirname, '../..');
test.describe.configure({ mode: 'serial' });

async function launch(dir, paths = {}) {
  const env = { ...process.env, PT_DATA_DIR: path.join(dir, 'data'), PT_TEST_PATHS: JSON.stringify(paths) };
  delete env.ELECTRON_RUN_AS_NODE;
  const app = await _electron.launch({ args: [root], env });
  const page = await app.firstWindow();
  await page.evaluate(() => { localStorage.setItem('pt.simple', '0'); localStorage.setItem('pt.projectView', 'large'); });
  await page.reload();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  page.on('dialog', (d) => d.accept());
  await expect(page.locator('#title')).toHaveText('Projekte');
  return { app, page, errors };
}
const nav = (page, name) => page.getByRole('navigation').getByRole('button', { name }).click();

test('zwei Projekte, Excel- und JSON-Import, Bearbeiten, Wechsel, Neustart, Sicherung, Wiederherstellung', async ({ page: browserPage }) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pt-e2e-'));
  const json = path.join(dir, 'browser.json');
  fs.writeFileSync(json, JSON.stringify({ version: 1, headers: ['ID', 'Montage'], id: 0, label: 0, steps: [{ col: 1, required: true, deps: [] }], rows: [['J-1', 'Offen']] }));
  const xlsxPath = path.join(dir, 'export.xlsx'), ptdbPath = path.join(dir, 'teilen.ptdb');
  const paths = { json, save_xlsx: xlsxPath, save_ptdb: ptdbPath, ptdb: ptdbPath };

  let { app, page, errors } = await launch(dir, paths);
  // Renderer isolation.
  expect(await page.evaluate(() => [typeof require, typeof process, Object.keys(window).includes('ipcRenderer')])).toEqual(['undefined', 'undefined', false]);

  await page.getByLabel('Projektname').fill('Excel-Projekt');
  await page.getByRole('button', { name: 'Excel importieren …' }).click();
  await page.getByLabel('Excel-Datei (.xlsx)').setInputFiles({ name: 'q.xlsx', mimeType: 'application/octet-stream', buffer: workbook({ 1: ['Kunden-ID', 'Spalte', 'Montagetermin', 'Montage'], 3: ['Hinweis'], 5: ['001', 'Weg', 46361, 'offen'] }) });
  await page.getByLabel('Erste Datenzeile').fill('5');
  await page.getByLabel('Erste Datenzeile').press('Tab');
  await page.getByLabel('Montagetermin als Prozessschritt').check();
  await page.getByLabel('Montage als Prozessschritt', { exact: true }).check();
  await page.getByRole('button', { name: 'Importieren …', exact: true }).click();
  await expect(page.locator('#title')).toHaveText('Objekte');
  await expect(page.getByLabel('Montagetermin', { exact: true })).toHaveValue('2026-12-05');

  await nav(page, 'Prozessvorlage');
  await page.getByLabel('Fachlicher Name für Spalte (Excel B)').fill('Straße');
  await page.getByRole('button', { name: 'Namen speichern' }).click();
  await expect(page.locator('#status')).toContainText('Feldnamen gespeichert');
  await nav(page, 'Eingabelayout');
  await page.getByRole('button', { name: 'Montage nach oben' }).click();
  await expect(page.locator('#status')).toContainText('Layout gespeichert');
  await nav(page, 'Objekte');
  await page.getByLabel('Straße', { exact: true }).fill('Neuer Weg');
  await page.getByLabel('Straße', { exact: true }).press('Tab');
  await expect(page.locator('#status')).toContainText('Gespeichert');

  await nav(page, 'Projekte');
  await page.getByLabel('Projektname').fill('JSON-Projekt');
  await page.getByRole('button', { name: 'Browser-Backup (JSON) übernehmen …' }).click();
  await expect(page.locator('#current')).toContainText('JSON-Projekt');
  await app.close();

  ({ app, page, errors } = await launch(dir, paths));
  await page.getByRole('button', { name: 'Excel-Projekt öffnen' }).click();
  await expect(page.getByLabel('Straße', { exact: true })).toHaveValue('Neuer Weg');
  await nav(page, 'Sicherungen');
  await page.getByRole('button', { name: 'Jetzt sichern' }).click();
  await expect(page.locator('#status')).toContainText('Sicherung erstellt');
  await page.getByRole('button', { name: 'Excel exportieren …' }).click();
  await expect(page.locator('#status')).toContainText('Exportiert');
  await page.getByRole('button', { name: 'Teilen als .ptdb …' }).click();
  await expect.poll(() => fs.existsSync(ptdbPath)).toBe(true);
  await page.getByRole('button', { name: 'Andere .ptdb-Datei prüfen …' }).click();
  await page.getByRole('button', { name: 'Als unabhängige Kopie importieren' }).click();
  await expect(page.locator('#status')).toContainText('Als Kopie importiert');
  await nav(page, 'Projekte');
  await expect(page.locator('[data-project="Excel-Projekt (Import)"]')).toBeVisible();
  expect(errors).toEqual([]);
  await app.close();

  // The exported workbook is read by the PoC's own reader: original headers and positions.
  await openApp(browserPage);
  const rows = await browserPage.evaluate(async (bytes) => {
    const book = await openWorkbook(new File([new Uint8Array(bytes)], 'x.xlsx'));
    return readSheet(book, 0).records.map((r) => Array.from(r.values, (v) => v ?? ''));
  }, [...fs.readFileSync(xlsxPath)]);
  expect(rows).toEqual([['Kunden-ID', 'Spalte', 'Montagetermin', 'Montage'], ['001', 'Neuer Weg', '2026-12-05', 'Offen']]);
  fs.rmSync(dir, { recursive: true, force: true });
});

test('alle Ansichten: Regelverstoß am Feld, axe ohne Verstöße, Dark Mode, 200 % Zoom, Tastatur', async () => {
  test.setTimeout(90_000); // axe scans of several views in both themes; the Projects view got longer with the demo catalog, and the full run is parallel
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pt-e2e-'));
  const { app, page, errors } = await launch(dir);
  await nav(page, 'Beispiele & Vorlagen');
  await page.getByRole('button', { name: 'NE4-Demo anlegen' }).click();
  await expect(page.locator('#title')).toHaveText('Objekte');
  expect(await page.getByLabel('Montage', { exact: true }).locator('option[value="Erledigt"]').getAttribute('disabled')).not.toBeNull();

  const scan = async (label) => {
    const result = await new AxeBuilder({ page }).setLegacyMode(true).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze();
    expect(result.violations.map((v) => label + ': ' + v.id + ' ' + v.nodes[0].target), label).toEqual([]);
  };
  for (const theme of ['Hell', 'Dunkel']) {
    await nav(page, 'Einstellungen');
    await page.getByLabel('Farbschema').selectOption({ label: theme });
    await expect(page.locator('#status')).toContainText('Gespeichert');
    for (const view of ['Projekte', 'Dashboard', 'Objekte', 'Prozessvorlage', 'Eingabelayout', 'Sicherungen', 'Einstellungen']) {
      await nav(page, view);
      await expect(page.locator('#title')).toHaveText(view);
      await expect(page.locator('#main section, #main .card').first()).toBeVisible();
      await scan(theme + ' ' + view);
    }
  }
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].webContents.setZoomFactor(2));
  await nav(page, 'Objekte');
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(1);

  await nav(page, 'Eingabelayout');
  const down = page.getByRole('button', { name: 'Ort nach unten' });
  await down.focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('#status')).toContainText('Layout gespeichert');
  await expect(page.getByRole('button', { name: 'Ort nach unten' })).toBeFocused();
  expect(errors).toEqual([]);
  await app.close();
  fs.rmSync(dir, { recursive: true, force: true });
});
