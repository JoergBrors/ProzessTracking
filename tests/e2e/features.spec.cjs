const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawn } = require('node:child_process');
const { test, expect, _electron } = require('@playwright/test');
const { workbook } = require('../regression/helpers.cjs');

const root = path.resolve(__dirname, '../..');
const VIEWS = ['Projekte', 'Beispiele & Vorlagen', 'Dashboard', 'Portfolio', 'Objekte', 'Struktur', 'Termine', 'Agil', 'Berichte', 'Ressourcen', 'Delegationen', 'Prozessvorlage', 'Eingabelayout', 'Felddefinitionen', 'Assistent', 'Sicherungen', 'Einstellungen'];
const environment = (dir) => {
  const env = { ...process.env, PT_DATA_DIR: path.join(dir, 'data'), PT_TEST_PATHS: '{}' };
  delete env.ELECTRON_RUN_AS_NODE;
  return env;
};
async function launch() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pt-e2e-'));
  const app = await _electron.launch({ args: [root], env: environment(dir) });
  const page = await app.firstWindow();
  await page.evaluate(() => { localStorage.setItem('pt.simple', '0'); localStorage.setItem('pt.projectView', 'large'); });
  await page.reload();
  page.on('dialog', (d) => d.accept());
  await expect(page.locator('#title')).toHaveText('Projekte');
  return { dir, app, page };
}
const nav = (page, name) => page.getByRole('navigation').getByRole('button', { name }).click();
const demo = async (page) => {
  await nav(page, 'Beispiele & Vorlagen');
  await page.getByRole('button', { name: 'NE4-Demo anlegen' }).click();
  await expect(page.locator('#title')).toHaveText('Objekte');
};
const manifests = (dir) => {
  const projects = path.join(dir, 'data', 'Backups', 'projects');
  return fs.existsSync(projects) ? fs.readdirSync(projects).flatMap((p) => fs.readdirSync(path.join(projects, p)).filter((f) => f.endsWith('.manifest.json'))) : [];
};

test('Regeleditor, Feldfehler, Filter, Archivieren und Löschen über die Oberfläche', async () => {
  const { app, page } = await launch();
  await demo(page);
  await page.getByLabel('Objekt suchen').fill('Musterweg 3');
  await expect(page.getByText('1 von 4 Objekten')).toBeVisible();
  await page.getByLabel('Objekt suchen').fill('');
  await page.getByLabel('Statusfilter').selectOption('Abgeschlossen');
  await expect(page.getByText('1 von 4 Objekten')).toBeVisible();
  await page.getByRole('button', { name: '+ Objekt' }).click();
  await expect(page.getByLabel('Neue Objekt-ID')).toHaveAttribute('aria-invalid', 'true');
  await expect(page.getByRole('alert').filter({ hasText: 'Objekt-ID eingeben' })).toBeVisible();

  await nav(page, 'Prozessvorlage');
  const card = page.getByRole('group', { name: 'Freigabe', exact: true });
  await card.getByText(/Wert- und Fristregeln/).click();
  await card.getByRole('button', { name: '+ Voraussetzung' }).click();
  await card.getByLabel('Voraussetzung aus Feld').selectOption({ label: 'Ort' });
  await card.getByLabel('Prüfung').selectOption({ label: 'Wert entspricht' });
  await page.getByRole('button', { name: 'Regeln speichern' }).click();
  await expect(card.getByRole('alert')).toContainText('Vergleichswert fehlt');
  await card.getByLabel('Vergleichswert').fill('Anderswo');
  await page.getByRole('button', { name: 'Regeln speichern' }).click();
  await expect(page.locator('#status')).toContainText('Regeln gespeichert');
  await nav(page, 'Dashboard');
  await expect(page.locator('.kpi', { hasText: 'Regelverletzungen' }).locator('strong')).not.toHaveText('0');

  await nav(page, 'Projekte');
  const project = page.locator('[data-project="NE4-Demo"]');
  await project.getByLabel('Neuer Name für NE4-Demo').fill('');
  await project.getByRole('button', { name: 'Umbenennen' }).click();
  await expect(project.getByRole('alert')).toContainText('Projektname');
  await project.getByRole('button', { name: 'Archivieren' }).click();
  await expect(project).toHaveCount(0);
  await page.getByLabel('Archivierte anzeigen').check();
  await project.getByRole('button', { name: 'Löschen …' }).click();
  await expect(page.getByText('Noch keine Projekte.')).toBeVisible();
  await app.close();
});

