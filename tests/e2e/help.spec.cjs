// Integrated help, explanations, demo projects, guided introduction and former backup folders.
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { test, expect, _electron } = require('@playwright/test');
const { AxeBuilder } = require('@axe-core/playwright');

const root = path.resolve(__dirname, '../..');
async function launch(paths = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pt-e2e-'));
  const resolved = Object.fromEntries(Object.entries(paths).map(([k, v]) => [k, path.join(dir, v)]));
  const env = { ...process.env, PT_DATA_DIR: path.join(dir, 'data'), PT_TEST_PATHS: JSON.stringify(resolved) };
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
  return { dir, app, page, errors, paths: resolved };
}
const nav = (page, name) => page.getByRole('navigation', { name: 'Hauptnavigation' }).getByRole('button', { name }).click();
const button = (page, name) => page.getByRole('button', { name, exact: true });
/** Demos and practice data live in "Beispiele & Vorlagen". */
const demo = async (page, name) => { await nav(page, 'Beispiele & Vorlagen'); await button(page, name).click(); };
const menu = (app, label) => app.evaluate(({ Menu }, wanted) => {
  const item = Menu.getApplicationMenu().items.flatMap((i) => i.submenu?.items ?? []).find((i) => i.label === wanted);
  item.click();
  return item.accelerator ?? null;
}, label);

test('Hilfe: Kapitel, Suche, alle Bilder laden offline, F1 öffnet das passende Kapitel', async () => {
  const { app, page, errors } = await launch();
  await nav(page, 'Hilfe & Anleitung');
  const chapters = page.getByRole('navigation', { name: 'Kapitel' }).getByRole('button');
  const names = await chapters.allTextContents();
  for (const name of ['Erste Schritte', 'Excel-Import', 'Prozessvorlage', 'Terminregeln', 'Eingabelayout', 'Objekte bearbeiten', 'Dashboard',
    'Datensicherung und Aufbewahrung', 'Projekt weitergeben', 'Wiederherstellung', 'Fehlerbehebung', 'Schnellstart', 'Häufige Fragen']) expect(names).toContain(name);
  let pictures = 0;
  for (const name of names) {
    await chapters.filter({ hasText: name }).first().click();
    await expect(page.locator('#chapter-title')).toHaveText(name);
    for (const image of await page.locator('.article img').all()) {
      await expect.poll(() => image.evaluate((i) => i.complete && i.naturalWidth > 200), name).toBe(true);
      expect((await image.getAttribute('alt')).length).toBeGreaterThan(10);
      pictures++;
    }
  }
  expect(pictures).toBe(33);
  for (const name of ['Eigene Erklärungen je Projekt', 'Objekte delegieren', 'Abhängigkeiten verstehen', 'Tabelle: Eingabe wie in Excel', 'Karten für kleine Bildschirme']) expect(names).toContain(name);

  await page.getByLabel('Hilfe durchsuchen').fill('führende Nullen');
  await expect(chapters).toHaveCount(1);
  await expect(page.locator('#chapter-title')).toHaveText('Excel-Import');
  await page.getByLabel('Hilfe durchsuchen').fill('gibtesnicht');
  await expect(page.getByText('Nichts gefunden')).toBeVisible();

  await nav(page, 'Einstellungen');
  expect(await menu(app, 'Hilfe zu dieser Ansicht')).toBe('F1');
  await expect(page.locator('#chapter-title')).toHaveText('Darstellung und Tastatur');
  expect(errors).toEqual([]);
  await app.close();
});

test('Erklärungen: Maus, Tastatur, Esc und „Mehr erfahren“', async () => {
  const { app, page } = await launch();
  await demo(page, 'Demo B anlegen');
  await expect(page.locator('#title')).toHaveText('Objekte');
  await nav(page, 'Prozessvorlage');
  const mark = button(page, '? Erklärung: Pflichtschritt').or(page.getByRole('button', { name: 'Erklärung: Pflichtschritt' }));
  await mark.focus();
  await page.keyboard.press('Enter');
  const box = page.getByRole('note');
  await expect(box).toContainText('Für den Projektabschluss erforderlich');
  await expect(mark).toHaveAttribute('aria-expanded', 'true');
  await page.keyboard.press('Escape');
  await expect(box).toHaveCount(0);
  await expect(mark).toBeFocused();

  // Scrolling may already have put the pointer on the mark; entering needs a movement from elsewhere.
  await page.mouse.move(0, 0);
  await mark.hover();
  await expect(box).toBeVisible();
  await page.locator('#title').hover();
  await expect(box).toHaveCount(0);

  await page.getByRole('button', { name: 'Erklärung: Terminregel' }).first().click();
  await button(page, 'Mehr erfahren').click();
  await expect(page.locator('#chapter-title')).toHaveText('Terminregeln');
  await app.close();
});

test('Demoprojekte anlegen und zurücksetzen, Übungsimport der Musterarbeitsmappe', async () => {
  const { app, page, errors } = await launch({ practice: 'muster.xlsx' });
  await demo(page, 'Demo A anlegen');
  await expect(page.locator('#current')).toContainText('Demo A');
  await nav(page, 'Projekte');
  await demo(page, 'Demo B anlegen');
  await expect(page.getByText('50 von 50 Objekten')).toBeVisible();
  await page.getByLabel('Statusfilter').selectOption('Blockiert');
  await expect(page.getByText(/^\d+ von 50 Objekten$/)).not.toHaveText('0 von 50 Objekten');
  await page.getByLabel('Statusfilter').selectOption('');
  await page.getByLabel('Straße', { exact: true }).fill('Geändert');
  await page.getByLabel('Straße', { exact: true }).press('Tab');
  await expect(page.locator('#status')).toContainText('Gespeichert');
  await nav(page, 'Projekte');
  await page.locator('[data-project="Demo B – NE4-Ausbau"]').getByRole('button', { name: 'Demo zurücksetzen …' }).click();
  await expect(page.locator('#status')).toContainText('Zurückgesetzt');
  await page.getByRole('button', { name: 'Demo B – NE4-Ausbau öffnen' }).click();
  await expect(page.getByLabel('Straße', { exact: true })).toHaveValue('Lindenstraße');

  await nav(page, 'Beispiele & Vorlagen');
  await button(page, 'Übungsimport (Demo C)').click();
  await page.getByLabel('Tabellenblatt').selectOption({ label: 'Ausbauliste' });
  for (const [label, value] of [['Kopfzeile (0 = keine)', '3'], ['Unterkopfzeile (0 = keine)', '4'], ['Erste Datenzeile', '6']]) {
    await page.getByLabel(label, { exact: true }).fill(value);
    await page.getByLabel(label, { exact: true }).press('Tab');
  }
  await page.getByLabel('Ausbau / Montage als Prozessschritt', { exact: true }).check();
  await button(page, 'Importieren …').click();
  await expect(page.getByText('12 von 12 Objekten')).toBeVisible();
  await expect(page.getByLabel('Kunden-ID', { exact: true })).toHaveValue('004700');
  expect(errors).toEqual([]);
  await app.close();
});

test('Einführung: der in Schritt 2 geöffnete Übungsimport steht in Schritt 3 noch da', async () => {
  const { app, page, errors } = await launch({ practice: 'muster.xlsx' });
  await menu(app, 'Einführung starten');
  const tour = page.getByRole('region', { name: 'Einführung' });
  await tour.getByRole('button', { name: 'Weiter' }).click();
  await expect(tour).toContainText('Einführung 2 von 9');
  await page.getByRole('button', { name: 'Übungsimport (Demo C)' }).click();
  await expect(page.getByLabel('Tabellenblatt')).toBeVisible();
  await tour.getByRole('button', { name: 'Weiter' }).click();
  await expect(tour).toContainText('Einführung 3 von 9');
  await expect(page.getByLabel('Tabellenblatt')).toBeVisible();
  expect(errors).toEqual([]);
  await app.close();
});

test('Einführung: neun Schritte, überspringen, abbrechen, erneut starten, eigene Projekte unverändert', async () => {
  const { app, page, errors } = await launch();
  await demo(page, 'NE4-Demo anlegen');
  await page.getByLabel('Ort', { exact: true }).fill('Echtort');
  await page.getByLabel('Ort', { exact: true }).press('Tab');
  await expect(page.locator('#status')).toContainText('Gespeichert');
  await menu(app, 'Einführung starten');
  const tour = page.getByRole('region', { name: 'Einführung' });
  await expect(tour).toContainText('Einführung 1 von 9');
  await expect(page.locator('#current')).toContainText('Einführung (Demo)');
  await tour.getByRole('button', { name: 'Weiter' }).click();
  await tour.getByRole('button', { name: 'Schritt überspringen' }).click();
  await expect(tour).toContainText('Einführung 3 von 9');
  await tour.getByRole('button', { name: 'Zurück' }).click();
  await expect(tour).toContainText('Einführung 2 von 9');
  await tour.getByRole('button', { name: 'Einführung abbrechen' }).click();
  await expect(tour).toHaveCount(0);

  await menu(app, 'Einführung starten');
  for (let step = 1; step < 9; step++) {
    await expect(tour).toContainText(`Einführung ${step} von 9`);
    await tour.getByRole('button', { name: 'Weiter' }).click();
  }
  await tour.getByRole('button', { name: 'Einführung beenden' }).click();
  await expect(tour).toHaveCount(0);
  await nav(page, 'Projekte');
  await expect(page.locator('[data-project="Einführung (Demo)"]')).toHaveCount(1);
  await page.getByRole('button', { name: 'NE4-Demo öffnen' }).click();
  await expect(page.getByLabel('Ort', { exact: true })).toHaveValue('Echtort');
  expect(errors).toEqual([]);
  await app.close();
});

test('früherer Sicherungsordner: sichtbar, wiederherstellbar, gelöschtes Projekt endgültig entfernbar', async () => {
  const { app, page, errors, paths } = await launch({ backupRoot: 'neu' });
  await demo(page, 'NE4-Demo anlegen');
  await expect(page.locator('#title')).toHaveText('Objekte');
  await nav(page, 'Sicherungen');
  await button(page, 'Jetzt sichern').click();
  await expect(page.locator('#status')).toContainText('Sicherung erstellt');
  fs.mkdirSync(paths.backupRoot);
  await nav(page, 'Einstellungen');
  await button(page, 'Ordner wählen …').first().click();
  await expect(page.locator('#status')).toContainText('Gespeichert');
  await nav(page, 'Sicherungen');
  const roots = page.getByRole('region', { name: 'Sicherungsordner' });
  await expect(roots).toContainText('früher, nur lesend');
  const points = page.getByRole('region', { name: 'Sicherungsstände' });
  const old = points.getByRole('row').filter({ hasText: 'Backups' }).first();
  await old.getByRole('button', { name: /prüfen/ }).click();
  await button(page, 'Als unabhängige Kopie importieren').click();
  await expect(page.locator('#status')).toContainText('Als Kopie importiert');

  await nav(page, 'Projekte');
  await page.locator('[data-project="NE4-Demo"]').getByRole('button', { name: 'Löschen …' }).click();
  await expect(page.locator('[data-project="NE4-Demo"]')).toHaveCount(0);
  await nav(page, 'Sicherungen');
  await page.getByLabel('Auch in früheren Sicherungsordnern löschen').check();
  await page.getByRole('button', { name: 'Sicherungen von NE4-Demo endgültig löschen' }).click();
  await expect(page.locator('#status')).toContainText('Sicherungen gelöscht');
  await expect(points.getByRole('row').filter({ hasText: 'NE4-Demo (gelöscht)' })).toHaveCount(0);
  await page.locator('#roots').getByRole('button', { name: 'Aus Liste entfernen' }).click();
  await expect(roots).not.toContainText('früher');
  expect(errors).toEqual([]);
  await app.close();
});

