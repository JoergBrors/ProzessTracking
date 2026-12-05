const fs = require('node:fs');
const { test, expect } = require('@playwright/test');
const { openApp, workbook } = require('./helpers.cjs');

const SOURCE = {
  1: ['Kunden-ID', 'Spalte', 'Montagetermin', 'Montage'],
  3: ['Hinweiszeile'],
  5: ['001', 'Musterweg', 46361, 'offen'],
  6: ['002', 'Beispielweg', null, 'x'],
};
const xlsxFile = (name, buffer) => ({ name, mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', buffer });

async function importSource(page) {
  await page.setInputFiles('#file', xlsxFile('quelle.xlsx', workbook(SOURCE)));
  await page.fill('#dataStart', '5');
  await page.locator('#dataStart').dispatchEvent('change');
  const rows = page.locator('#columns tr');
  await rows.nth(2).locator('.process-check').check();
  await rows.nth(3).locator('.process-check').check();
  page.once('dialog', (d) => d.accept());
  await page.click('#apply');
  await expect(page.locator('#msg')).toContainText('Import erfolgreich');
}
const project = (page) => page.evaluate(() => JSON.parse(JSON.stringify(state)));

async function download(page, selector) {
  const [file] = await Promise.all([page.waitForEvent('download'), page.click(selector)]);
  return fs.readFileSync(await file.path());
}

test('Import mit Datenbeginn, Umbenennen, Layout, Neustart, Backup und Excel-Roundtrip', async ({ page }) => {
  const errors = await openApp(page);
  await importSource(page);

  let state = await project(page);
  expect(state.rows).toEqual([['001', 'Musterweg', '2026-12-05', 'Offen'], ['002', 'Beispielweg', '', 'Erledigt']]);
  expect(state.steps.map((s) => [s.col, s.kind])).toEqual([[2, 'date'], [3, 'status']]);

  await page.click('#schema > summary');
  await page.click('#renameFields');
  await page.locator('.rename-input').nth(1).fill('Straße');
  await page.click('#renameForm button[type=submit]');
  await page.click('#layoutConfig > summary');
  await page.getByRole('button', { name: 'Montage Nach oben' }).click();

  state = await project(page);
  expect(state.headers[1]).toBe('Straße');
  expect(state.excelColumns[1].header).toBe('Spalte');
  expect(state.layout.map((l) => l.col)).toEqual([0, 1, 3, 2]);

  await page.reload();
  expect(await project(page)).toEqual(state);

  const backup = await download(page, '#backup');
  expect(JSON.parse(backup)).toEqual(state);

  const exported = await download(page, '#export');
  const rows = await page.evaluate(async (bytes) => {
    const book = await openWorkbook(new File([new Uint8Array(bytes)], 'x.xlsx'));
    return readSheet(book, 0).records.map((r) => Array.from(r.values, (v) => v ?? ''));
  }, [...exported]);
  expect(rows).toEqual([
    ['Kunden-ID', 'Spalte', 'Montagetermin', 'Montage'],
    ['001', 'Musterweg', '2026-12-05', 'Offen'],
    ['002', 'Beispielweg', '', 'Erledigt'],
  ]);

  page.on('dialog', (d) => d.accept());
  await page.click('#demo');
  await page.setInputFiles('#json', { name: 'b.json', mimeType: 'application/json', buffer: backup });
  await expect(page.locator('#msg')).toContainText('Backup wiederhergestellt');
  expect(await project(page)).toEqual(state);
  expect(errors).toEqual([]);
});
