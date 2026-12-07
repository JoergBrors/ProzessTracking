// The assistant with a simulated provider: consent, key storage, a question answered through the read-only tools.
const { test, expect, _electron } = require('@playwright/test');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const root = path.join(__dirname, '..', '..');
const button = (page, name) => page.getByRole('button', { name, exact: true });

test('Assistent: ohne Zustimmung nichts, Schlüssel verschlüsselt, Antwort aus den Projektdaten', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pt-e2e-ai-'));
  const env = { ...process.env, PT_DATA_DIR: dir, PT_AI_FAKE: '1' };
  delete env.ELECTRON_RUN_AS_NODE;
  const app = await _electron.launch({ args: [root], env });
  const page = await app.firstWindow();
  await page.evaluate(() => localStorage.setItem('pt.simple', '0'));
  await page.reload();
  await page.evaluate(() => window.pt.createDemo('Musterprojekt'));
  await page.getByRole('navigation', { name: 'Hauptnavigation' }).getByRole('button', { name: 'Assistent' }).click();
  await expect(button(page, 'Fragen')).toBeDisabled();
  await expect(page.getByLabel('OpenAI-Projekt-ID (optional)')).toBeHidden();
  await page.getByLabel('Projekt-Endpunkt').fill('https://beispiel.services.ai.azure.com/api/projects/demo');
  await page.getByLabel('Schlüssel', { exact: true }).fill('erfundener-schluessel');
  await page.getByLabel('Modell oder Deployment').fill('test-modell');
  await button(page, 'Speichern').click();
  await expect(page.locator('#alert')).toContainText('zustimmen');
  expect(fs.existsSync(path.join(dir, 'ai.json'))).toBe(false);
  await page.getByLabel('Ich stimme dieser Übertragung zu.').check();
  await button(page, 'Speichern').click();
  await expect(button(page, 'Fragen')).toBeEnabled();
  expect(fs.readFileSync(path.join(dir, 'ai.json'), 'utf8')).not.toContain('erfundener-schluessel');
  expect(JSON.stringify(await page.evaluate(() => window.pt.aiStatus()))).not.toContain('erfundener');
  // another host needs the key again
  const moved = await page.evaluate(() => window.pt.aiSave({ kind: 'openai', model: 'm', consent: true }).then(() => '', (e) => e.message));
  expect(moved).toContain('Schlüssel');
  await page.getByLabel('Ihre Frage').fill('Welche Projekte gibt es?');
  await button(page, 'Fragen').click();
  await expect(page.getByRole('log')).toContainText('Projekte: Musterprojekt');
  await expect(page.getByRole('log')).toContainText('Gelesen: project_list');
  await expect(page.getByRole('log').locator('strong', { hasText: 'Projekte:' })).toBeVisible();

  // a proposal changes nothing until it is confirmed
  const target = await page.evaluate(async () => {
    const id = (await window.pt.overview()).projects[0].uuid, d = (await window.pt.open(id)).data;
    const col = d.headers.findIndex((_, i) => i !== d.id && !d.steps.some((s) => s.col === i));
    return { id, col, object: d.rows[0][d.id], field: d.headers[col], before: d.rows[0][col] };
  });
  const value = () => page.evaluate(async (t) => (await window.pt.open(t.id)).data.rows[0][t.col], target);
  await button(page, 'Neues Gespräch').click();
  await page.getByLabel('Ihre Frage').fill(`ändere ${target.object}|${target.field}|Neuer Wert`);
  await button(page, 'Fragen').click();
  await expect(page.getByRole('region', { name: 'Vorgeschlagene Änderungen' })).toContainText('Neuer Wert');
  expect(await value()).toBe(target.before);
  await button(page, 'Änderungen übernehmen').click();
  await expect(page.locator('#status')).toContainText('Änderungen übernommen');
  expect(await value()).toBe('Neuer Wert');
  await button(page, 'Neues Gespräch').click();
  await page.getByLabel('Ihre Frage').fill('entwirf Gartenhausboden');
  await button(page, 'Fragen').click();
  await expect(page.getByRole('region', { name: 'Projektentwurf' })).toContainText('Material bestellen');
  const count = () => page.evaluate(async () => (await window.pt.overview()).projects.length);
  const had = await count();
  await button(page, 'Projekt anlegen').click();
  await expect(page.locator('#status')).toContainText('Projekt angelegt');
  expect(await count()).toBe(had + 1);
  await page.getByRole('navigation', { name: 'Hauptnavigation' }).getByRole('button', { name: 'Assistent' }).click();
  await expect(page.getByText('bezieht sich auf das Projekt „Gartenhausboden“')).toBeVisible();
  await page.getByLabel('Ihre Frage').fill('ergänze Martina');
  await button(page, 'Fragen').click();
  await expect(page.getByRole('region', { name: 'Vorgeschlagene Ergänzungen' })).toContainText('Martina');
  await button(page, 'Ergänzungen übernehmen').click();
  await expect(page.locator('#status')).toContainText('Ergänzungen übernommen');
  await button(page, 'ⓘ Verbrauch').click();
  await page.getByLabel('Preis je 1 Mio. Eingabe-Token').fill('1');
  await page.getByLabel('Preis je 1 Mio. Ausgabe-Token').fill('2');
  await expect(page.getByText('Geschätzte Kosten')).toContainText('8 Eingabe- und 4 Ausgabe-Token');
  await app.close();
});