test('Hilfe und Einführung: axe hell und dunkel, 200 % Zoom', async () => {
  const { app, page } = await launch();
  const scan = async (label) => {
    const result = await new AxeBuilder({ page }).setLegacyMode(true).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze();
    expect(result.violations.map((v) => label + ': ' + v.id + ' ' + v.nodes[0].target), label).toEqual([]);
  };
  for (const theme of ['light', 'dark']) {
    await page.evaluate((t) => (document.documentElement.dataset.theme = t), theme);
    await nav(page, 'Hilfe & Anleitung');
    await expect(page.locator('#chapter-title')).toBeVisible();
    await scan(theme + ' Hilfe');
    await menu(app, 'Einführung starten');
    // The introduction is ready once its heading has the focus; an earlier one may still be on screen until then.
    await expect(page.locator('#tour-title')).toBeFocused();
    await page.evaluate((t) => (document.documentElement.dataset.theme = t), theme);
    await scan(theme + ' Einführung');
    await nav(page, 'Sicherungen');
    await page.getByRole('button', { name: 'Erklärung: Projektwiederherstellung' }).click();
    await scan(theme + ' Erklärung');
    await page.keyboard.press('Escape');
  }
  await app.evaluate(({ BrowserWindow }) => { const w = BrowserWindow.getAllWindows()[0]; w.setContentSize(1280, 800); w.webContents.setZoomFactor(2); });
  await nav(page, 'Hilfe & Anleitung');
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(1);
  await app.close();
});

test('Windows-Abmelden: das session-end-Signal sichert offene Änderungen', async () => {
  test.skip(process.platform !== 'win32', 'Ereignis gibt es nur unter Windows');
  const { dir, app, page } = await launch();
  await demo(page, 'NE4-Demo anlegen');
  await expect(page.locator('#title')).toHaveText('Objekte');
  const projects = path.join(dir, 'data', 'Backups', 'projects');
  const count = () => (fs.existsSync(projects) ? fs.readdirSync(projects).flatMap((p) => fs.readdirSync(path.join(projects, p)).filter((f) => f.endsWith('.manifest.json'))).length : 0);
  expect(count()).toBe(0);
  // Only the handler is exercised; a real logoff cannot be triggered in a test.
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].emit('session-end', {}));
  await expect.poll(count).toBeGreaterThan(0);
  await app.close();
});

test('eigene Erklärungen schreiben, am Feld lesen und Objekte als Excel delegieren', async () => {
  const { app, page, errors, paths } = await launch({ save_delegation: 'auftrag.xlsx' });
  await demo(page, 'NE4-Demo anlegen');
  await expect(page.locator('#title')).toHaveText('Objekte');
  await nav(page, 'Prozessvorlage');
  await page.getByText('Eigene Hilfetexte bearbeiten').click();
  await page.getByLabel('Über dieses Projekt: Ziel und Zusammenhänge').fill('Erst Freigabe, dann Montage.');
  await page.getByLabel('Erklärung zu Montage', { exact: true }).fill('Arbeiten im Gebäude.');
  await page.getByLabel('Bedeutung der Werte von Montage', { exact: true }).fill('Erledigt = fertig');
  await button(page, 'Erklärungen speichern').click();
  await expect(page.locator('#status')).toContainText('Erklärungen gespeichert');
  await nav(page, 'Objekte');
  await page.getByText('Über dieses Projekt').click();
  await expect(page.getByText('Erst Freigabe, dann Montage.')).toBeVisible();
  await page.getByRole('button', { name: 'Projekterklärung: Montage' }).click();
  const note = page.getByRole('note');
  await expect(note).toContainText('Arbeiten im Gebäude.');
  await expect(note).toContainText('Erledigt = fertig');
  await expect(note).toContainText('Planung muss erledigt sein');
  await page.keyboard.press('Escape');

  await expect(button(page, 'Ausgewählte delegieren (0) …')).toBeDisabled();
  await page.getByLabel('NE4-001 zum Delegieren auswählen').check();
  await page.getByLabel('NE4-003 zum Delegieren auswählen').check();
  await button(page, 'Ausgewählte delegieren (2) …').click();
  await page.getByLabel('Ort (Stammdatum)').selectOption('omit');
  await button(page, 'Excel zum Delegieren speichern …').click();
  await expect(page.locator('#status')).toContainText('Delegationsdatei gespeichert');
  expect(fs.statSync(paths.save_delegation).size).toBeGreaterThan(2000);
  expect(errors).toEqual([]);
  await app.close();
});

test('Objektdetails: zum nächsten und vorherigen Objekt blättern', async () => {
  const { app, page, errors } = await launch();
  await demo(page, 'NE4-Demo anlegen');
  const details = page.getByRole('region', { name: 'Objektdetails' });
  await expect(details).toContainText('Objekt-ID: NE4-001');
  await expect(button(page, 'Vorheriges Objekt')).toBeDisabled();
  await button(page, 'Nächstes Objekt').click();
  await expect(details).toContainText('Objekt-ID: NE4-002');
  await expect(button(page, 'Nächstes Objekt')).toBeFocused();
  await button(page, 'Vorheriges Objekt').click();
  await expect(details).toContainText('Objekt-ID: NE4-001');
  expect(errors).toEqual([]);
  await app.close();
});

test('Projektliste: Tabelle als Standard, kleine und große Kacheln', async () => {
  const { app, page, errors } = await launch();
  await demo(page, 'NE4-Demo anlegen');
  await page.evaluate(() => localStorage.removeItem('pt.projectView'));
  await page.reload();
  const row = page.locator('[data-project="NE4-Demo"]');
  await expect(button(page, 'Tabelle')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('columnheader', { name: 'Fortschritt' })).toBeVisible();
  await expect(row.getByRole('button', { name: 'Duplizieren' })).toBeHidden();
  await row.getByText('Aktionen', { exact: true }).click();
  await expect(row.getByRole('button', { name: 'Duplizieren' })).toBeVisible();
  const result = await new AxeBuilder({ page }).setLegacyMode().analyze();
  expect(result.violations.map((v) => v.id + ' ' + v.nodes[0].target)).toEqual([]);
  await button(page, 'Kleine Kacheln').click();
  await expect(page.locator('.tiles [data-project="NE4-Demo"]')).toBeVisible();
  await button(page, 'Große Kacheln').click();
  await expect(row.getByRole('button', { name: 'Duplizieren' })).toBeVisible();
  expect(errors).toEqual([]);
  await app.close();
});

test('Navigation und Status bei kleinem Fenster und 200 % Zoom: erreichbar, kein Querscrollen', async () => {
  const { app, page, errors } = await launch();
  await demo(page, 'NE4-Demo anlegen');
  await expect(page.locator('#health')).toContainText('Sicherung');
  for (const [width, height, zoom] of [[900, 420, 1], [1200, 800, 2], [640, 480, 1]]) {
    await page.setViewportSize({ width, height });
    await app.evaluate(({ BrowserWindow }, z) => BrowserWindow.getAllWindows()[0].webContents.setZoomFactor(z), zoom);
    await nav(page, 'Hilfe & Anleitung');
    await expect(page.locator('#title')).toHaveText('Hilfe & Anleitung');
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    await nav(page, 'Objekte');
    await expect(page.locator('#title')).toHaveText('Objekte');
    await page.getByRole('switch', { name: /Einfache Ansicht/ }).scrollIntoViewIfNeeded();
    await expect(page.getByRole('switch', { name: /Einfache Ansicht/ })).toBeInViewport();
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), `${width}x${height} @${zoom}`).toBeLessThanOrEqual(1);
  }
  expect(errors).toEqual([]);
  await app.close();
});

test('Einfache Ansicht: nur das Nötigste, Rückkehr zur vollen Ansicht', async () => {
  const { app, page, errors } = await launch();
  const names = async () => (await page.locator('#nav button').allTextContents()).map((x) => x.trim());
  // Without a stored choice the simple view is on.
  await page.evaluate(() => localStorage.removeItem('pt.simple'));
  await page.reload();
  await expect(page.getByRole('switch', { name: /Einfache Ansicht/ })).toHaveAttribute('aria-checked', 'true');
  await page.getByRole('switch', { name: /Einfache Ansicht/ }).click();
  await demo(page, 'NE4-Demo anlegen');
  await expect(page.getByLabel('NE4-001 zum Delegieren auswählen')).toBeVisible();
  await expect(button(page, 'Delegation zurücklesen …')).toBeVisible();
  const toggle = page.getByRole('switch', { name: /Einfache Ansicht/ });
  await expect(toggle).toHaveAttribute('aria-checked', 'false');
  await toggle.click();
  await expect(toggle).toHaveAttribute('aria-checked', 'true');
  expect(await names()).toEqual(['Projekte', 'Dashboard', 'Objekte', 'Delegationen', 'Sicherungen', 'Hilfe & Anleitung']);
  await expect(button(page, 'Delegation zurücklesen …')).toBeVisible();
  await expect(button(page, /Wert für Auswahl setzen/)).toHaveCount(0);
  await page.getByLabel('NE4-001 zum Delegieren auswählen').check();
  await expect(button(page, 'Ausgewählte delegieren (1) …')).toBeEnabled();
  await expect(button(page, 'Hilfetexte zu den Feldern bearbeiten …')).toHaveCount(0);
  await expect(page.getByLabel('NE4-001 zum Delegieren auswählen')).toBeVisible();
  await nav(page, 'Projekte');
  await expect(button(page, 'Import-Assistent …')).toBeVisible();
  await expect(button(page, 'Mastervorlage importieren …')).toHaveCount(0);
  await expect(button(page, 'Excel importieren …')).toHaveCount(0);
  await expect(button(page, 'Duplizieren')).toHaveCount(0);
  await toggle.click();
  await expect(toggle).toHaveAttribute('aria-checked', 'false');
  expect((await names()).length).toBeGreaterThan(10);
  await expect(button(page, 'Mastervorlage importieren …')).toBeVisible();
  expect(errors).toEqual([]);
  await app.close();
});

test('Import-Assistent: Datei mit Titel-, Typ- und Wichtigkeitszeilen in sechs Schritten zum Projekt', async () => {
  const { app, page, errors, dir } = await launch();
  const { workbook } = await import(require('node:url').pathToFileURL(path.join(root, 'dist/service/xlsx.js')).href);
  const file = path.join(dir, 'liste.xlsx');
  fs.writeFileSync(file, workbook([{ name: 'Ausbau', rows: [
    ['Prozessverlauf - Beispiel'], ['MoSCoW = must have or should have'], ['m', 'm', 'm', 'm', 's'], ['text', 'text', '', 'Datum', 'Datum'],
    ['Standort', 'Straße', 'Haus- nummer', 'Auskund. -termin', 'Endabnahme - optional'],
    ['Neuss', 'Lindenweg', '70', '', ''], ['Neuss', 'Lindenweg', '72', '', ''], ['Köln', 'Ringstr.', '5', '', ''],
  ] }]));
  await button(page, 'Import-Assistent …').click();
  await page.locator('input[type=file]').last().setInputFiles(file);
  await expect(page.getByText(/Spaltenüberschriften in Zeile 5, Eingabetypen in Zeile 4, Wichtigkeit \(m\/s\) in Zeile 3, Daten ab Zeile 6/)).toBeVisible();
  await button(page, 'Weiter').click();
  await page.getByLabel('Objekt-ID bilden').selectOption('compose');
  await page.getByLabel('Standort Teil der Objekt-ID').check();
  await page.getByLabel('Straße Teil der Objekt-ID').check();
  await page.getByLabel('Hausnummer Teil der Objekt-ID').check();
  await button(page, 'Weiter').click();
  await expect(page.getByRole('region', { name: 'Prozessschritte, Tabelle' })).toHaveCount(0);
  await expect(page.getByLabel('Endabnahme - optional ist Pflicht')).not.toBeChecked();
  await button(page, 'Weiter').click();
  await expect(page.getByLabel('Endabnahme - optional braucht Auskund.termin')).toBeChecked();
  await page.getByLabel('Gruppe von Auskund.termin').fill('Auskundung');
  await button(page, 'Weiter').click();
  await page.getByLabel('Beschreibung des Projekts').fill('Ausbau je Haus');
  await page.getByLabel('Erklärung zu Hausnummer').fill('Nummer des Hauses');
  await button(page, 'Weiter').click();
  await expect(page.getByRole('status').filter({ hasText: '3 Objekte, 6 Felder, 2 Prozessschritte' })).toBeVisible();
  await page.getByLabel('Name des neuen Projekts').fill('Aus Assistent');
  await button(page, 'Projekt anlegen').click();
  await expect(page.locator('#title')).toHaveText('Objekte');
  await expect(page.getByText('3 von 3 Objekten')).toBeVisible();
  await expect(page.locator('#current')).toContainText('Aus Assistent');
  expect(errors).toEqual([]);
  await app.close();
});

