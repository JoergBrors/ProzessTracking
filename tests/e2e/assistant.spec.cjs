// The assistant with a simulated provider: consent, key storage, a question answered through the read-only tools.
const { test, expect, _electron } = require('@playwright/test');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const root = path.join(__dirname, '..', '..');
const button = (page, name) => page.getByRole('button', { name, exact: true });

test('Assistent: ohne Zustimmung nichts, Schlüssel verschlüsselt, Antwort aus den Projektdaten', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pt-e2e-ai-'));
  const env = { ...process.env, PT_DATA_DIR: dir, PT_AI_FAKE: '1', PT_TEST_PATHS: JSON.stringify({ save_ai_package: path.join(dir, 'paket.zip') }) };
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
  expect(fs.existsSync(path.join(dir, 'ai.json'))).toBe(false);
  await button(page, 'Speichern').click();
  await expect(button(page, 'Fragen')).toBeEnabled();
  // nothing leaves the computer without consent: the main process refuses, even if the window asks directly
  const direct = () => page.evaluate(() => window.pt.aiAsk([], 'Hallo').then(() => 'gesendet', (e) => e.message));
  expect(await direct()).toContain('Einwilligung');
  const notice = page.getByRole('dialog', { name: 'Datenschutz und KI-Nutzung' });
  const accept = notice.getByRole('button', { name: 'Zustimmen und KI verwenden / Accept and use AI' });
  await page.getByLabel('Ihre Frage').fill('Hallo');
  await button(page, 'Fragen').click();
  await expect(notice.getByRole('checkbox')).not.toBeChecked();
  await expect(accept).toBeDisabled();
  await notice.getByRole('button', { name: 'Ablehnen / Decline' }).click();
  await expect(page.locator('#status')).toContainText('nichts übertragen');
  expect(await page.evaluate(() => window.pt.aiChats())).toHaveLength(0);
  const agree = async () => { await notice.getByRole('checkbox').check(); await accept.click(); await expect(notice).toBeHidden(); };
  await button(page, 'Fragen').click();
  await agree();
  await expect(page.locator('#status')).toContainText('Antwort erhalten');
  // every answer can be reported; only a mail is prepared (simulated here)
  await expect(page.getByRole('button', { name: 'Antwort melden' }).first()).toBeVisible();
  expect(await page.evaluate(() => window.pt.aiReport('Beispiel'))).toContain('mailto:support@brors.net?subject=');
  // revoking is possible at once, without opening the view again
  await expect(page.locator('button', { hasText: 'Datenschutz-Einwilligung widerrufen' })).toBeEnabled();
  // another provider is asked about again; revoking stops everything
  const open = () => page.evaluate(() => window.pt.aiConsentOpen({}).then((x) => x.length));
  expect(await open()).toBe(0);
  const former = await page.evaluate(() => window.pt.aiStatus());
  await page.evaluate(() => window.pt.aiSave({ kind: 'openai', key: 'erfunden', model: 'm' }));
  expect(await open()).toBe(1);
  await page.evaluate((s) => window.pt.aiSave({ kind: s.kind, endpoint: s.endpoint, type: s.type, key: 'erfunden', model: s.model }), former);
  await page.evaluate(() => window.pt.aiConsentRevoke());
  expect(await direct()).toContain('Einwilligung');
  await button(page, 'Neues Gespräch').click();
  // later notices (new recipient: search, MCP server, after revoking) are accepted as they appear
  await page.addLocatorHandler(notice, agree);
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
  await expect(page.getByLabel('Projekt im Gespräch').locator('option:checked')).toHaveText('Gartenhausboden');
  const activity = page.locator('details.activity');
  await expect(activity).toHaveAttribute('data-state', /done|wait/);
  await activity.locator('summary').click();
  await expect(activity.locator('li').filter({ hasText: 'wartet auf das Modell' }).first()).toBeVisible();
  await page.getByLabel('Ihre Frage').fill('ergänze Martina');
  await button(page, 'Fragen').click();
  await expect(page.getByRole('region', { name: 'Vorgeschlagene Ergänzungen' })).toContainText('Martina');
  await button(page, 'Ergänzungen übernehmen').click();
  await expect(page.locator('#status')).toContainText('Ergänzungen übernommen');
  await page.getByLabel('Ihre Frage').fill('paket');
  await button(page, 'Fragen').click();
  await expect(button(page, 'Datei speichern …')).toBeVisible();
  await expect(page.getByLabel('Gespeicherte Gespräche')).toContainText('entwirf Gartenhausboden');
  await button(page, 'Datei speichern …').click();
  await expect(page.locator('#status')).toContainText('Datei gespeichert');
  expect(fs.existsSync(path.join(dir, 'paket.zip'))).toBe(true);
  await page.getByLabel('Anhang (Bild, PDF, Office oder Text, optional)').setInputFiles({ name: 'notiz.txt', mimeType: 'text/plain', buffer: Buffer.from('Maße 3 x 4 m') });
  await page.getByLabel('Ihre Frage').fill('paket');
  await button(page, 'Fragen').click();
  await expect(page.getByRole('log')).toContainText('[Anhang: notiz.txt]');
  await expect(page.getByRole('log')).not.toContainText('3 x 4');
  // a Word file is turned into text in the window
  const { zip } = await import(require('node:url').pathToFileURL(path.join(root, 'dist', 'service', 'xlsx.js')).href);
  await page.getByLabel('Anhang (Bild, PDF, Office oder Text, optional)').setInputFiles({ name: 'plan.docx', mimeType: 'application/octet-stream', buffer: zip({ 'word/document.xml': '<w:document xmlns:w="x"><w:body><w:p><w:r><w:t>Aufmaß</w:t></w:r></w:p></w:body></w:document>' }) });
  await page.getByLabel('Ihre Frage').fill('paket');
  await button(page, 'Fragen').click();
  await expect(page.getByRole('log')).toContainText('[Anhang: plan.docx]');
  // model check: runs in its own empty data folder and creates nothing here
  const kept = await count();
  await page.getByText('Modell prüfen', { exact: true }).click();
  await page.getByLabel('Modell für die Prüfung').fill('anderes-modell');
  await button(page, 'Prüfung starten').click();
  await expect(page.getByRole('region', { name: 'Ergebnisse der Modellprüfung' })).toContainText('Bedienfrage');
  await expect(page.getByText('anderes-modell: ')).toContainText('von 4 Prüffällen bestanden');
  expect(await count()).toBe(kept);
  const second = app.waitForEvent('window');
  await button(page, 'Eigenes Fenster').click();
  const solo = await second;
  await expect(solo.getByLabel('Ihre Frage')).toBeVisible();
  await expect(solo.getByRole('navigation')).toBeHidden();
  await solo.close();
  // the master workbook of the package is accepted by the application's own import
  const packed = fs.readFileSync(path.join(dir, 'paket.zip'));
  let at = 0, book = null;
  while (packed.readUInt32LE(at) === 0x04034b50) {
    const size = packed.readUInt32LE(at + 18), length = packed.readUInt16LE(at + 26), start = at + 30 + length + packed.readUInt16LE(at + 28);
    if (packed.toString('utf8', at + 30, at + 30 + length) === 'master.xlsx') book = packed.subarray(start, start + size);
    at = start + size;
  }
  const had2 = await count();
  await page.getByRole('navigation', { name: 'Hauptnavigation' }).getByRole('button', { name: 'Projekte' }).click();
  await button(page, 'Mastervorlage importieren …').click();
  await page.getByLabel('Mastervorlage (.xlsx)').setInputFiles({ name: 'master.xlsx', mimeType: 'application/octet-stream', buffer: book });
  await expect(page.locator('#status')).toContainText('Mastervorlage importiert');
  expect(await count()).toBe(had2 + 1);
  await page.getByRole('navigation', { name: 'Hauptnavigation' }).getByRole('button', { name: 'Assistent' }).click();
  await button(page, 'ⓘ Verbrauch').click();
  await page.getByLabel('Preis je 1 Mio. Eingabe-Token').fill('1');
  await page.getByLabel('Preis je 1 Mio. Ausgabe-Token').fill('2');
  await expect(page.getByText('Geschätzte Kosten')).toContainText('16 Eingabe- und 8 Ausgabe-Token');
  // questions as a form, then a generic design that is created once
  await button(page, 'Neues Gespräch').click();
  await page.getByLabel('Ihre Frage').fill('dialog');
  await button(page, 'Fragen').click();
  await button(page, 'Vorschläge übernehmen').click();
  await button(page, 'Antworten speichern und weiter').click();
  await expect(page.getByRole('region', { name: 'Prozessschritte' })).toContainText('ab 5 Tage vor Termin');
  const before = await count();
  await page.getByText('Entwurf bearbeiten').click();
  await page.getByLabel('Projektname').fill('Hausanschlüsse Nord');
  await button(page, 'Änderungen als neue Revision prüfen').click();
  await expect(page.getByText('Entwurfsrevision 2')).toBeVisible();
  await page.getByText('Entwurf bearbeiten').click();
  await page.getByLabel('Feld oder Schritt').selectOption('Bau');
  await page.getByLabel('Tage vor Termin, ab denen Team geprüft wird').fill('9');
  await button(page, 'Regeln als neue Revision prüfen').click();
  await expect(page.getByRole('region', { name: 'Prozessschritte' })).toContainText('ab 9 Tage vor Termin');
  await page.getByText('Entwurf bearbeiten').click();
  await page.getByText('Neues Feld oder neue Bedingung').click();
  await page.getByLabel('Name des neuen Felds').fill('Freigabe');
  await button(page, 'Feld hinzufügen').click();
  await expect(page.getByText('Entwurfsrevision 4')).toBeVisible();
  await button(page, 'Projekt anlegen').click();
  await expect(page.locator('#status')).toContainText('Projekt angelegt');
  expect(await count()).toBe(before + 1);
  // side panel: beside another view, gone in the assistant view
  await page.getByRole('navigation', { name: 'Hauptnavigation' }).getByRole('button', { name: 'Projekte' }).click();
  await button(page, 'Assistent im Seitenfeld').click();
  const dock = page.getByRole('complementary', { name: 'Assistent im Seitenfeld' });
  await expect(dock.getByLabel('Ihre Frage')).toBeVisible();
  // the context can be changed in the chat
  const context = dock.getByLabel('Projekt im Gespräch');
  await context.selectOption({ label: 'Kein bestimmtes Projekt' });
  await expect(dock.getByText('Der Assistent kann alle Projekte lesen')).toBeVisible();
  await context.selectOption({ index: 1 });
  await expect(dock.getByText(/Objekte · \d+ % erledigt/)).toBeVisible();
  await expect(dock.getByText('Anbieter einrichten')).toHaveCount(0);
  // wider with the keyboard, out into its own window and back again
  const width = async () => (await dock.boundingBox()).width;
  const narrow = await width();
  await page.getByRole('separator', { name: 'Breite des Seitenfelds' }).press('ArrowLeft');
  expect(await width()).toBeGreaterThan(narrow);
  const undocked = app.waitForEvent('window');
  await button(dock, 'Abdocken').click();
  const own = await undocked;
  await expect(dock).toBeHidden();
  const closed = own.waitForEvent('close');
  await button(own, 'Andocken').click();
  await closed;
  await expect(dock.getByLabel('Ihre Frage')).toBeVisible();
  await button(dock, 'Schließen').click();
  await expect(dock).toBeHidden();
  // a copied picture is pasted into the chat and shown as a preview
  await page.getByRole('navigation', { name: 'Hauptnavigation' }).getByRole('button', { name: 'Assistent' }).click();
  await page.getByLabel('Ihre Frage').evaluate(async (field) => {
    const canvas = Object.assign(document.createElement('canvas'), { width: 20, height: 10 });
    canvas.getContext('2d').fillRect(0, 0, 20, 10);
    const data = new DataTransfer();
    data.items.add(new File([await new Promise((done) => canvas.toBlob(done))], 'image.png', { type: 'image/png' }));
    field.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }));
  });
  await expect(page.locator('.chip canvas')).toBeVisible();
  if (process.env.PT_SHOT) await page.screenshot({ path: process.env.PT_SHOT });
  await page.getByLabel('Ihre Frage').fill('paket mit Bild');
  await page.getByLabel('Ihre Frage').press('Enter');
  await expect(page.getByRole('log')).toContainText('[Anhang: image.png]');
  await expect(page.locator('.chip')).toBeHidden();
  // external servers: only https, listed without a token, removable
  await page.getByText('Externe MCP-Server', { exact: true }).click();
  await button(page, 'Microsoft Learn hinzufügen').click();
  await expect(page.getByText('https://learn.microsoft.com/api/mcp')).toBeVisible();
  await page.getByLabel('Ihre Frage').fill('');
  await page.getByLabel('Ihre Frage').pressSequentially('@Mic');
  await page.getByLabel('Ihre Frage').press('Enter');
  await expect(page.getByLabel('Ihre Frage')).toHaveValue('@Microsoft-Learn ');
  await button(page, 'Server entfernen').click();
  // confirmed calls: the assistant continues with their results by itself
  await page.getByLabel('Name des Servers').fill('Test');
  await page.getByLabel('Adresse des Servers').fill('https://example.org/mcp');
  await button(page, 'Server hinzufügen').click();
  await page.getByLabel('Ihre Frage').fill('@Test importiere Karten');
  await button(page, 'Fragen').click();
  await expect(page.getByRole('heading', { name: 'Test: get_schema' })).toBeVisible();
  await button(page, 'Aufrufe senden').click();
  await expect(page.getByRole('log')).toContainText('Mit dem Schema weitergemacht.');
  await expect(page.getByText('Ergebnis der Aufrufe')).toBeVisible();
  await button(page, 'Server entfernen').click();
  await expect(page.getByText('Noch kein Server eingetragen.')).toBeVisible();
  await app.close();
});
