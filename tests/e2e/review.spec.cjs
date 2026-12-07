// UI checks of capacity, costs, flow figures and the notice about overlapping delegations.
const { test, expect, _electron } = require('@playwright/test');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const root = path.join(__dirname, '..', '..');
const nav = (page, name) => page.getByRole('navigation', { name: 'Hauptnavigation' }).getByRole('button', { name }).click();
const button = (page, name) => page.getByRole('button', { name, exact: true });

test('capacity, costs, flow figures and overlapping delegations are shown', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pt-e2e-rv-'));
  const env = { ...process.env, PT_DATA_DIR: path.join(dir, 'data'), PT_TEST_PATHS: JSON.stringify({ save_delegation: path.join(dir, 'd.xlsx') }) };
  delete env.ELECTRON_RUN_AS_NODE;
  const app = await _electron.launch({ args: [root], env });
  const page = await app.firstWindow();
  await page.evaluate(() => localStorage.setItem('pt.simple', '0'));
  await page.reload();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await nav(page, 'Beispiele & Vorlagen');
  await button(page, 'NE4-Demo anlegen').click();
  await expect(page.locator('#title')).toHaveText('Objekte');
  await page.evaluate(async () => {
    const { uuid: id, revision } = (await window.pt.overview()).projects[0];
    const d = (await window.pt.open(id)).data, o = d.rows[0][d.id], col = d.headers.findIndex((_, c) => c !== d.id && c !== d.label && !d.steps.some((s) => s.col === c));
    await window.pt.setRelations(id, revision, { v: 1, blocks: [], blockOf: {}, links: [],
      plan: { start: '2027-01-04', durationCol: null, dateCol: null, defaultDays: 2, workdays: [1, 2, 3, 4, 5], holidays: [] },
      agile: { sprints: [], sprintOf: {}, board: { statusCol: col, columns: [{ name: 'Offen' }, { name: 'Erledigt', done: true }] } },
      mgmt: { resources: [{ id: 'R1', name: 'Kim', capacity: 100, rate: 10, perDay: 4 }], assignments: [{ object: o, resource: 'R1', hours: 20 }] } });
    await window.pt.setValue(id, 0, col, 'Erledigt');
  });
  await page.reload();
  await nav(page, 'Projekte');
  await page.getByRole('button', { name: / öffnen$/ }).first().click();
  await nav(page, 'Ressourcen');
  const load = page.getByRole('region', { name: 'Auslastung über die Zeit, Tabelle' });
  await expect(load).toContainText('2027-W01');
  await expect(load).toContainText('ja');
  await page.getByLabel('Zeitraum der Auslastung').selectOption('Tag');
  await expect(load).toContainText('2027-01-04');
  await expect(page.getByRole('region', { name: 'Kosten je Ebene, Tabelle' })).toContainText('200,00');
  await nav(page, 'Agil');
  await expect(page.getByRole('region', { name: 'Durchfluss je Objekt' })).toContainText('NE4-001');

  const questions = [];
  page.on('dialog', (d) => { questions.push(d.message()); void d.accept(); });
  for (let round = 0; round < 2; round++) {
    await nav(page, 'Objekte');
    await page.getByLabel('NE4-001 zum Delegieren auswählen').check();
    await button(page, 'Ausgewählte delegieren (1) …').click();
    await button(page, 'Excel zum Delegieren speichern …').click();
    await expect(page.locator('#status')).toContainText('Delegationsdatei gespeichert');
    await nav(page, 'Projekte');
    await page.getByRole('button', { name: / öffnen$/ }).first().click();
  }
  expect(questions.some((q) => q.includes('bereits delegiert'))).toBe(true);
  expect(errors).toEqual([]);
  await app.close();
});