test('Ressourcen und Budget: Ressource, Zuordnung, Überlastung, Budget, Risikomatrix, Vorlage', async () => {
  const { app, page, errors } = await launch();
  await demo(page, 'NE4-Demo anlegen');
  await nav(page, 'Ressourcen');
  await button(page, 'Ressourcen hinzufügen').click();
  await page.getByLabel('Ressourcen: Name 1').fill('Anna');
  await page.getByLabel('Ressourcen: Verfügbar (Stunden) 1').fill('10');
  await page.getByLabel('Ressourcen: Satz je Stunde 1').fill('80');
  await button(page, 'Ressourcen speichern').click();
  await expect(page.locator('#status')).toContainText('Ressourcen gespeichert');
  await button(page, 'Zuordnung hinzufügen').click();
  await page.getByLabel('Zuordnung: Stunden 1').fill('12');
  await button(page, 'Zuordnung speichern').click();
  await expect(page.locator('#status')).toContainText('Zuordnung gespeichert');
  await expect(page.getByRole('region', { name: 'Auslastung', exact: true })).toContainText('überlastet');
  await button(page, 'Budget hinzufügen').click();
  await page.getByLabel('Budget: Position 1').fill('Material');
  await page.getByLabel('Budget: Plan 1').fill('1000');
  await page.getByLabel('Budget: Ist 1').fill('400');
  await button(page, 'Budget speichern').click();
  await expect(page.getByRole('region', { name: 'Budgetübersicht', exact: true })).toContainText('1.960,00');
  await expect(page.getByRole('region', { name: 'Budgetübersicht', exact: true })).toContainText('-960,00');
  await nav(page, 'Beispiele & Vorlagen');
  await page.getByLabel('Name der Vorlage').fill('Meine Vorlage');
  await button(page, 'Projektvorlage anlegen').click();
  await expect(page.locator('#status')).toContainText('Vorlage angelegt');
  expect(errors).toEqual([]);
  await app.close();
});

