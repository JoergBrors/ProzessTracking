// Delegation of new objects through the real Excel file, and deleting, trash and restore in the running application.
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { test, expect, _electron } = require('@playwright/test');

const root = path.resolve(__dirname, '../..');

/** The parts of a workbook written by the app (a zip without compression). */
function parts(file) {
  const out = {};
  for (let at = 0; file.readUInt32LE(at) === 0x04034b50;) {
    const size = file.readUInt32LE(at + 18), name = file.readUInt16LE(at + 26), extra = file.readUInt16LE(at + 28);
    const start = at + 30 + name + extra;
    out[file.toString('utf8', at + 30, at + 30 + name)] = file.subarray(start, start + size);
    at = start + size;
  }
  return out;
}

test('neue Objekte per Excel erfassen, wiederholt einlesen, löschen, Papierkorb, wiederherstellen', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pt-e2e-'));
  const handout = path.join(dir, 'erfassung.xlsx'), filled = path.join(dir, 'zurueck.xlsx');
  const env = { ...process.env, PT_DATA_DIR: path.join(dir, 'data'), PT_TEST_PATHS: JSON.stringify({ save_delegation: handout }) };
  delete env.ELECTRON_RUN_AS_NODE;
  const app = await _electron.launch({ args: [root], env });
  const page = await app.firstWindow();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('dialog', (d) => d.accept());
  await page.evaluate(() => localStorage.setItem('pt.simple', '0'));
  await page.reload();
  await page.getByRole('navigation').getByRole('button', { name: 'Beispiele & Vorlagen' }).click();
  await page.getByRole('button', { name: 'Demo A anlegen' }).click();
  await expect(page.locator('#title')).toHaveText('Objekte');
  const project = () => page.evaluate(async () => {
    const [p] = (await window.pt.overview()).projects;
    const { data } = await window.pt.open(p.uuid);
    return { ids: data.rows.map((r) => r[data.id]) };
  });
  const before = (await project()).ids.length;

  await page.getByRole('button', { name: 'Neue Objekte erfassen lassen …' }).click();
  await page.getByLabel('Neue Objekte: vorbereitete leere Zeilen (Anzahl)').fill('2');
  // saving the field choice as a profile (Electron has no prompt()), the form stays open
  await page.getByLabel('Profilname').fill('Team Nord');
  await page.getByRole('button', { name: 'Feldauswahl als Profil speichern' }).click();
  await expect(page.getByLabel('Delegationsprofil anwenden').locator('option:checked')).toHaveText('Team Nord');
  await page.getByRole('button', { name: 'Excel zum Delegieren speichern …' }).click();
  await expect.poll(() => fs.existsSync(handout)).toBe(true);

  // the delegate fills the first empty row: only the object ID
  const files = parts(fs.readFileSync(handout));
  const sheet = files['xl/worksheets/sheet2.xml'].toString('utf8');
  const empty = /(<c r="A2" s="\d+" t="inlineStr"><is><t xml:space="preserve">)(<\/t>)/;
  expect(sheet).toMatch(empty);
  expect(sheet).toContain('hidden="1"');
  files['xl/worksheets/sheet2.xml'] = sheet.replace(empty, '$1NEU-E2E$2');
  const { zip } = await import(pathToFileURL(path.join(root, 'dist/service/xlsx.js')).href);
  fs.writeFileSync(filled, zip(files));

  const readBack = async () => {
    await page.getByRole('button', { name: 'Delegation zurücklesen …' }).click();
    await page.getByLabel('Delegationsdatei (.xlsx)').setInputFiles(filled);
    return page.getByRole('region', { name: 'Delegation zurücklesen' });
  };
  let panel = await readBack();
  await expect(panel).toContainText('Davon 1 neue Objekte');
  await panel.getByRole('button', { name: 'Angehakte Änderungen übernehmen …' }).click();
  await expect.poll(async () => (await project()).ids.length).toBe(before + 1);
  panel = await readBack();
  await expect(panel).toContainText('keine Änderungen');
  await panel.getByRole('button', { name: 'Schließen' }).click();

  await page.getByLabel('NEU-E2E zum Delegieren auswählen').check();
  await page.getByRole('button', { name: 'Ausgewählte löschen (1) …' }).click();
  const confirmBox = page.getByRole('region', { name: 'Objekte löschen' });
  await expect(confirmBox).toContainText('Offene Delegationen');
  await confirmBox.getByRole('button', { name: 'In den Papierkorb verschieben' }).click();
  await expect.poll(async () => (await project()).ids.length).toBe(before);
  panel = await readBack();
  await expect(panel).toContainText('keine Änderungen'); // the old file offers nothing that would bring the deleted object back
  await panel.getByRole('button', { name: 'Schließen' }).click();

  await page.getByRole('button', { name: 'Papierkorb …' }).click();
  await page.getByRole('button', { name: 'NEU-E2E wiederherstellen' }).click();
  await expect.poll(async () => (await project()).ids).toContain('NEU-E2E');

  await page.getByRole('button', { name: 'Objekt löschen …' }).click();
  await page.getByRole('button', { name: 'In den Papierkorb verschieben' }).click();
  await expect.poll(async () => (await project()).ids.length).toBe(before);
  await page.getByRole('button', { name: 'Alle Objekte löschen …' }).click();
  await page.getByRole('button', { name: 'In den Papierkorb verschieben' }).click();
  await expect.poll(async () => (await project()).ids.length).toBe(0);
  await expect(page.locator('section[aria-label="Objektdetails"]')).toContainText('Objekt auswählen oder anlegen.');
  expect(errors).toEqual([]);
  await app.close();
});