test('Unterkopfzeile und Blattvorschau im Excel-Import', async () => {
  const { app, page } = await launch();
  await page.getByRole('button', { name: 'Excel importieren …' }).click();
  await page.getByLabel('Excel-Datei (.xlsx)').setInputFiles({ name: 'g.xlsx', mimeType: 'application/octet-stream', buffer: workbook({ 1: ['ID', 'Montage'], 2: [null, 'Start'], 3: ['A1', 'Offen'] }) });
  await page.getByLabel('Unterkopfzeile (0 = keine)').fill('2');
  await page.getByLabel('Unterkopfzeile (0 = keine)').press('Tab');
  await expect(page.getByText('1 Objekte ab Zeile 3')).toBeVisible();
  await expect(page.getByLabel('Montage / Start als Prozessschritt')).toBeVisible();
  await app.close();
});

test('Netzwerk gesperrt, CSP, keine neuen Fenster, Menükürzel', async () => {
  const { app, page } = await launch();
  expect(await page.evaluate(() => fetch('https://example.com/').then(() => 'erreicht', () => 'gesperrt'))).toBe('gesperrt');
  expect(await page.evaluate(() => new Promise((resolve) => {
    document.addEventListener('securitypolicyviolation', () => resolve('blockiert'), { once: true });
    const s = document.createElement('script');
    s.textContent = 'window.__inline = true';
    document.body.append(s);
    setTimeout(() => resolve(window.__inline ? 'ausgeführt' : 'blockiert'), 200);
  }))).toBe('blockiert');
  expect(await page.evaluate(() => window.open('https://example.com/'))).toBeNull();
  await demo(page);
  const menu = (label) => app.evaluate(({ Menu }, wanted) => {
    const item = Menu.getApplicationMenu().items.flatMap((i) => i.submenu?.items ?? []).find((i) => i.label === wanted);
    item.click();
    return item.accelerator;
  }, label);
  for (const [i, view] of VIEWS.entries()) {
    expect(await menu(view)).toBe('CmdOrCtrl+' + (i + 1));
    await expect(page.locator('#title')).toHaveText(view);
  }
  expect(await menu('Objekt suchen')).toBe('CmdOrCtrl+F');
  await expect(page.locator('#search')).toBeFocused();
  await app.close();
});

test('zweite Instanz beendet sich; Beenden sichert offene Änderungen', async () => {
  const { dir, app, page } = await launch();
  const second = spawn(require('electron'), [root], { env: environment(dir), stdio: 'ignore' });
  const code = await new Promise((resolve) => {
    const timer = setTimeout(() => { second.kill(); resolve('läuft noch'); }, 15000);
    second.on('exit', (c) => { clearTimeout(timer); resolve(c); });
  });
  expect(code).toBe(0);
  await demo(page);
  expect(manifests(dir)).toHaveLength(0);
  await app.close();
  expect(manifests(dir)).toHaveLength(1);
});

test('Abbrechen nach fehlgeschlagener Sicherung lässt ein Fenster offen', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pt-e2e-'));
  fs.mkdirSync(path.join(dir, 'data'));
  fs.writeFileSync(path.join(dir, 'data', 'Backups'), 'a file cannot hold folders');
  const env = environment(dir);
  delete env.PT_TEST_PATHS; // the real warning path, with a stubbed dialog
  const app = await _electron.launch({ args: [root], env });
  await app.firstWindow();
  await app.evaluate(({ dialog }) => {
    globalThis.answer = 1; // Abbrechen
    dialog.showMessageBox = async () => ({ response: globalThis.answer });
  });
  const windows = () => app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().length);
  try {
    const reopened = app.waitForEvent('window', { timeout: 15000 });
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].close());
    await expect((await reopened).locator('#title')).toHaveText('Projekte');
    expect(await windows()).toBe(1);
    await app.evaluate(({ app }) => app.emit('second-instance'));
    expect(await windows()).toBe(1);
  } finally {
    await app.evaluate(() => (globalThis.answer = 0)).catch(() => {}); // Trotzdem beenden
    await app.close();
  }
});

test('200 % Zoom: keine Ansicht scrollt horizontal', async () => {
  const { app, page } = await launch();
  await demo(page);
  await app.evaluate(({ BrowserWindow }) => { const w = BrowserWindow.getAllWindows()[0]; w.setContentSize(1280, 800); w.webContents.setZoomFactor(2); });
  for (const view of VIEWS) {
    await nav(page, view);
    await expect(page.locator('#title')).toHaveText(view);
    await expect(page.locator('#main section, #main .card').first()).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), view).toBeLessThanOrEqual(1);
  }
  await app.close();
});