test('Termine: Gantt-Diagramm, Netzplan und Baseline speichern und vergleichen; Agil: Punkte-Einstellungen', async () => {
  const { app, page, errors } = await launch();
  await demo(page, 'NE4-Demo anlegen');
  await nav(page, 'Termine');
  await button(page, 'Terminplan speichern').click();
  await expect(page.locator('#status')).toContainText('Terminplan gespeichert');
  await expect(page.getByRole('img', { name: /Gantt-Diagramm mit/ })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Netzplan', exact: true })).toBeVisible();
  await page.getByLabel('Name der neuen Baseline').fill('Start');
  await button(page, 'Aktuelle Termine als Baseline speichern').click();
  await expect(page.locator('#status')).toContainText('Baseline gespeichert');
  await page.getByLabel('Baseline zum Vergleich').selectOption({ index: 1 });
  await expect(page.getByRole('region', { name: 'Baseline', exact: true })).toContainText('Objekte verglichen');
  await nav(page, 'Agil');
  await page.getByLabel('Feld mit den Story Points').selectOption({ index: 1 });
  await page.getByLabel('Product Owner').fill('Carla');
  await button(page, 'Punkte-Einstellungen speichern').click();
  await expect(page.locator('#status')).toContainText('Punkte-Einstellungen gespeichert');
  expect(errors).toEqual([]);
  await app.close();
});

test('Delegationscockpit: Empfänger und Frist erfassen, überfällig sehen, abschließen und widerrufen', async () => {
  const { app, page, errors, paths } = await launch({ save_delegation: 'c.xlsx' });
  await demo(page, 'NE4-Demo anlegen');
  await expect(page.locator('#title')).toHaveText('Objekte');
  await page.getByLabel('NE4-001 zum Delegieren auswählen').check();
  await button(page, 'Ausgewählte delegieren (1) …').click();
  await page.getByLabel('Empfänger').fill('Team Nord');
  await page.getByLabel('Rückgabe bis').fill('2020-01-31');
  await button(page, 'Excel zum Delegieren speichern …').click();
  await expect(page.locator('#status')).toContainText('Delegationsdatei gespeichert');
  expect(fs.statSync(paths.save_delegation).size).toBeGreaterThan(2000);
  await nav(page, 'Delegationen');
  const cockpit = page.getByRole('region', { name: 'Delegationscockpit' });
  await expect(cockpit).toContainText('Team Nord');
  await expect(cockpit).toContainText('überfällig');
  await expect(cockpit).toContainText('0 von 1');
  await button(page, 'Delegation abschließen Team Nord').click();
  await expect(cockpit).toContainText('Abgeschlossen');
  await button(page, 'Delegation wieder öffnen Team Nord').click();
  await page.evaluate(() => { window.confirm = () => true; });
  await button(page, 'Delegation widerrufen Team Nord').click();
  await expect(cockpit).toContainText('Widerrufen');
  expect(errors).toEqual([]);
  await app.close();
});

test('ausgefüllte Delegationsdatei zurücklesen: Vorschau, Konflikt nicht angehakt, Übernahme', async () => {
  const { app, page, errors, dir, paths } = await launch({ save_delegation: 'd.xlsx' });
  await demo(page, 'NE4-Demo anlegen');
  await expect(page.locator('#title')).toHaveText('Objekte');
  const uuid = await page.evaluate(async () => (await window.pt.overview()).projects[0].uuid);
  // The delegation is really handed out first: the return is checked against what the project stored then, not against the file.
  await page.getByLabel('NE4-002 zum Delegieren auswählen').check();
  await button(page, 'Ausgewählte delegieren (1) …').click();
  await page.getByLabel('Ort (Stammdatum)').selectOption('write');
  await button(page, 'Excel zum Delegieren speichern …').click();
  await expect(page.locator('#status')).toContainText('Delegationsdatei gespeichert');
  const issued = await page.evaluate(async (id) => (await window.pt.open(id)).data.issued.at(-1), uuid);
  expect(issued.columns).toEqual(expect.arrayContaining(['Freigabe', 'Ort']));
  // Somebody changes Ort in the project in the meantime: the returned change is a conflict.
  await page.evaluate(async (id) => { const o = await window.pt.open(id); await window.pt.setValue(id, 1, o.data.headers.indexOf('Ort'), 'Inzwischen geändert'); }, uuid);
  const { workbook } = await import(require('node:url').pathToFileURL(path.join(root, 'dist/service/xlsx.js')).href);
  const file = path.join(dir, 'zurueck.xlsx');
  fs.writeFileSync(file, workbook([
    { name: 'Erfassung', rows: [['Objekt-ID', ...issued.columns], ['NE4-002', ...issued.columns.map((n, i) => (n === 'Freigabe' ? 'Erledigt' : n === 'Ort' ? 'Aus der Datei' : issued.values[0][i]))]] },
    { name: '_Ursprung', rows: [['ProzessTracking-Delegation', '1', issued.id], ['Projekt', uuid], ['Felder', ...issued.columns], ['NE4-002', ...issued.columns.map(() => 'Fantasiewert aus der Datei')]] },
  ]));
  await button(page, 'Delegation zurücklesen …').click();
  await page.getByLabel('Delegationsdatei (.xlsx)').setInputFiles(file);
  await expect(page.getByLabel('NE4-002 Freigabe übernehmen')).toBeChecked();
  await expect(page.getByLabel('NE4-002 Ort übernehmen')).not.toBeChecked();
  await expect(page.getByRole('region', { name: 'Änderungen aus der Delegation' })).toContainText('Konflikt');
  await button(page, 'Angehakte Änderungen übernehmen …').click();
  await expect(page.locator('#status')).toContainText('1 Änderung(en) übernommen');
  const row = await page.evaluate(async (id) => (await window.pt.open(id)).data.rows[1], uuid);
  expect([row[3], row[2]]).toEqual(['Erledigt', 'Inzwischen geändert']);
  expect(errors).toEqual([]);
  await app.close();
});

test('Eingabegruppen einklappen und Hilfetexte direkt aus Objekten und Delegation erreichen', async () => {
  const { app, page, errors } = await launch();
  await demo(page, 'Demo B anlegen');
  await expect(page.locator('#title')).toHaveText('Objekte');
  const team = page.getByLabel('Teamzuordnung', { exact: true });
  await expect(team).toBeVisible();
  await page.locator('details.group > summary', { hasText: 'Vorbereitung' }).click();
  await expect(team).toBeHidden();
  // The folded state survives choosing another object.
  await page.getByRole('region', { name: 'Objektliste' }).getByRole('button', { name: 'NE4-002' }).click();
  await expect(team).toBeHidden();
  await button(page, 'Alle Gruppen ausklappen').click();
  await expect(team).toBeVisible();
  await button(page, 'Alle Gruppen einklappen').click();
  await expect(page.getByLabel('Straße', { exact: true })).toBeHidden();

  await button(page, 'Hilfetexte zu den Feldern bearbeiten …').click();
  await expect(page.locator('#title')).toHaveText('Prozessvorlage');
  await expect(page.getByLabel('Über dieses Projekt: Ziel und Zusammenhänge')).toBeFocused();

  await nav(page, 'Objekte');
  await page.getByLabel('NE4-001 zum Delegieren auswählen').check();
  await page.getByRole('button', { name: /Ausgewählte delegieren/ }).click();
  await expect(page.getByRole('region', { name: 'Delegation' })).toContainText('3 von 15 Feldern');
  await button(page, 'Erklärungen für das Deckblatt bearbeiten …').click();
  await expect(page.getByLabel('Erklärung zu GEE', { exact: true })).toBeVisible();
  await nav(page, 'Objekte');
  await expect(page.getByLabel('NE4-001 zum Delegieren auswählen')).toBeChecked();
  expect(errors).toEqual([]);
  await app.close();
});

test('lange Objektliste: ID und Name in einer Zeile, schrittweise nachladen, Suche und Sprung per Eingabetaste', async () => {
  const { app, page, errors } = await launch();
  await page.evaluate(async () => {
    const headers = ['Objekt-ID', 'Adresse', 'Montage'];
    const rows = Array.from({ length: 250 }, (_, i) => ['NE4-' + String(i + 1).padStart(3, '0'), 'Teststraße ' + (i + 1), 'Offen']);
    await window.pt.createFromImport('Lang', { version: 1, headers, id: 0, label: 1, steps: [{ col: 2, required: true, deps: [] }], rows });
  });
  await page.reload();
  await page.getByRole('button', { name: 'Lang öffnen' }).click();
  await expect(page.locator('#title')).toHaveText('Objekte');
  const list = page.getByRole('region', { name: 'Objektliste' });
  await expect(page.getByText('250 von 250 Objekten (die ersten 100 angezeigt)')).toBeVisible();
  await expect(list.getByRole('row')).toHaveCount(101);
  const row = list.getByRole('row').nth(1);
  await expect(row).toContainText('NE4-001');
  await expect(row).toContainText('Teststraße 1');
  expect(await row.evaluate((r) => r.getBoundingClientRect().height)).toBeLessThan(60);
  await button(page, 'Weitere 100 anzeigen').click();
  await expect(list.getByRole('row')).toHaveCount(201);
  await button(page, 'Alle 250 anzeigen').click();
  await expect(list.getByRole('row')).toHaveCount(251);
  await page.getByLabel('Objekt suchen').fill('NE4-217');
  await page.getByLabel('Objekt suchen').press('Enter');
  await expect(page.getByRole('region', { name: 'Objektdetails' })).toContainText('Objekt-ID: NE4-217');
  await expect(page.getByText('1 von 250 Objekten')).toBeVisible();
  expect(errors).toEqual([]);
  await app.close();
});

test('Abhängigkeiten sichtbar: Diagramm und Tabelle in der Vorlage, Verlauf und Braucht/Danach am Objekt', async () => {
  const { app, page, errors } = await launch();
  await demo(page, 'Demo B anlegen');
  await expect(page.locator('#title')).toHaveText('Objekte');
  await page.getByRole('region', { name: 'Objektliste' }).getByRole('button', { name: 'NE4-004' }).click();
  const flowBox = page.locator('details.group', { hasText: 'Prozessverlauf dieses Objekts' });
  await expect(flowBox.locator('.node')).toHaveCount(9);
  await expect(flowBox.locator('.node.blocked')).toHaveCount(4);
  await expect(flowBox.locator('.node.done')).toHaveCount(4);
  await expect(flowBox.getByRole('group', { name: 'Prozessverlauf des Objekts NE4-004' })).toBeVisible();
  await expect(page.getByText('Braucht: Planung (erledigt)', { exact: false }).first()).toBeVisible();
  await expect(page.getByText('Danach: Fotodokumentation · Abnahme', { exact: false })).toBeVisible();
  await expect(flowBox.locator('.node.selected')).toHaveCount(0);
  await nav(page, 'Prozessvorlage');
  const overview = page.locator('#dependencies');
  await expect(overview.locator('.node')).toHaveCount(9);
  await expect(overview.locator('path.edge.needs').first()).toBeVisible();
  expect(await overview.locator('path.edge.rule').count()).toBeGreaterThan(0);
  await overview.getByText('Als Tabelle').click();
  const rows = overview.getByRole('region', { name: 'Abhängigkeiten als Tabelle' }).getByRole('row');
  await expect(rows.filter({ hasText: 'Montage' }).first()).toContainText('Planung');
  const wide = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(wide).toBeLessThanOrEqual(1);
  expect(errors).toEqual([]);
  await app.close();
});

test('Prozessverlauf: Schritt anklicken zeigt, was fehlt; Sprung zum fehlenden Feld; Schritt beginnen; Tastatur', async () => {
  const { app, page, errors } = await launch();
  await demo(page, 'Demo B anlegen');
  await expect(page.locator('#title')).toHaveText('Objekte');
  const flowBox = page.locator('details.group', { hasText: 'Prozessverlauf dieses Objekts' });
  // NE4-004: Montage is blocked, the team is missing shortly before the date.
  await page.getByRole('region', { name: 'Objektliste' }).getByRole('button', { name: 'NE4-004', exact: true }).click();
  await flowBox.getByRole('button', { name: /^Montage, gesperrt/ }).click();
  const info = flowBox.locator('.stepinfo');
  await expect(info).toContainText('Montage – gesperrt');
  await expect(info).toContainText('Teamzuordnung muss ausgefüllt sein');
  await info.getByRole('button', { name: 'Gehe zu Teamzuordnung' }).click();
  await expect(page.getByLabel('Teamzuordnung', { exact: true })).toBeFocused();
  await expect(info).toContainText('Teamzuordnung – offen');

  // NE4-009: nothing started. The missing predecessor is reached and started from the diagram.
  await page.getByRole('region', { name: 'Objektliste' }).getByRole('button', { name: 'NE4-009', exact: true }).click();
  await flowBox.getByRole('button', { name: /^Planung, gesperrt/ }).focus();
  await page.keyboard.press('Enter');
  await expect(info).toContainText('Begehung muss zuerst erledigt sein');
  await info.getByRole('button', { name: 'Gehe zu Begehung' }).click();
  await expect(page.getByLabel('Begehung', { exact: true })).toBeFocused();
  await info.getByRole('button', { name: 'Beginnen (auf In Bearbeitung setzen)' }).click();
  await expect(page.locator('#status')).toContainText('Gespeichert');
  await expect(page.getByLabel('Begehung', { exact: true })).toHaveValue('In Bearbeitung');
  await expect(flowBox.getByRole('button', { name: /^Begehung, in Arbeit/ })).toBeVisible();
  expect(errors).toEqual([]);
  await app.close();
});

test('Objektliste: Zahl sichtbarer Zeilen einstellbar, bleibt nach Neustart und scrollt', async () => {
  const { app, page, errors } = await launch();
  await demo(page, 'Demo B anlegen');
  await expect(page.locator('#title')).toHaveText('Objekte');
  const list = page.getByRole('region', { name: 'Objektliste' });
  const height = () => list.evaluate((e) => ({ box: e.getBoundingClientRect().height, scrolls: e.scrollHeight > e.clientHeight + 2 }));
  const auto = await height();
  await page.getByLabel('Sichtbare Zeilen').fill('3');
  await expect.poll(async () => (await height()).box).toBeLessThan(auto.box / 2);
  const three = await height();
  expect(three.box).toBeLessThan(220);
  expect(three.scrolls).toBe(true);
  await page.getByLabel('Sichtbare Zeilen').fill('12');
  await expect.poll(async () => (await height()).box).toBeGreaterThan(three.box * 2.5);
  await page.getByLabel('Sichtbare Zeilen').fill('4');
  await expect.poll(async () => (await height()).box).toBeLessThan(three.box * 1.6);
  await page.getByLabel('Sichtbare Zeilen').fill('3');
  await page.getByLabel('Sichtbare Zeilen').fill('999'); // invalid: ignored, the list stays at 3
  await expect.poll(async () => (await height()).box).toBeLessThan(220);
  await page.getByLabel('Sichtbare Zeilen').fill('3');
  await page.reload();
  await page.getByRole('button', { name: 'Demo B – NE4-Ausbau öffnen' }).click();
  await expect(page.getByLabel('Sichtbare Zeilen')).toHaveValue('3');
  await expect.poll(async () => (await height()).box).toBeLessThan(220);
  // The chosen object stays in view inside the small list.
  await page.getByLabel('Objekt suchen').fill('NE4-040');
  await page.getByLabel('Objekt suchen').press('Enter');
  await expect(page.getByRole('region', { name: 'Objektdetails' })).toContainText('Objekt-ID: NE4-040');
  expect(errors).toEqual([]);
  await app.close();
});

test('Objektliste: leeres Feld bedeutet automatisch', async () => {
  const { app, page } = await launch();
  await demo(page, 'Demo B anlegen');
  await expect(page.locator('#title')).toHaveText('Objekte');
  const list = page.getByRole('region', { name: 'Objektliste' });
  const box = () => list.evaluate((e) => e.getBoundingClientRect().height);
  const auto = await box();
  const field = page.getByLabel('Sichtbare Zeilen');
  await field.fill('2');
  await expect.poll(box).toBeLessThan(auto / 2);
  await field.fill('');
  await expect.poll(box).toBeGreaterThan(auto * 0.9);
  await app.close();
});

test('Objektliste: nach Feldern und Schrittständen filtern, Spalten wählen, Auswahl bleibt je Projekt', async () => {
  const { app, page, errors } = await launch();
  await demo(page, 'Demo B anlegen');
  await expect(page.locator('#title')).toHaveText('Objekte');
  const list = page.getByRole('region', { name: 'Objektliste' });
  const count = page.getByRole('status').filter({ hasText: 'Objekten' }).first();
  await expect(count).toContainText('50 von 50');
  await page.getByText('Filter und Spalten').click();

  // Filter by the state of a process step.
  await button(page, '+ Filter hinzufügen').click();
  await page.getByLabel('Filter 1: Feld').selectOption({ label: 'Montage' });
  await page.getByLabel('Filter 1: Bedingung').selectOption({ label: 'Schritt gesperrt' });
  await expect(count).toContainText('Filter aktiv');
  const blocked = Number((await count.textContent()).match(/^(\d+) von/)[1]);
  expect(blocked).toBeGreaterThan(0);
  expect(blocked).toBeLessThan(50);
  // A second filter narrows further; the condition list offers step states only for steps.
  await button(page, '+ Filter hinzufügen').click();
  await page.getByLabel('Filter 2: Feld').selectOption({ label: 'Straße' });
  expect(await page.getByLabel('Filter 2: Bedingung').locator('option').allTextContents()).not.toContain('Schritt gesperrt');
  await page.getByLabel('Filter 2: Bedingung').selectOption({ label: 'enthält' });
  await page.getByLabel('Filter 2: Wert').fill('linden');
  await expect.poll(async () => Number((await count.textContent()).match(/^(\d+) von/)[1])).toBeLessThan(blocked);
  await page.getByRole('button', { name: 'Filter 2 entfernen' }).click();
  await expect(count).toContainText(blocked + ' von 50');
  await button(page, 'Alle Filter entfernen').click();
  await expect(count).toContainText('50 von 50');

  // Columns: show more fields, hide others.
  await expect(list.getByRole('columnheader')).toHaveText(['Wahl', 'Objekt-ID', 'Fortschritt', 'Status']);
  await page.getByLabel('Spalte Straße anzeigen').check();
  await page.getByLabel('Spalte GEE anzeigen').check();
  await page.getByLabel('Spalte Fortschritt anzeigen').uncheck();
  await expect(list.getByRole('columnheader')).toHaveText(['Wahl', 'Objekt-ID', 'Straße', 'GEE', 'Status']);
  await expect(list.getByRole('row').nth(1)).toContainText('Lindenstraße');
  // Without the ID column the first visible column still opens the object.
  await page.getByLabel('Spalte Objekt-ID anzeigen').uncheck();
  await expect(list.getByRole('columnheader')).toHaveText(['Wahl', 'Straße', 'GEE', 'Status']);
  await list.getByRole('row').nth(5).getByRole('button').click();
  await expect(page.getByRole('region', { name: 'Objektdetails' })).toContainText('Objekt-ID: NE4-005');
  // The choice is remembered for this project.
  await page.reload();
  await page.getByRole('button', { name: 'Demo B – NE4-Ausbau öffnen' }).click();
  await expect(page.getByRole('region', { name: 'Objektliste' }).getByRole('columnheader')).toHaveText(['Wahl', 'Straße', 'GEE', 'Status']);
  await page.getByText('Filter und Spalten').click();
  await button(page, 'Standardspalten').click();
  await expect(page.getByRole('region', { name: 'Objektliste' }).getByRole('columnheader')).toHaveText(['Wahl', 'Objekt-ID', 'Fortschritt', 'Status']);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(1);
  expect(errors).toEqual([]);
  await app.close();
});

test('Objektliste: die Zeilenhöhe passt sich an, wenn sich die Schriftgröße ändert', async () => {
  const { app, page } = await launch();
  await demo(page, 'Demo B anlegen');
  await expect(page.locator('#title')).toHaveText('Objekte');
  await page.getByLabel('Sichtbare Zeilen').fill('3');
  const list = page.getByRole('region', { name: 'Objektliste' });
  const box = () => list.evaluate((e) => Math.round(e.getBoundingClientRect().height));
  const visibleRows = () => list.evaluate((e) => { const t = e.querySelector('tbody tr').getBoundingClientRect().height, h = e.querySelector('thead').getBoundingClientRect().height; return (e.getBoundingClientRect().height - h) / t; });
  // The list shrinks to three rows only after the input was processed: measure the start height after that (slow runners).
  await expect.poll(visibleRows).toBeLessThan(3.3);
  const small = await box();
  // The font scale changes the row height without redrawing the list.
  await page.evaluate(() => { document.documentElement.dataset.scale = '150'; });
  await expect.poll(box).toBeGreaterThan(small * 1.25);
  const rows = await list.evaluate((e) => { const t = e.querySelector('tbody tr').getBoundingClientRect().height, h = e.querySelector('thead').getBoundingClientRect().height; return (e.getBoundingClientRect().height - h) / t; });
  expect(rows).toBeGreaterThan(2.8);
  expect(rows).toBeLessThan(3.3);
  await app.close();
});

test('Objektliste: Spaltenüberschriften sortieren mit Pfeil, aufsteigend, absteigend, zurück; Tastatur und Zustand', async () => {
  const { app, page, errors } = await launch();
  await demo(page, 'Demo B anlegen');
  await expect(page.locator('#title')).toHaveText('Objekte');
  const list = page.getByRole('region', { name: 'Objektliste' });
  const firstIds = async () => list.locator('tbody tr').evaluateAll((rows) => rows.slice(0, 4).map((r) => r.querySelector('button').textContent));
  const column = async (label) => (await list.getByRole('columnheader').allTextContents()).findIndex((t) => t.trim() === label);
  const percents = async () => { const n = await column('Fortschritt'); return list.locator('tbody tr').evaluateAll((rows, at) => rows.map((r) => Number(r.children[at].textContent.replace(/\D/g, ''))), n); };
  expect(await firstIds()).toEqual(['NE4-001', 'NE4-002', 'NE4-003', 'NE4-004']);

  await list.getByRole('button', { name: /^Fortschritt, sortieren$/ }).click();
  await expect(list.getByRole('columnheader', { name: /Fortschritt/ })).toHaveAttribute('aria-sort', 'ascending');
  let values = await percents();
  expect(values).toEqual([...values].sort((a, b) => a - b));
  expect(values[0]).toBeLessThan(values.at(-1));
  // The focus stays on the header button, so the keyboard can continue: Enter sorts descending.
  await expect(list.getByRole('button', { name: /^Fortschritt, sortieren, aufsteigend$/ })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(list.getByRole('columnheader', { name: /Fortschritt/ })).toHaveAttribute('aria-sort', 'descending');
  values = await percents();
  expect(values).toEqual([...values].sort((a, b) => b - a));
  await page.keyboard.press('Enter');
  await expect(list.getByRole('columnheader', { name: /Fortschritt/ })).not.toHaveAttribute('aria-sort', /.+/);
  expect(await firstIds()).toEqual(['NE4-001', 'NE4-002', 'NE4-003', 'NE4-004']);

  // Another column, by text; the sorted state is visible as an arrow and the chosen object stays chosen.
  await list.getByRole('button', { name: /^Objekt-ID, sortieren$/ }).click();
  await list.getByRole('button', { name: /^Objekt-ID, sortieren, aufsteigend$/ }).click();
  expect((await firstIds())[0]).toBe('NE4-050');
  await expect(list.getByRole('columnheader', { name: /Objekt-ID/ })).toHaveAttribute('aria-sort', 'descending');
  expect(await list.getByRole('button', { name: /^Objekt-ID, sortieren, absteigend$/ }).evaluate((e) => getComputedStyle(e, '::after').content)).toContain('\u25BC');
  expect(errors).toEqual([]);
  await app.close();
});

const readValue = (page, name, id) => page.evaluate(async ([n, objectId]) => {
  const projects = (await window.pt.overview()).projects;
  const { data } = await window.pt.open(projects[0].uuid);
  return data.rows.find((r) => r[0] === objectId)[data.headers.indexOf(n)];
}, [name, id]);
const paste = (cell, text) => cell.evaluate((el, value) => {
  const dt = new DataTransfer();
  dt.setData('text', value);
  el.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true }));
}, text);

