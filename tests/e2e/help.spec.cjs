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
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  page.on('dialog', (d) => d.accept());
  await expect(page.locator('#title')).toHaveText('Projekte');
  return { dir, app, page, errors, paths: resolved };
}
const nav = (page, name) => page.getByRole('navigation', { name: 'Hauptnavigation' }).getByRole('button', { name }).click();
const button = (page, name) => page.getByRole('button', { name, exact: true });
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
  expect(pictures).toBe(18);
  for (const name of ['Eigene Erklärungen je Projekt', 'Objekte delegieren', 'Abhängigkeiten verstehen']) expect(names).toContain(name);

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
  await button(page, 'Demo B anlegen').click();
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
  await button(page, 'Demo A anlegen').click();
  await expect(page.locator('#current')).toContainText('Demo A');
  await nav(page, 'Projekte');
  await button(page, 'Demo B anlegen').click();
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

  await nav(page, 'Projekte');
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

test('Einführung: neun Schritte, überspringen, abbrechen, erneut starten, eigene Projekte unverändert', async () => {
  const { app, page, errors } = await launch();
  await page.getByLabel('Projektname').fill('Produktiv');
  await button(page, 'NE4-Demo anlegen').click();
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
  await page.getByRole('button', { name: 'Produktiv öffnen' }).click();
  await expect(page.getByLabel('Ort', { exact: true })).toHaveValue('Echtort');
  expect(errors).toEqual([]);
  await app.close();
});

test('früherer Sicherungsordner: sichtbar, wiederherstellbar, gelöschtes Projekt endgültig entfernbar', async () => {
  const { app, page, errors, paths } = await launch({ backupRoot: 'neu' });
  await button(page, 'NE4-Demo anlegen').click();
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
  await button(page, 'NE4-Demo anlegen').click();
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
  await button(page, 'NE4-Demo anlegen').click();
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

test('ausgefüllte Delegationsdatei zurücklesen: Vorschau, Konflikt nicht angehakt, Übernahme', async () => {
  const { app, page, errors, dir } = await launch();
  await button(page, 'NE4-Demo anlegen').click();
  await expect(page.locator('#title')).toHaveText('Objekte');
  const uuid = await page.evaluate(async () => (await window.pt.overview()).projects[0].uuid);
  const { workbook } = await import(require('node:url').pathToFileURL(path.join(root, 'dist/service/xlsx.js')).href);
  const file = path.join(dir, 'zurueck.xlsx');
  fs.writeFileSync(file, workbook([
    { name: 'Erfassung', rows: [['Objekt-ID', 'Freigabe', 'Ort'], ['NE4-002', 'Erledigt', 'Aus der Datei']] },
    { name: '_Ursprung', rows: [['ProzessTracking-Delegation', '1'], ['Projekt', uuid], ['Felder', 'Freigabe', 'Ort'], ['NE4-002', 'Offen', 'Anderer Ausgangswert']] },
  ]));
  await button(page, 'Delegation zurücklesen …').click();
  await page.getByLabel('Delegationsdatei (.xlsx)').setInputFiles(file);
  await expect(page.getByLabel('NE4-002 Freigabe übernehmen')).toBeChecked();
  await expect(page.getByLabel('NE4-002 Ort übernehmen')).not.toBeChecked();
  await expect(page.getByRole('region', { name: 'Änderungen aus der Delegation' })).toContainText('Konflikt');
  await button(page, 'Angehakte Änderungen übernehmen …').click();
  await expect(page.locator('#status')).toContainText('1 Änderung(en) übernommen');
  const row = await page.evaluate(async (id) => (await window.pt.open(id)).data.rows[1], uuid);
  expect([row[3], row[2]]).toEqual(['Erledigt', 'Musterstadt']);
  expect(errors).toEqual([]);
  await app.close();
});

test('Eingabegruppen einklappen und Hilfetexte direkt aus Objekten und Delegation erreichen', async () => {
  const { app, page, errors } = await launch();
  await button(page, 'Demo B anlegen').click();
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
  await button(page, 'Demo B anlegen').click();
  await expect(page.locator('#title')).toHaveText('Objekte');
  await page.getByRole('region', { name: 'Objektliste' }).getByRole('button', { name: 'NE4-004' }).click();
  const flowBox = page.locator('details.group', { hasText: 'Prozessverlauf dieses Objekts' });
  await expect(flowBox.locator('.node')).toHaveCount(9);
  await expect(flowBox.locator('.node.blocked')).toHaveCount(4);
  await expect(flowBox.locator('.node.done')).toHaveCount(4);
  await expect(flowBox.getByRole('img')).toBeVisible();
  await expect(page.getByText('Braucht: Planung (erledigt)', { exact: false }).first()).toBeVisible();
  await expect(page.getByText('Danach: Fotodokumentation · Abnahme', { exact: false })).toBeVisible();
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