test('visueller Vergleich je Plattform', async () => {
  test.skip(!process.env.PT_VISUAL, 'Referenzbilder gelten nur für die CI-Runner');
  const { app, page } = await launch();
  await demo(page);
  // The backup line under the title shows "aktuell" or "Änderungen noch nicht gesichert" depending on timing: invisible, but it keeps its space.
  await page.evaluate(() => { document.getElementById('health').style.visibility = 'hidden'; });
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setContentSize(1200, 800));
  // The small macOS runner screen limits the window height, which varies by a few pixels: compare the baseline area only.
  const clip = { x: 0, y: 0, width: 1200, height: process.platform === 'darwin' ? 656 : 800 };
  for (const theme of ['light', 'dark']) {
    await page.evaluate((t) => (document.documentElement.dataset.theme = t), theme);
    for (const view of ['Dashboard', 'Objekte', 'Prozessvorlage', 'Eingabelayout']) {
      await nav(page, view);
      await expect(page.locator('#title')).toHaveText(view);
      // soft: one CI run reports every outdated baseline, not only the first
      await expect.soft(page).toHaveScreenshot(`${theme}-${view}.png`, { mask: [page.locator('#status')], maxDiffPixelRatio: 0.01, clip });
    }
  }
  await app.close();
});

test('Menü: übersichtlich, mit „Über ProzessTracking“ (Version, Herausgeber, Quelle) und Symbol', async () => {
  const { app, errors } = await launch();
  const tops = await app.evaluate(({ Menu }) => Menu.getApplicationMenu().items.map((i) => i.label));
  const wanted = process.platform === 'darwin' ? ['Bearbeiten', 'Ansicht', 'Hilfe'] : ['Datei', 'Bearbeiten', 'Ansicht', 'Hilfe'];
  expect(tops.filter((t) => wanted.includes(t))).toEqual(wanted);
  expect(tops).not.toContain('Navigation');
  expect(tops).not.toContain('Darstellung');
  // On the Mac the system About item in the app menu shows version, publisher and source.
  expect(await app.evaluate(({ Menu }) => Menu.getApplicationMenu().items.flatMap((i) => i.submenu?.items ?? []).some((i) => i.label === 'Über ProzessTracking' || i.role === 'about'))).toBe(true);
  expect(require('node:fs').existsSync(require('node:path').join(__dirname, '..', '..', 'dist', 'icon.png'))).toBe(true);
  await app.close();
});

/** Starts the app as the Store build; `answer` decides what happens to the question at the first start. */
async function storeLaunch(answer) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pt-store-'));
  const outside = path.join(dir, 'Dokumente');
  fs.mkdirSync(outside, { recursive: true });
  const env = { ...process.env, PT_STORE: '1', PT_DATA_DIR: path.join(dir, 'data'), PT_TEST_PATHS: JSON.stringify({ backupRoot: outside }) };
  delete env.ELECTRON_RUN_AS_NODE;
  const app = await _electron.launch({ args: [path.join(__dirname, '..', '..')], env });
  const page = await app.firstWindow();
  await page.evaluate(() => { localStorage.setItem('pt.simple', '0'); localStorage.setItem('pt.projectView', 'large'); });
  await page.reload();
  const questions = [];
  page.on('dialog', (d) => { questions.push(d.message()); return answer ? d.accept() : d.dismiss(); });
  await expect(page.locator('#title')).toHaveText('Projekte');
  return { app, page, questions, outside };
}

test('Store-Fassung, erster Start: Frage nach dem Sicherungsordner; mit Ja ist kein Hinweis nötig', async () => {
  const { app, page, questions, outside } = await storeLaunch(true);
  await expect.poll(() => questions.length).toBe(1);
  expect(questions[0]).toContain('beim Deinstallieren gelöscht');
  await expect.poll(() => page.evaluate(() => window.pt.settings().then((s) => s.backupRoot))).toBe(outside);
  await page.reload();
  await expect(page.locator('#title')).toHaveText('Projekte');
  await expect(page.locator('#store-notice')).toHaveCount(0);
  expect(questions.length, 'the question comes once').toBe(1);
  await app.close();
});

test('Store-Fassung: ohne Auswahl bleibt der Hinweis sichtbar, bis ein Ordner außerhalb gewählt ist', async () => {
  const { app, page, questions } = await storeLaunch(false);
  await expect.poll(() => questions.length).toBe(1);
  const notice = page.getByRole('region', { name: 'Hinweis zur Datensicherung' });
  await expect(notice).toContainText('Beim Deinstallieren werden Ihre Daten gelöscht');
  await page.getByRole('navigation', { name: 'Hauptnavigation' }).getByRole('button', { name: 'Einstellungen' }).click();
  await expect(page.locator('#title')).toHaveText('Einstellungen');
  await expect(notice).toBeVisible();
  await notice.getByRole('button', { name: 'Sicherungsordner wählen …' }).click();
  await expect(page.locator('#store-notice')).toHaveCount(0);
  expect(questions.length, 'the question comes once').toBe(1);
  await app.close();
});
