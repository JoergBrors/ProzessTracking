// Every reference file is imported through the user interface, i.e. with the real XLSX reader.
const { test, expect, _electron } = require('@playwright/test');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const root = path.join(__dirname, '..', '..');
const button = (page, name) => page.getByRole('button', { name, exact: true });

test('reference master files restore their values; faulty files are refused without creating anything', async () => {
  test.setTimeout(300000);
  const { referenceFiles } = await import(pathToFileURL(path.join(root, 'scripts/reference-files.mjs')).href);
  const { ok, rejected } = referenceFiles();
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pt-e2e-ref-'));
  const env = { ...process.env, PT_DATA_DIR: path.join(dir, 'data') };
  delete env.ELECTRON_RUN_AS_NODE;
  const app = await _electron.launch({ args: [root], env });
  const page = await app.firstWindow();
  await page.evaluate(() => localStorage.setItem('pt.simple', '0'));
  const load = async (name, buffer) => {
    const file = path.join(dir, name + '.xlsx');
    fs.writeFileSync(file, buffer);
    await page.reload();
    await button(page, 'Mastervorlage importieren …').click();
    await page.getByLabel('Mastervorlage (.xlsx)').setInputFiles(file);
  };
  const count = () => page.evaluate(async () => (await window.pt.overview()).projects.length);
  let projects = 0;
  for (const [name, { data, file }] of Object.entries(ok)) {
    await load(name, file);
    await expect(page.locator('#title'), name).toHaveText('Objekte', { timeout: 30000 });
    projects++;
    const rows = await page.evaluate(async () => {
      const all = (await window.pt.overview()).projects;
      const newest = all.sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
      return (await window.pt.open(newest.uuid)).data.rows;
    });
    expect(rows, name).toEqual(data.rows);
  }
  for (const [name, buffer] of Object.entries(rejected)) {
    await load(name, buffer);
    await expect(page.locator('#alert'), name).not.toBeEmpty({ timeout: 30000 });
    await page.waitForTimeout(600); // the delayed start-up check must not clear the message
    await expect(page.locator('#alert'), name).not.toBeEmpty({ timeout: 1000 });
    expect(await count(), name).toBe(projects);
  }
  await app.close();
});