test('Tabelle: Zellen bearbeiten, Eingabetaste, Strg+D, Block einfügen mit Regelprüfung, Mehrfach setzen', async () => {
  const { app, page, errors } = await launch();
  await demo(page, 'Demo B anlegen');
  await expect(page.locator('#title')).toHaveText('Objekte');
  await button(page, 'Tabelle').click();
  await expect(button(page, 'Tabelle')).toHaveAttribute('aria-pressed', 'true');
  const list = page.getByRole('region', { name: 'Objektliste' });
  await expect(list.locator('.cell').first()).toBeVisible();

  // A list cell saves when it is left, and the rules apply as in the form.
  await page.getByLabel('Begehung für NE4-009').selectOption('In Bearbeitung');
  await expect(page.locator('#status')).toContainText('Gespeichert');
  expect(await readValue(page, 'Begehung', 'NE4-009')).toBe('In Bearbeitung');

  // Enter saves and moves down; Ctrl+D fills from above.
  const team = (id) => page.getByLabel('Teamzuordnung für ' + id);
  await team('NE4-001').fill('Team 07');
  await team('NE4-001').press('Enter');
  await expect(team('NE4-002')).toBeFocused();
  await expect.poll(() => readValue(page, 'Teamzuordnung', 'NE4-001')).toBe('Team 07');
  await team('NE4-002').press('Control+d');
  await expect.poll(() => readValue(page, 'Teamzuordnung', 'NE4-002')).toBe('Team 07');
  await expect(team('NE4-002')).toHaveValue('Team 07');

  // A block from a spreadsheet fills cells down; a rule violation is reported and nothing wrong is saved.
  await paste(team('NE4-004'), 'Team 11\nTeam 12\n');
  await expect(page.locator('#status')).toContainText('2 Werte eingefügt');
  expect(await readValue(page, 'Teamzuordnung', 'NE4-005')).toBe('Team 12');
  await paste(page.getByLabel('Montage für NE4-009'), 'Erledigt\tIrgendwas\n');
  await expect(page.locator('#alert')).toContainText('Nicht eingefügt');
  await expect(page.locator('#alert')).toContainText('NE4-009');
  expect(await readValue(page, 'Montage', 'NE4-009')).toBe('Offen');

  // One value for the selection: each object is checked on its own.
  await page.getByLabel('NE4-001 zum Delegieren auswählen').check();
  await page.getByLabel('NE4-009 zum Delegieren auswählen').check();
  await button(page, 'Wert für Auswahl setzen (2) …').click();
  await page.getByLabel('Feld für alle ausgewählten Objekte').selectOption({ label: 'Montage' });
  await page.getByLabel('Neuer Wert').selectOption('Erledigt');
  await button(page, 'Für alle setzen').click();
  await expect(page.locator('#status')).toContainText('1 von 2 gesetzt');
  await expect(page.locator('#alert')).toContainText('NE4-009');
  await button(page, 'Wert für Auswahl setzen (2) …').click();
  await page.getByLabel('Feld für alle ausgewählten Objekte').selectOption({ label: 'Teamzuordnung' });
  await page.getByLabel('Neuer Wert').fill('Team 09');
  await button(page, 'Für alle setzen').click();
  await expect(page.locator('#status')).toContainText('2 von 2 gesetzt');
  expect(await readValue(page, 'Teamzuordnung', 'NE4-009')).toBe('Team 09');
  expect(errors).toEqual([]);
  await app.close();
});

test('Eingabelayout legt Standardansicht und Tabellenspalten fest; eigene Wahl und Rücksetzen', async () => {
  const { app, page, errors } = await launch();
  await demo(page, 'Demo A anlegen');
  await expect(page.locator('#title')).toHaveText('Objekte');
  await nav(page, 'Eingabelayout');
  await page.getByLabel('Standardansicht beim Öffnen von Objekten').selectOption('table');
  await expect(page.locator('#status')).toContainText('Tabellenlayout gespeichert');
  await page.getByLabel('Planung in der Tabelle anzeigen').uncheck();
  await expect(page.getByLabel('Planung in der Tabelle anzeigen')).not.toBeChecked();
  await expect(page.getByLabel('Planung Spalte nach links')).toBeDisabled();
  await page.getByLabel('Abnahme Spalte nach links').click();
  await expect(page.getByRole('region', { name: 'Tabellenspalten' }).getByRole('row').nth(2)).toContainText('Abnahme');

  await nav(page, 'Objekte');
  await expect(button(page, 'Tabelle')).toHaveAttribute('aria-pressed', 'true');
  const list = page.getByRole('region', { name: 'Objektliste' });
  await expect(list.getByRole('columnheader')).toHaveText(['Wahl', 'Objekt-ID', 'Name', 'Begehung', 'Abnahme', 'Montage', 'Fortschritt', 'Status']);
  // The user's own choice wins and is remembered; the default can be restored.
  await button(page, 'Formular').click();
  await page.reload();
  await page.getByRole('button', { name: 'Demo A – Einstieg öffnen' }).click();
  await expect(button(page, 'Formular')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('region', { name: 'Objektliste' }).locator('.cell')).toHaveCount(0);
  await button(page, 'Tabelle').click();
  await page.getByText('Filter und Spalten').click();
  await page.getByLabel('Spalte Planung anzeigen').check();
  await expect(page.getByRole('region', { name: 'Objektliste' }).getByRole('columnheader')).toContainText(['Planung']);
  await button(page, 'Standardspalten').click();
  await expect(page.getByRole('region', { name: 'Objektliste' }).getByRole('columnheader')).toHaveText(['Wahl', 'Objekt-ID', 'Name', 'Begehung', 'Abnahme', 'Montage', 'Fortschritt', 'Status']);
  await nav(page, 'Eingabelayout');
  await button(page, 'Tabellenlayout zurücksetzen').click();
  await expect(page.locator('#status')).toContainText('Tabellenlayout gespeichert');
  expect(errors).toEqual([]);
  await app.close();
});

test('Tabelle: axe und 200 % Zoom ohne Verstöße', async () => {
  const { app, page } = await launch();
  await demo(page, 'Demo B anlegen');
  await expect(page.locator('#title')).toHaveText('Objekte');
  await button(page, 'Tabelle').click();
  const result = await new AxeBuilder({ page }).setLegacyMode(true).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze();
  expect(result.violations.map((v) => v.id + ' ' + v.nodes[0].target)).toEqual([]);
  await app.evaluate(({ BrowserWindow }) => { const w = BrowserWindow.getAllWindows()[0]; w.setContentSize(1280, 800); w.webContents.setZoomFactor(2); });
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(1);
  await app.close();
});

test('Karten: Inhalt, Schnellaktion mit Regelprüfung, Sortieren, Auswahl und Details', async () => {
  const { app, page, errors } = await launch();
  await demo(page, 'Demo B anlegen');
  await expect(page.locator('#title')).toHaveText('Objekte');
  await button(page, 'Karten').click();
  await expect(button(page, 'Karten')).toHaveAttribute('aria-pressed', 'true');
  const cards = page.getByRole('region', { name: 'Objektliste' });
  await expect(cards.getByRole('article')).toHaveCount(50);
  const card = (id) => page.getByRole('article', { name: 'Objekt ' + id });

  // A card shows state, three fields and the next step; the quick action follows the rules.
  await expect(card('NE4-004')).toContainText('Lindenstraße');
  await expect(card('NE4-004')).toContainText('Nächster Schritt: Montage – gesperrt');
  await expect(card('NE4-004')).toContainText('Teamzuordnung muss ausgefüllt sein');
  await expect(card('NE4-004').getByRole('button', { name: /Montage/ })).toHaveCount(0);
  await expect(card('NE4-009')).toContainText('Nächster Schritt: GEE');
  // NE4-008: the next step is the planning, which can be started.
  await expect(card('NE4-008')).toContainText('Nächster Schritt: Planung');
  await card('NE4-008').getByRole('button', { name: 'Planung beginnen' }).click();
  await expect(page.locator('#status')).toContainText('Gespeichert');
  await expect(card('NE4-008')).toContainText('Planung – in Arbeit');
  await expect(card('NE4-008').getByRole('button', { name: 'Planung erledigt setzen' })).toBeVisible();
  const planung = await page.evaluate(async () => { const id = (await window.pt.overview()).projects[0].uuid; const { data } = await window.pt.open(id); return data.rows[7][data.headers.indexOf('Planung')]; });
  expect(planung).toBe('In Bearbeitung');

  // Sorting, selection for delegation and the details of an object.
  await page.getByLabel('Sortieren nach').selectOption({ label: 'Fortschritt' });
  const firstCard = () => cards.getByRole('article').first().getAttribute('aria-label');
  const ascending = await firstCard();
  await page.getByRole('button', { name: /Sortierrichtung/ }).click();
  expect(await firstCard()).not.toBe(ascending);
  await page.getByLabel('NE4-004 zum Delegieren auswählen').check();
  await expect(button(page, 'Ausgewählte delegieren (1) …')).toBeEnabled();
  await card('NE4-004').getByRole('button', { name: 'Details zu NE4-004 öffnen' }).click();
  await expect(page.getByRole('region', { name: 'Objektdetails' })).toContainText('Objekt-ID: NE4-004');

  expect(errors).toEqual([]);
  await app.close();
});

test('Kartenansicht erscheint bei schmalem Fenster von selbst; eigene Wahl und Eingabelayout haben Vorrang', async () => {
  const { app, page, errors } = await launch();
  await demo(page, 'Demo A anlegen');
  await expect(page.locator('#title')).toHaveText('Objekte');
  await expect(button(page, 'Formular')).toHaveAttribute('aria-pressed', 'true');
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setContentSize(640, 900));
  await expect(button(page, 'Karten')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('region', { name: 'Objektliste' }).getByRole('article')).toHaveCount(10);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(1);
  // The user's own choice wins over the window size.
  await button(page, 'Tabelle').click();
  await expect(page.getByRole('region', { name: 'Objektliste' }).getByRole('article')).toHaveCount(0);
  await button(page, 'Karten').click();
  // The input layout: which fields stand on the card, and no automatic switch.
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setContentSize(1200, 900));
  await nav(page, 'Eingabelayout');
  await page.getByLabel('Abnahme auf der Karte anzeigen').check();
  await expect(page.locator('#status')).toContainText('Tabellenlayout gespeichert');
  await page.getByLabel('Bei schmalem Fenster automatisch Karten verwenden').uncheck();
  await expect(page.getByLabel('Bei schmalem Fenster automatisch Karten verwenden')).not.toBeChecked();
  await nav(page, 'Objekte');
  await expect(page.getByRole('article', { name: 'Objekt A-001' }).locator('.facts')).toContainText('Abnahme');
  expect(errors).toEqual([]);
  await app.close();
});

