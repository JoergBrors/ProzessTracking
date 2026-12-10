// History view and field rollback in the running application.
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { test, expect, _electron } = require('@playwright/test');

const root = path.resolve(__dirname, '../..');

test('Historie: Wert filtern, ansehen und mit Vorschau zurücksetzen', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pt-e2e-'));
  const env = { ...process.env, PT_DATA_DIR: path.join(dir, 'data'), PT_TEST_PATHS: '{}' };
  delete env.ELECTRON_RUN_AS_NODE;
  const app = await _electron.launch({ args: [root], env });
  const page = await app.firstWindow();
  await page.evaluate(() => localStorage.setItem('pt.simple', '0'));
  await page.reload();
  const nav = (name) => page.getByRole('navigation').getByRole('button', { name }).click();
  await nav('Beispiele & Vorlagen');
  await page.getByRole('button', { name: 'Demo B anlegen' }).click();
  await expect(page.locator('#title')).toHaveText('Objekte');
  const street = () => page.evaluate(async () => {
    const [p] = (await window.pt.overview()).projects;
    const { data } = await window.pt.open(p.uuid);
    return data.rows[0][data.headers.indexOf('Straße')];
  });
  const former = await street();
  await page.evaluate(async () => {
    const [p] = (await window.pt.overview()).projects;
    const { data } = await window.pt.open(p.uuid);
    await window.pt.setValue(p.uuid, 0, data.headers.indexOf('Straße'), 'Prüfallee');
  });

  await nav('Sicherungen');
  const history = page.locator('#history');
  await history.getByLabel('Suchbegriff').fill('gibt es nicht');
  await history.getByLabel('Suchbegriff').press('Tab');
  await expect(history).toContainText('Kein Eintrag passt zum Filter.');
  await history.getByLabel('Suchbegriff').fill('Prüfallee');
  await history.getByLabel('Suchbegriff').press('Tab');
  await history.getByRole('button', { name: /^Details/ }).click();
  const detail = page.getByRole('dialog', { name: 'Änderung ansehen' });
  await expect(detail).toContainText('zurücksetzbar');
  await detail.getByRole('button', { name: 'Schließen' }).click();

  await history.getByRole('button', { name: /zurücksetzen$/ }).click();
  const preview = page.getByRole('dialog', { name: 'Wert zurücksetzen' });
  await expect(preview).toContainText('Prüfallee');
  await expect(preview).toContainText(former);
  await preview.getByRole('button', { name: 'Zurücksetzen', exact: true }).click();
  await expect(history).toContainText('Zurückgesetzt');
  expect(await street()).toBe(former);
  await expect(page.locator('#backup-status')).toContainText('Gespeicherte Stände');
  await app.close();
});
