// These tests pin weaknesses of the PoC. See docs/analysis-desktop.md: the desktop app deviates deliberately.
const { test, expect } = require('@playwright/test');
const { openApp, workbook } = require('./helpers.cjs');

test.beforeEach(async ({ page }) => { await openApp(page); });

test('B1: Zellen ohne Referenzattribut gehen beim Import verloren', async ({ page }) => {
  const bytes = [...workbook({ 1: ['ID', 'Wert'], 2: ['A', 'B'] }, { cellRefs: false })];
  const message = await page.evaluate(async (b) => {
    const book = await openWorkbook(new File([new Uint8Array(b)], 'x.xlsx'));
    try { readSheet(book, 0); return 'gelesen'; } catch (e) { return e.message; }
  }, bytes);
  expect(message).toBe('Leeres Arbeitsblatt.');
});

test('B2: bedingtes Erledigt-Gate umgeht die Zyklenprüfung', async ({ page }) => {
  const accepted = await page.evaluate(() => {
    const done = (source) => ({ source, op: 'done', whenDate: 3, days: 0 });
    return !!validate({ version: 1, headers: ['ID', 'A', 'B', 'Datum'], id: 0, label: 0,
      steps: [{ col: 1, required: true, deps: [], gates: [done(2)] }, { col: 2, required: true, deps: [], gates: [done(1)] }],
      rows: [] });
  });
  expect(accepted).toBe(true);
});

test('B3: unlesbarer Speicherstand wird durch die Demo ersetzt und überschreibbar', async ({ page }) => {
  await page.evaluate(() => localStorage.setItem(KEY, '{defekt'));
  await page.reload();
  expect(await page.evaluate(() => state.rows[0][0])).toBe('NE4-001');
  page.on('dialog', (d) => d.accept('NEU'));
  await page.click('#add');
  expect(await page.evaluate(() => localStorage.getItem(KEY).startsWith('{defekt'))).toBe(false);
});

test('B4: großes JSON-Backup wird nicht mehr angenommen', async ({ page }) => {
  const buffer = Buffer.alloc(10_000_001, ' ');
  await page.setInputFiles('#json', { name: 'gross.json', mimeType: 'application/json', buffer });
  await expect(page.locator('#msg')).toContainText('Backup zu groß');
});