test('Objektliste lässt sich einklappen wie die Eingabegruppen und bleibt eingeklappt', async () => {
  const { app, page, errors } = await launch();
  await demo(page, 'Demo B anlegen');
  await expect(page.locator('#title')).toHaveText('Objekte');
  const box = page.locator('#list-box');
  const summary = box.locator('> summary');
  await expect(summary).toContainText('Objektliste (50 von 50)');
  await expect(page.getByRole('region', { name: 'Objektliste' })).toBeVisible();
  await summary.click();
  await expect(page.getByRole('region', { name: 'Objektliste' })).toBeHidden();
  // Filtering keeps working and the summary tells the number, even folded.
  await page.getByLabel('Objekt suchen').fill('NE4-004');
  await expect(summary).toContainText('Objektliste (1 von 50)');
  // The state survives a change of view.
  await nav(page, 'Dashboard');
  await nav(page, 'Objekte');
  await expect(page.getByRole('region', { name: 'Objektliste' })).toBeHidden();
  await summary.press('Enter');
  await expect(page.getByRole('region', { name: 'Objektliste' })).toBeVisible();
  expect(errors).toEqual([]);
  await app.close();
});

test('Details: Feldliste getrennt von der Listenansicht; Prozessverlauf bleibt sichtbar und klappt zur Kurzleiste ein', async () => {
  const { app, page, errors } = await launch();
  await demo(page, 'Demo D anlegen');
  await expect(page.locator('#title')).toHaveText('Objekte');
  const details = page.getByRole('region', { name: 'Objektdetails' });
  // The details have their own view: the list view does not change it, and the other way round.
  await expect(details.getByRole('button', { name: 'Gruppen', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await button(page, 'Tabelle').click();
  await expect(details.getByRole('button', { name: 'Gruppen', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await button(page, 'Formular').click();
  await details.getByRole('button', { name: 'Feldliste', exact: true }).click();
  await expect(details.getByRole('button', { name: 'Feldliste', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await expect(button(page, 'Formular')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('region', { name: 'Objektliste' }).locator('.cell')).toHaveCount(0);

  // All fields of the object as rows; a value is saved through the same rules path.
  const fields = details.getByRole('region', { name: 'Felder des Objekts' });
  await expect(fields.getByRole('row').nth(1)).toContainText('Objekt & Standort');
  await fields.getByLabel('Team-Nr. für NE4-001').fill('Team 08');
  await fields.getByLabel('Team-Nr. für NE4-001').press('Enter');
  await expect(page.locator('#status')).toContainText('Gespeichert');
  await expect(fields.getByLabel('Team-Nr. für NE4-001')).toHaveValue('Team 08');
  // Enter moved on to the next row: the value is saved and the focus is kept in the list of fields.
  await expect(fields.locator('.cell:focus')).toHaveCount(1);

  // The process stays in view while scrolling: pinned to the top of the window.
  const diagram = details.locator('.flowpin');
  await expect(diagram.locator('.node')).toHaveCount(13);
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  await expect.poll(() => diagram.evaluate((e) => Math.round(e.getBoundingClientRect().top))).toBeLessThanOrEqual(2);
  await expect(diagram.locator('.flow')).toBeVisible();
  // Folded, a strip of all steps stays; a click jumps to the field.
  await diagram.locator('summary').click();
  await expect(diagram.locator('.flow')).toBeHidden();
  const strip = diagram.locator('.flowstrip');
  await expect(strip.getByRole('button')).toHaveCount(13);
  await expect(strip).toContainText('Rechnung erstellt');
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  await expect.poll(() => diagram.evaluate((e) => Math.round(e.getBoundingClientRect().top))).toBeLessThanOrEqual(2);
  await strip.getByRole('button', { name: /^Montagetermin/ }).click();
  await expect(fields.getByLabel('Montagetermin für NE4-001')).toBeFocused();
  // Unfold again; both views are remembered.
  await diagram.locator('summary').click();
  await expect(diagram.locator('.flow')).toBeVisible();
  expect(errors).toEqual([]);
  await app.close();
});

test('Eingabelayout: Standardansicht der Details; eigene Wahl hat Vorrang', async () => {
  const { app, page, errors } = await launch();
  await demo(page, 'Demo A anlegen');
  await expect(page.locator('#title')).toHaveText('Objekte');
  await nav(page, 'Eingabelayout');
  await page.getByLabel('Standardansicht der Details').selectOption('list');
  await expect(page.locator('#status')).toContainText('Tabellenlayout gespeichert');
  await nav(page, 'Objekte');
  const details = page.getByRole('region', { name: 'Objektdetails' });
  await expect(details.getByRole('button', { name: 'Feldliste', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await details.getByRole('button', { name: 'Gruppen', exact: true }).click();
  await page.reload();
  await page.getByRole('button', { name: 'Demo A – Einstieg öffnen' }).click();
  await expect(page.getByRole('region', { name: 'Objektdetails' }).getByRole('button', { name: 'Gruppen', exact: true })).toHaveAttribute('aria-pressed', 'true');
  expect(errors).toEqual([]);
  await app.close();
});

test('Details: axe mit Feldliste und eingeklapptem Prozessverlauf, hell und dunkel', async () => {
  const { app, page } = await launch();
  await demo(page, 'Demo B anlegen');
  await expect(page.locator('#title')).toHaveText('Objekte');
  const details = page.getByRole('region', { name: 'Objektdetails' });
  await details.getByRole('button', { name: 'Feldliste', exact: true }).click();
  await details.locator('.flowpin summary').click();
  for (const theme of ['light', 'dark']) {
    await page.evaluate((t) => (document.documentElement.dataset.theme = t), theme);
    const result = await new AxeBuilder({ page }).setLegacyMode(true).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze();
    expect(result.violations.map((v) => theme + ': ' + v.id + ' ' + v.nodes[0].target)).toEqual([]);
  }
  await app.close();
});

test('V2-Ansichten (Felddefinitionen, Struktur, Termine, Agil, Berichte, Portfolio): axe hell und dunkel, mit gefüllten Daten', async () => {
  test.setTimeout(90_000); // axe scans of several views in both themes; the Projects view got longer with the demo catalog, and the full run is parallel
  const { app, page, errors } = await launch();
  await demo(page, 'Demo B anlegen');
  await expect(page.locator('#title')).toHaveText('Objekte');
  // Fill every view with data, so that the scan sees tables, lists, forms and results and not only empty states.
  await page.evaluate(async () => {
    const uuid = (await window.pt.overview()).projects[0].uuid;
    const o = await window.pt.open(uuid);
    const ids = o.data.rows.map((r) => r[o.data.id]);
    await window.pt.setRelations(uuid, o.info.revision, {
      v: 1, blocks: [{ id: 'B1', name: 'Nord' }, { id: 'B2', name: 'Süd', parent: 'B1' }], blockOf: { [ids[0]]: 'B1', [ids[1]]: 'B2' },
      links: [{ from: ids[0], to: ids[1], type: 'EA', lag: 1 }],
      plan: { start: '2027-01-04', durationCol: null, dateCol: null, defaultDays: 2, workdays: [1, 2, 3, 4, 5], holidays: ['2027-01-06'] },
      agile: { sprints: [{ id: 'S1', goal: 'Start', start: '2027-01-04', end: '2027-01-15' }], sprintOf: { [ids[0]]: 'S1' }, board: { statusCol: 1, columns: [{ name: 'Offen', wip: 2 }, { name: 'Erledigt', done: true }] } },
      audiences: [{ id: 'A1', name: 'Management', sections: ['Kennzahlen', 'Risiken'], fields: [1] }],
      risks: [{ id: 'R1', risk: 'Lieferverzug', probability: 'Mittel', impact: 'Hoch', measure: 'Früh bestellen', owner: 'PL' }],
    });
  });
  // The open view still holds the old state: open the project again so that it reads the saved relations.
  await nav(page, 'Projekte');
  await page.getByRole('button', { name: /öffnen$/ }).first().click();
  await expect(page.locator('#title')).toHaveText('Objekte');
  const scan = async (label) => {
    const result = await new AxeBuilder({ page }).setLegacyMode(true).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze();
    expect(result.violations.map((v) => label + ': ' + v.id + ' ' + v.nodes[0].target), label).toEqual([]);
  };
  for (const theme of ['light', 'dark']) {
    await page.evaluate((t) => (document.documentElement.dataset.theme = t), theme);
    for (const view of ['Felddefinitionen', 'Struktur', 'Termine', 'Agil', 'Berichte', 'Delegationen', 'Portfolio']) {
      await nav(page, view);
      await expect(page.locator('#title')).toHaveText(view);
      if (view === 'Struktur') await expect(page.getByLabel('Name von Themenblock 1', { exact: true })).toHaveValue('Nord');
      if (view === 'Berichte') await expect(page.getByText('Profil: Management')).toBeVisible();
      await scan(theme + ' ' + view);
    }
  }
  expect(errors).toEqual([]);
  await app.close();
});

test('Felddefinitionen: Zahlenfeld prüft Eingaben in der Tabelle', async () => {
  const { app, page } = await launch();
  await demo(page, 'Demo B anlegen');
  await nav(page, 'Felddefinitionen');
  await page.getByLabel('Typ für Wohneinheiten').selectOption('Zahl');
  await button(page, 'Felddefinitionen speichern').click();
  await expect(page.locator('#status')).toContainText(/gespeichert/i);
  await nav(page, 'Objekte');
  await button(page, 'Tabelle').click();
  const cell = page.getByLabel(/^Wohneinheiten für /).first();
  await expect(cell).toHaveAttribute('type', 'number');
  // a number box gives "1.234"; it is a decimal number, not one thousand
  await cell.fill('1.234');
  await cell.press('Enter');
  await expect(page.locator('#status')).toContainText('Gespeichert');
  const stored = await page.evaluate(async () => { const id = (await window.pt.overview()).projects[0].uuid; const d = (await window.pt.open(id)).data; return d.rows[0][d.headers.indexOf('Wohneinheiten')]; });
  expect(stored).toBe('1.234');
  const refused = await page.evaluate(async () => { const id = (await window.pt.overview()).projects[0].uuid; const d = (await window.pt.open(id)).data; return window.pt.setValue(id, 0, d.headers.indexOf('Wohneinheiten'), 'abc').then(() => '', (e) => e.message); });
  expect(refused).toContain('Keine Zahl');
  await app.close();
});

test('Mastervorlage: exportieren und als neues Projekt importieren', async () => {
  const { app, page, paths, errors } = await launch({ save_master: 'master.xlsx' });
  await demo(page, 'Demo B anlegen');
  // Wait until the project is open: "Sicherungen" can be clicked without one and would then have no export button.
  await expect(page.locator('#title')).toHaveText('Objekte');
  await nav(page, 'Sicherungen');
  // The native confirm() of the privacy notice is answered in the page: Playwright sometimes misses the dialog event of an Electron window and the click then hangs.
  await page.evaluate(() => { window.confirm = () => true; });
  await button(page, 'Mastervorlage exportieren …').click();
  await expect(page.locator('#status')).toContainText('Exportiert');
  expect(fs.statSync(paths.save_master).size).toBeGreaterThan(1000);

  await nav(page, 'Projekte');
  await button(page, 'Mastervorlage importieren …').click();
  await page.getByLabel('Mastervorlage (.xlsx)').setInputFiles(paths.save_master);
  await expect(page.locator('#title')).toHaveText('Objekte');
  await expect(page.locator('#status')).toContainText('Mastervorlage importiert');
  // Native Excel cells (numbers, dates) come back as exactly the same values.
  const same = await page.evaluate(async () => {
    const list = (await window.pt.overview()).projects;
    const [x, y] = await Promise.all(list.slice(0, 2).map((p) => window.pt.open(p.uuid)));
    return JSON.stringify(x.data.rows) === JSON.stringify(y.data.rows) && x.data.rows.length > 0;
  });
  expect(same).toBe(true);
  await nav(page, 'Felddefinitionen');
  await expect(page.getByLabel('Typ für Wohneinheiten')).toHaveValue('Zahl');
  expect(errors).toEqual([]);
  await app.close();
});

test('Mastervorlage importieren: Profile mit unbekanntem Geltungsbereich werden nach dem Import genannt', async () => {
  const { app, page, errors, dir } = await launch();
  await demo(page, 'Demo B anlegen');
  await expect(page.locator('#title')).toHaveText('Objekte');
  const opened = await page.evaluate(async () => { const uuid = (await window.pt.overview()).projects[0].uuid; return { uuid, ...(await window.pt.open(uuid)) }; });
  const url = (f) => require('node:url').pathToFileURL(path.join(root, 'dist', f)).href;
  const { masterSheets } = await import(url('domain/v2/master.js'));
  const { workbook } = await import(url('service/xlsx.js'));
  const sheets = masterSheets(opened.data, { id: opened.uuid, name: 'Mit Profilen', revision: 1 });
  sheets['Adressaten'] = [['Profil', 'Ansichten', 'Scope', 'ID'], ['Backend', 'Kennzahlen', 'Backend-Team', 'A1'], ['Management', 'Kennzahlen', 'Projekt', 'A2']];
  const file = path.join(dir, 'mit-profilen.xlsx');
  fs.writeFileSync(file, workbook(Object.entries(sheets).map(([name, rows]) => ({ name, rows }))));
  await nav(page, 'Projekte');
  await button(page, 'Mastervorlage importieren …').click();
  await page.getByLabel('Mastervorlage (.xlsx)').setInputFiles(file);
  await expect(page.locator('#title')).toHaveText('Objekte');
  await expect(page.locator('#status')).toContainText('nicht übernommen');
  await expect(page.locator('#status')).toContainText('Backend');
  await expect(page.locator('#status')).not.toContainText('Management');
  const kept = await page.evaluate(async () => { const o = await window.pt.open((await window.pt.overview()).projects.find((p) => p.name === 'Mit Profilen').uuid); return (o.data.rel?.audiences ?? []).map((a) => a.id + ':' + a.name); });
  expect(kept).toEqual(['A2:Management']);
  expect(errors).toEqual([]);
  await app.close();
});

test('Automatische Master-Excel-Datei: Ordner wählen, Datei entsteht, Änderung wird nachgezogen, Status sichtbar', async () => {
  const { app, page, errors, paths } = await launch({ masterRoot: 'master-ordner' });
  await demo(page, 'Demo B anlegen');
  await expect(page.locator('#title')).toHaveText('Objekte');
  await nav(page, 'Einstellungen');
  await expect(page.getByText('Nicht eingerichtet').first()).toBeVisible();
  await button(page, 'Master-Ordner wählen …').click();
  await expect(page.locator('#master-export')).toContainText(paths.masterRoot);
  await nav(page, 'Projekte');
  const line = page.getByText(/^Master-Excel: Excel-Datei aktuell/);
  await expect(line).toBeVisible();
  await expect(line).toContainText('.master.xlsx');
  const [name] = fs.readdirSync(paths.masterRoot);
  expect(name).toMatch(/\.master\.xlsx$/);
  expect(fs.statSync(path.join(paths.masterRoot, name)).size).toBeGreaterThan(2000);
  // a change makes the file stale; the manual button brings it up to date at once
  await page.evaluate(async () => { const id = (await window.pt.overview()).projects[0].uuid; await window.pt.setValue(id, 0, 2, 'Geändert im Test'); });
  await nav(page, 'Objekte');
  await nav(page, 'Projekte');
  await page.getByRole('button', { name: /^Master-Excel jetzt aktualisieren/ }).click();
  await expect(page.locator('#status')).toContainText('Master-Excel geschrieben');
  expect(fs.readFileSync(path.join(paths.masterRoot, name)).toString('utf8')).toContain('Geändert im Test');
  expect(fs.readdirSync(paths.masterRoot)).toEqual([name]);
  expect(errors).toEqual([]);
  await app.close();
});

test('Delegation mit reservierten Nummern: reservieren, neues Objekt aus der Rückgabe übernehmen', async () => {
  const { app, page, errors, dir, paths } = await launch({ save_delegation: 'd.xlsx' });
  await demo(page, 'Demo B anlegen');
  await expect(page.locator('#title')).toHaveText('Objekte');
  const uuid = await page.evaluate(async () => (await window.pt.overview()).projects[0].uuid);
  await page.getByLabel('NE4-001 zum Delegieren auswählen').check();
  await button(page, 'Ausgewählte delegieren (1) …').click();
  // Only the street is handed out for input: a new object has to satisfy every mandatory field it is given.
  for (const box of await page.locator('#delegation-title ~ .grid select:not([disabled]):not([aria-label])').all()) await box.selectOption('read');
  await page.getByLabel(/^Straße \(/).selectOption('write');
  await page.getByLabel('Neue Objekte: Nummern reservieren (Anzahl, 0 = keine)').fill('3');
  await page.getByLabel('Name der Delegation (für die Reservierung)').fill('Team Nord');
  await button(page, 'Excel zum Delegieren speichern …').click();
  await expect(page.locator('#status')).toContainText('Delegationsdatei gespeichert');
  expect(fs.readFileSync(paths.save_delegation).toString('utf8')).toContain('NE4-051');

  const issued = await page.evaluate(async (id) => (await window.pt.open(id)).data.issued.at(-1), uuid);
  const { workbook } = await import(require('node:url').pathToFileURL(path.join(root, 'dist/service/xlsx.js')).href);
  const file = path.join(dir, 'zurueck.xlsx');
  fs.writeFileSync(file, workbook([
    { name: 'Erfassung', rows: [['Objekt-ID', ...issued.columns], ['NE4-051', ...issued.columns.map((n) => (n === 'Straße' ? 'Neue Straße' : ''))]] },
    { name: '_Ursprung', rows: [['ProzessTracking-Delegation', '1', issued.id], ['Projekt', uuid, 'Team Nord', 'objekt'], ['Felder', ...issued.columns]] },
  ]));
  await button(page, 'Delegation zurücklesen …').click();
  await page.getByLabel('Delegationsdatei (.xlsx)').setInputFiles(file);
  await expect(page.getByLabel('NE4-051 (neues Objekt) übernehmen')).toBeChecked();
  await button(page, 'Angehakte Änderungen übernehmen …').click();
  await expect(page.locator('#status')).toContainText('1 Änderung(en) übernommen');
  const rows = await page.evaluate(async (id) => (await window.pt.open(id)).data.rows, uuid);
  expect(rows.length).toBe(51);
  expect(rows[50][1]).toBe('Neue Straße');
  expect(errors).toEqual([]);
  await app.close();
});

test('Struktur: Themenblöcke verschachteln, Objekte zuordnen, Abhängigkeit speichern, Zyklus abgelehnt', async () => {
  const { app, page, errors } = await launch();
  await demo(page, 'Demo B anlegen');
  await nav(page, 'Struktur');
  for (const name of ['Straße 1', 'Montage']) {
    await page.getByLabel('Name des neuen Themenblocks').fill(name);
    await button(page, '+ Themenblock').click();
  }
  await page.getByLabel('Obergruppe von Themenblock 2').selectOption({ index: 1 });
  await expect(page.getByLabel('Name von Themenblock 1.1')).toHaveValue('Montage');
  await page.getByLabel('Themenblock für NE4-001').selectOption({ index: 2 });

  await page.getByLabel('Vorgänger-Objekt').selectOption('NE4-001');
  await page.getByLabel('Nachfolger-Objekt').selectOption('NE4-002');
  await button(page, '+ Abhängigkeit').click();
  await expect(page.getByRole('region', { name: 'Abhängigkeiten' })).toContainText('NE4-002');
  await page.getByLabel('Vorgänger-Objekt').selectOption('NE4-002');
  await page.getByLabel('Nachfolger-Objekt').selectOption('NE4-001');
  await button(page, '+ Abhängigkeit').click();
  await expect(page.locator('#alert')).toContainText('Zyklus');

  await button(page, 'Struktur speichern').click();
  await expect(page.locator('#status')).toContainText('Struktur gespeichert');
  const rel = await page.evaluate(async () => { const p = (await window.pt.overview()).projects[0]; return (await window.pt.open(p.uuid)).data.rel; });
  expect(rel.links).toEqual([{ from: 'NE4-001', to: 'NE4-002', type: 'EA', lag: 0 }]);
  expect(rel.blocks.map((b) => b.name)).toEqual(['Straße 1', 'Montage']);
  expect(rel.blockOf['NE4-001']).toBe(rel.blocks[1].id);
  expect(errors).toEqual([]);
  await app.close();
});

test('Termine: Planung speichern, Abhängigkeit verschiebt den Nachfolger, kritischer Pfad', async () => {
  const { app, page, errors } = await launch();
  await demo(page, 'Demo B anlegen');
  await nav(page, 'Struktur');
  await page.getByLabel('Vorgänger-Objekt').selectOption('NE4-001');
  await page.getByLabel('Nachfolger-Objekt').selectOption('NE4-002');
  await button(page, '+ Abhängigkeit').click();
  await button(page, 'Struktur speichern').click();
  await expect(page.locator('#status')).toContainText('Struktur gespeichert');

  await nav(page, 'Termine');
  await page.getByLabel('Projektstart').fill('2027-01-04');
  await page.getByLabel('Standarddauer (Arbeitstage)').fill('3');
  await page.getByLabel('Feiertage').fill('2027-01-06');
  await button(page, 'Terminplan speichern').click();
  await expect(page.locator('#status')).toContainText('Terminplan gespeichert');
  const result = page.getByRole('region', { name: 'Terminplan der Objekte' });
  const row = (id) => result.locator('tr', { hasText: id }).first();
  // Dauer 3 Arbeitstage: NE4-001 am 04., 05. und 07.01. (Mi 06.01. ist Feiertag), NE4-002 beginnt am 08.01.
  await expect(row('NE4-001')).toContainText('04.01.2027');
  await expect(row('NE4-001')).toContainText('07.01.2027');
  await expect(row('NE4-002')).toContainText('08.01.2027');
  await expect(page.getByRole('status').filter({ hasText: 'Projektende' })).toBeVisible();
  await page.getByLabel('Stichtag').fill('2027-01-11');
  await button(page, 'Ist-Termine hinzufügen').click();
  await page.getByLabel('Ist-Termine: Objekt 1').selectOption('NE4-001');
  await page.getByLabel('Ist-Termine: Ist-Start 1').fill('2027-01-07');
  await page.getByLabel('Ist-Termine: Restdauer (AT) 1').fill('2');
  await button(page, 'Ist-Termine speichern').click();
  await expect(page.locator('#status')).toContainText('Ist-Termine gespeichert');
  const forecast = page.getByRole('region', { name: 'Prognose je Objekt' }).locator('tr', { hasText: 'NE4-001' });
  await expect(forecast).toContainText('läuft');
  await expect(forecast).toContainText('12.01.2027');
  await button(page, 'Meilensteine pflegen hinzufügen').click();
  await page.getByLabel('Meilensteine pflegen: Name 1').fill('Übergabe');
  await page.getByLabel('Meilensteine pflegen: Objekte 1').fill('NE4-001; NE4-002');
  await button(page, 'Meilensteine pflegen speichern').click();
  await expect(page.getByRole('region', { name: 'Meilensteinstatus' })).toContainText('NE4-002 nicht abgeschlossen');
  expect(errors).toEqual([]);
  await app.close();
});

test('Agil: Board einrichten, WIP-Limit blockiert das Verschieben, Sprint anlegen und zuordnen', async () => {
  const { app, page, errors } = await launch();
  await demo(page, 'Demo B anlegen');
  await nav(page, 'Agil');
  await page.getByLabel('Statusspalte des Boards').selectOption({ label: 'Montage' });
  const names = await page.getByLabel(/^Name der Spalte/).evaluateAll((els) => els.map((e) => e.value));
  const work = names.indexOf('In Bearbeitung') + 1;
  expect(work).toBeGreaterThan(0);
  await page.getByLabel('WIP-Limit der Spalte ' + work).fill('1');
  await page.getByLabel(new RegExp('^Spalte ' + (names.indexOf('Erledigt') + 1) + ' gilt als fertig')).check();
  await button(page, '+ Sprint').click();
  await page.getByLabel('Sprint für NE4-001').selectOption('S1');
  await button(page, 'Agil-Einstellungen speichern').click();
  await expect(page.locator('#status')).toContainText('Agil-Einstellungen gespeichert');

  const lane = (name) => page.getByRole('region', { name: 'Spalte ' + name, exact: true });
  await expect(lane('In Bearbeitung')).toContainText('Limit überschritten');
  const card = lane('Offen').getByLabel(/^Karte .* verschieben nach$/).first();
  await card.selectOption('In Bearbeitung');
  await expect(page.locator('#alert')).toContainText('WIP-Limit');
  const done = await lane('Erledigt').getByLabel(/^Karte .* verschieben nach$/).count();
  expect(done).toBeGreaterThan(0);
  await expect(page.getByRole('region', { name: 'Sprint-Übersicht' })).toContainText('S1');
  expect(errors).toEqual([]);
  await app.close();
});

test('Berichte und Portfolio: Profil mit Risiko speichern, Bericht und Portfolio als Excel schreiben', async () => {
  const { app, page, paths, errors } = await launch({ save_report: 'bericht.xlsx', save_portfolio: 'portfolio.xlsx' });
  await demo(page, 'Demo B anlegen');
  await nav(page, 'Berichte');
  await page.evaluate(() => { window.confirm = () => true; });
  await button(page, '+ Profil').click();
  await page.getByLabel('Name von Profil 1').fill('Management');
  await page.getByLabel('Risiken für Profil 1').check();
  await page.getByLabel('Straße für Profil 1').check();
  await button(page, '+ Risiko').click();
  await page.getByLabel('Risiko R1').fill('Lieferverzug Glasfaser');
  await page.getByLabel('Wahrscheinlichkeit von R1').selectOption('Hoch');
  await page.getByLabel('Auswirkung von R1').selectOption('Hoch');
  await expect(page.getByText('Stufe hoch')).toBeVisible();
  await button(page, 'Berichtseinstellungen speichern').click();
  await expect(page.locator('#status')).toContainText('Berichtseinstellungen gespeichert');
  await button(page, 'Bericht als Excel speichern für Management').click();
  await expect(page.locator('#status')).toContainText('Bericht gespeichert');
  const report = fs.readFileSync(paths.save_report).toString('utf8');
  expect(report).toContain('Lieferverzug Glasfaser');
  expect(report).toContain('Management');
  expect(report).not.toContain('Teamzuordnung');

  await nav(page, 'Portfolio');
  await expect(page.getByRole('region', { name: 'Portfolio der Projekte' })).toContainText('Demo B');
  await expect(page.getByRole('region', { name: 'Portfolio der Projekte' })).toContainText('1'); // one high risk
  await button(page, 'Portfolio als Excel speichern …').click();
  await expect(page.locator('#status')).toContainText('Portfolio gespeichert');
  expect(fs.readFileSync(paths.save_portfolio).toString('utf8')).toContain('Demo B');
  expect(errors).toEqual([]);
  await app.close();
});

test('Menü „Hilfe & Anleitung“ öffnet die Hilfe (nicht eine andere Ansicht)', async () => {
  const { app, page } = await launch();
  await nav(page, 'Einstellungen'); // the page is certainly ready to receive menu commands
  await menu(app, 'Hilfe & Anleitung');
  await expect(page.locator('#title')).toHaveText('Hilfe & Anleitung');
  await app.close();
});

test('Navigation in fünf Gruppen; Katalog, Historie und Einstellungen: axe hell und dunkel', async () => {
  test.setTimeout(90_000); // axe scans of several views in both themes; the Projects view got longer with the demo catalog, and the full run is parallel
  const { app, page, errors } = await launch();
  await expect(page.locator('#nav .nav-title')).toHaveCount(5);
  const groups = await page.locator('#nav .nav-title').allTextContents();
  expect(groups).toEqual(['Übersicht', 'Projektarbeit', 'Steuerung', 'Konfiguration', 'System']);
  const order = await page.locator('#nav button').allTextContents();
  expect(order.map((x) => x.trim())).toEqual(['Projekte', 'Beispiele & Vorlagen', 'Dashboard', 'Portfolio', 'Objekte', 'Struktur', 'Termine', 'Agil', 'Berichte', 'Ressourcen', 'Delegationen', 'Prozessvorlage', 'Eingabelayout', 'Felddefinitionen', 'Assistent', 'Sicherungen', 'Einstellungen', 'Hilfe & Anleitung']);
  await nav(page, 'Beispiele & Vorlagen');
  await page.getByRole('button', { name: 'Als Demo anlegen: IT-Demo 05 – ITSM/ITIL-Verbesserung (Kanban)' }).click();
  await expect(page.locator('#title')).toHaveText('Objekte');
  await page.evaluate(async () => { const id = (await window.pt.overview()).projects[0].uuid; await window.pt.setValue(id, 0, 1, 'Geändert für die Historie'); });
  const scan = async (label) => {
    const result = await new AxeBuilder({ page }).setLegacyMode(true).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze();
    expect(result.violations.map((v) => label + ': ' + v.id + ' ' + v.nodes[0].target), label).toEqual([]);
  };
  for (const theme of ['light', 'dark']) {
    await page.evaluate((t) => (document.documentElement.dataset.theme = t), theme);
    for (const view of ['Projekte', 'Sicherungen', 'Einstellungen', 'Felddefinitionen']) { await nav(page, view); await expect(page.locator('#title')).toHaveText(view); await scan(theme + ' ' + view); }
  }
  await nav(page, 'Sicherungen');
  await expect(page.locator('#history')).toContainText('Wert geändert');
  await expect(page.locator('#history')).toContainText('Geändert für die Historie');
  expect(errors).toEqual([]);
  await app.close();
});

test('Demo-Katalog: filtern, anlegen, Anleitung, zurücksetzen, Beispieldateien speichern', async () => {
  const { app, page, errors, paths } = await launch({ demoFiles: 'beispiele' });
  fs.mkdirSync(paths.demoFiles);
  await nav(page, 'Beispiele & Vorlagen');
  await expect(page.locator('#catalog-list section')).toHaveCount(12);
  await page.getByLabel('Branche filtern').selectOption('Bau');
  await expect(page.locator('#catalog-list section')).toHaveCount(1);
  await expect(page.locator('#catalog-list')).toContainText('Bauprojekt Verwaltungsgebäude');
  await page.getByLabel('Branche filtern').selectOption('');
  await page.getByLabel('Methode filtern').selectOption('Kanban');
  await expect(page.locator('#catalog-list section')).toHaveCount(1);
  const guide = page.locator('#catalog-list ol');
  await expect(guide).toBeHidden();
  await page.getByRole('button', { name: /^Anleitung ein- oder ausblenden: IT-Demo 05/ }).click();
  await expect(guide).toBeVisible();
  await page.getByRole('button', { name: /^Beispieldateien speichern: IT-Demo 05/ }).click();
  await expect(page.locator('#status')).toContainText('4 Dateien gespeichert');
  expect(fs.readdirSync(paths.demoFiles).sort()).toEqual(['it05-bericht.xlsx', 'it05-delegation.xlsx', 'it05-leere-vorlage.xlsx', 'it05-master.xlsx']);
  // saving again must not overwrite
  await page.getByRole('button', { name: /^Beispieldateien speichern: IT-Demo 05/ }).click();
  await expect(page.locator('#alert')).toContainText('nichts überschrieben');
  await page.getByRole('button', { name: /^Als Demo anlegen: IT-Demo 05/ }).click();
  await expect(page.locator('#title')).toHaveText('Objekte');
  const info = await page.evaluate(async () => { const o = await window.pt.open((await window.pt.overview()).projects[0].uuid); return { rows: o.data.rows.length, lists: o.data.defs.lists.length, sprints: o.data.rel.agile.sprints.length }; });
  expect(info).toEqual({ rows: 45, lists: 3, sprints: 4 });
  await nav(page, 'Projekte');
  await page.getByRole('button', { name: 'Demo zurücksetzen …' }).click();
  await expect(page.locator('#status')).toContainText('Zurückgesetzt');
  expect(errors).toEqual([]);
  await app.close();
});

test('Excel-Version, Stammdaten-Art und Merge externer Master-Änderungen in der Oberfläche', async () => {
  const { app, page, errors, dir, paths } = await launch({ masterRoot: 'master-ordner' });
  await demo(page, 'Demo B anlegen');
  await expect(page.locator('#title')).toHaveText('Objekte');
  // Excel version: persisted, default compatible
  await nav(page, 'Einstellungen');
  const profile = page.getByLabel('Excel-Version der erzeugten Dateien');
  await expect(profile).toHaveValue('kompatibel');
  await profile.selectOption('excel365');
  await nav(page, 'Projekte');
  await nav(page, 'Einstellungen');
  await expect(page.getByLabel('Excel-Version der erzeugten Dateien')).toHaveValue('excel365');
  await page.getByLabel('Excel-Version der erzeugten Dateien').selectOption('kompatibel');
  // master export, then an externally edited copy of the file
  await button(page, 'Master-Ordner wählen …').click();
  await expect(page.locator('#master-export')).toContainText(paths.masterRoot);
  await nav(page, 'Projekte');
  await expect(page.getByText(/^Master-Excel: Excel-Datei aktuell/)).toBeVisible();
  const edited = path.join(dir, 'extern.xlsx');
  const written = await page.evaluate(async () => {
    const uuid = (await window.pt.overview()).projects[0].uuid;
    const o = await window.pt.open(uuid);
    return { uuid, headers: o.data.headers, rows: o.data.rows, name: o.info.name, revision: o.info.revision };
  });
  const { masterSheets } = await import(path.join(root, 'dist/domain/v2/master.js'));
  const { workbook } = await import(path.join(root, 'dist/service/xlsx.js'));
  const data = await page.evaluate(async (uuid) => (await window.pt.open(uuid)).data, written.uuid);
  const sheets = masterSheets(data, { id: written.uuid, name: written.name, revision: written.revision }, []);
  sheets['Arbeitspakete'][1][1] = 'Extern in Excel geändert';
  fs.writeFileSync(edited, workbook(Object.entries(sheets).map(([name, rows]) => ({ name, rows }))));
  await page.getByRole('button', { name: /^Externe Änderungen prüfen:/ }).click();
  await page.locator('#catalog ~ * input[type=file], section[aria-label="Externe Änderungen prüfen"] input[type=file]').first().setInputFiles(edited);
  const table = page.getByRole('region', { name: 'Änderungen aus der Master-Datei' });
  await expect(table).toContainText('Extern in Excel geändert');
  await expect(table).toContainText('übernehmbar');
  await page.getByRole('button', { name: 'Angehakte Änderungen übernehmen …' }).click();
  await expect(page.locator('#status')).toContainText('1 Änderung(en) übernommen');
  const value = await page.evaluate(async (uuid) => (await window.pt.open(uuid)).data.rows[0][1], written.uuid);
  expect(value).toBe('Extern in Excel geändert');
  // the history knows where the value came from
  await nav(page, 'Sicherungen');
  await expect(page.locator('#history')).toContainText('Master-Excel übernommen');
  // master data kind in the field designer
  await nav(page, 'Felddefinitionen');
  const kinds = page.getByLabel(/^Art der Stammdaten von /);
  if (await kinds.count()) { await kinds.first().selectOption('Team'); await button(page, 'Felddefinitionen speichern').click(); await expect(page.locator('#status')).toContainText('gespeichert'); }
  expect(errors).toEqual([]);
  await app.close();
});

test('Felddefinitionen: Typ Datum ändert das Eingabefeld und wandelt lesbare Werte um', async () => {
  const { app, page, errors } = await launch();
  await demo(page, 'Demo B anlegen');
  await button(page, 'Tabelle').click();
  const cell = page.locator('input[data-row="0"][data-col="1"]');
  const name = (await cell.getAttribute('aria-label')).split(' für ')[0];
  await cell.fill('15.03.2027');
  await cell.press('Enter');
  await expect(page.locator('#status')).toContainText('Gespeichert');
  await nav(page, 'Felddefinitionen');
  await page.getByLabel('Typ für ' + name).selectOption('Datum');
  await button(page, 'Felddefinitionen speichern').click();
  await expect(page.locator('#status')).toContainText('Felddefinitionen gespeichert');
  await nav(page, 'Objekte');
  await button(page, 'Tabelle').click();
  await expect(cell).toHaveValue('15.03.2027');
  // the other rows hold street names: they stay visible as text
  await expect(page.locator('input[data-row="1"][data-col="1"]')).toHaveAttribute('type', 'text');
  await expect(cell).toHaveAttribute('placeholder', 'TT.MM.JJJJ');
  await button(page, 'Formular').click();
  await expect(page.locator('#field-1')).toHaveAttribute('placeholder', 'TT.MM.JJJJ');
  expect(errors).toEqual([]);
  await app.close();
});
