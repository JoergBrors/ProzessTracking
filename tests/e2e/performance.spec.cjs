// The interface with 1000 objects (docs/v3/ki-definition.md, E2E-013). Fictional data.
const { test, expect, _electron } = require('@playwright/test');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const root = path.join(__dirname, '..', '..');

test('1000 Objekte: Projekt öffnen und Objekte anzeigen bleibt bedienbar', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pt-e2e-perf-'));
  const load = (file) => import(pathToFileURL(path.join(root, 'dist', file)).href);
  const { AppService } = await load('service/app-service.js');
  const service = new AppService(dir, 60_000);
  const design = { name: 'Leistung', type: 'process', goal: 'Messung', fields: Array.from({ length: 30 }, (_, i) => ({ name: 'Schritt ' + (i + 1), role: 'step' })), generate: { count: 1000, prefix: 'O-', label: 'Objekt' } };
  const done = service.designRevision(undefined, design);
  service.createDesign(design, done.dialog, done.revision);
  service.close();
  const env = { ...process.env, PT_DATA_DIR: dir };
  delete env.ELECTRON_RUN_AS_NODE;
  const app = await _electron.launch({ args: [root], env });
  const page = await app.firstWindow();
  await page.evaluate(() => localStorage.setItem('pt.simple', '0'));
  await page.reload();
  await page.locator('#title', { hasText: 'Projekte' }).waitFor();
  let start = Date.now();
  await page.getByRole('button', { name: /öffnen/i }).first().click();
  await page.getByRole('navigation', { name: 'Hauptnavigation' }).getByRole('button', { name: 'Objekte' }).click();
  await expect(page.locator('#main')).toContainText('O-0001');
  const opened = Date.now() - start;
  test.info().annotations.push({ type: 'Messung', description: `Öffnen bis Objektliste: ${opened} ms` });
  console.log(`1000 Objekte, 30 Schritte: Öffnen bis Objektliste ${opened} ms`);
  expect(opened).toBeLessThan(20_000);
  await app.close();
  fs.rmSync(dir, { recursive: true, force: true });
});
