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
  await app.close();
});
