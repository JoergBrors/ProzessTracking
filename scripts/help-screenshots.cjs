// Creates the pictures of the in-app help from the running application with the demo data.
// Run after every change of the interface: npm run help:screenshots
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { _electron } = require('@playwright/test');

const root = path.resolve(__dirname, '..');
const out = path.join(root, 'src/renderer/help');

async function main() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pt-help-'));
  const data = path.join(dir, 'data');
  const env = { ...process.env, PT_DATA_DIR: data, PT_AI_FAKE: '1', PT_TEST_PATHS: JSON.stringify({ mirrorRoot: path.join(dir, 'OneDrive'), backupRoot: path.join(dir, 'Sicherungen') }) };
  delete env.ELECTRON_RUN_AS_NODE;
  fs.mkdirSync(path.join(dir, 'OneDrive'));
  const app = await _electron.launch({ args: ['--force-device-scale-factor=1', root], env });
  const page = await app.firstWindow();
  await page.evaluate(() => localStorage.setItem('pt.simple', '0'));
  await page.reload();
  page.on('dialog', (d) => d.accept());
  await page.locator('#title', { hasText: 'Projekte' }).waitFor();
  await page.setViewportSize({ width: 1200, height: 820 });
  await page.evaluate(() => (document.documentElement.dataset.theme = 'light'));
  const { CHAPTERS } = await import('file:///' + path.join(root, 'dist/renderer/help-content.js').replaceAll('\\', '/'));
  const marksOf = Object.fromEntries(CHAPTERS.flatMap((c) => c.shots).map((s) => [s.file, s.marks.length]));
  const done = [];

  const nav = async (name) => {
    await page.getByRole('navigation', { name: 'Hauptnavigation' }).getByRole('button', { name }).click();
    await page.locator('#title', { hasText: name }).waitFor();
    await page.waitForTimeout(300);
  };

  /** Numbers the given elements, hides personal paths and takes the picture. */
  async function shot(file, targets, { height = 820, clip, fromTop = false } = {}) {
    if (targets.length !== marksOf[file]) throw Error(`${file}: ${targets.length} marks, text describes ${marksOf[file]}`);
    await page.setViewportSize({ width: 1200, height });
    await page.evaluate(([dataDir, tmp]) => {
      const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      for (let n = walker.nextNode(); n; n = walker.nextNode()) {
        n.textContent = n.textContent.replaceAll(dataDir, 'C:\\Users\\Beispiel\\AppData\\Local\\ProzessTracking').replaceAll(tmp, 'D:\\Ablage');
      }
      document.getElementById('status').textContent = 'Bereit';
      document.activeElement?.blur();
    }, [data, dir]);
    await (fromTop && clip ? clip : targets[0]).evaluate((e) => e.scrollIntoView({ block: 'start' }));
    if (file === 'projects.png' || file === 'help.png') await page.evaluate(() => window.scrollTo(0, 0));
    const boxes = [];
    for (const t of targets) {
      const box = await t.boundingBox();
      if (!box) throw Error(file + ': element not visible');
      boxes.push(box);
    }
    await page.evaluate((list) => list.forEach((b, i) => {
      const frame = document.createElement('div'), badge = document.createElement('div');
      frame.className = badge.className = 'shot-mark';
      Object.assign(frame.style, { position: 'fixed', left: b.x - 3 + 'px', top: b.y - 3 + 'px', width: b.width + 6 + 'px', height: b.height + 6 + 'px', border: '3px solid #c2185b', borderRadius: '8px', zIndex: 99, pointerEvents: 'none' });
      Object.assign(badge.style, { position: 'fixed', left: Math.max(0, b.x - 14) + 'px', top: Math.max(0, b.y - 14) + 'px', width: '26px', height: '26px', borderRadius: '50%', background: '#c2185b', color: '#fff', font: '700 15px/26px system-ui', textAlign: 'center', zIndex: 100 });
      badge.textContent = String(i + 1);
      document.body.append(frame, badge);
    }), boxes);
    let area;
    if (!clip && height > 900) {
      // Tall pages: cut to the marked elements.
      const top = Math.max(0, Math.min(...boxes.map((b) => b.y)) - 40), bottom = Math.min(height, Math.max(...boxes.map((b) => b.y + b.height)) + 40);
      area = { x: 0, y: top, width: 1200, height: bottom - top };
    }
    if (clip) {
      const box = await clip.boundingBox();
      area = { x: Math.max(0, box.x - 24), y: Math.max(0, box.y - 24), width: Math.min(1200, box.width + 48), height: Math.min(height, box.height + 48) };
    }
    const view = area ?? { x: 0, y: 0, width: 1200, height };
    boxes.forEach((b, i) => {
      if (b.x < view.x - 2 || b.y < view.y - 2 || b.y + Math.min(b.height, 40) > view.y + view.height || b.x > view.x + view.width) throw Error(`${file}: mark ${i + 1} is outside the picture`);
    });
    await page.screenshot({ path: path.join(out, file), clip: area });
    await page.evaluate(() => document.querySelectorAll('.shot-mark').forEach((n) => n.remove()));
    await page.setViewportSize({ width: 1200, height: 820 });
    done.push(file);
  }

  fs.mkdirSync(out, { recursive: true });
  const button = (name) => page.getByRole('button', { name, exact: true });

  // projects
  await nav('Beispiele & Vorlagen');
  await button('Demo A anlegen').click();
  await page.locator('#title', { hasText: 'Objekte' }).waitFor();
  await nav('Beispiele & Vorlagen');
  await button('Demo B anlegen').click();
  await page.locator('#title', { hasText: 'Objekte' }).waitFor();
  await nav('Projekte');
  await shot('projects.png', [page.getByRole('navigation', { name: 'Hauptnavigation' }), page.locator('#main section').first().locator('.toolbar').first(), button('Import-Assistent …'), page.locator('[data-project="Demo A – Einstieg"]')], { height: 900 });

  await nav('Beispiele & Vorlagen');
  await shot('samples.png', [page.locator('#demos'), page.locator('#catalog h2')], { height: 1500 });
  // import
  await button('Übungsimport (Demo C)').click();
  await page.getByLabel('Tabellenblatt').selectOption({ label: 'Ausbauliste' });
  await page.getByLabel('Kopfzeile (0 = keine)', { exact: true }).fill('3');
  await page.getByLabel('Kopfzeile (0 = keine)', { exact: true }).press('Tab');
  await page.getByLabel('Unterkopfzeile (0 = keine)').fill('4');
  await page.getByLabel('Unterkopfzeile (0 = keine)').press('Tab');
  await page.getByLabel('Erste Datenzeile').fill('6');
  await page.getByLabel('Erste Datenzeile').press('Tab');
  const panel = page.locator('#main section', { hasText: 'Excel importieren' }).last();
  await shot('import.png', [page.getByLabel('Excel-Datei (.xlsx)'), page.getByLabel('Tabellenblatt'), page.getByLabel('Unterkopfzeile (0 = keine)'), page.getByLabel('Erste Datenzeile')], { height: 1100, clip: panel });
  await page.getByLabel('Vorbereitung / GEE liegt vor als Prozessschritt').check();
  await page.getByLabel('Ausbau / Montage als Prozessschritt', { exact: true }).check();
  const table = page.getByRole('region', { name: 'Spaltenzuordnung' });
  await table.evaluate((e) => (e.style.maxHeight = 'none'));
  await shot('mapping.png', [page.getByLabel('Vorbereitung / GEE liegt vor als Prozessschritt'), page.getByLabel('Rolle der Spalte A'), page.getByLabel('Eingabetyp Vorbereitung / GEE liegt vor'), button('Importieren …')], { height: 1500, clip: panel, fromTop: true }); // the page below the panel is long now (demo catalog): show the panel from its top
  await button('Import abbrechen').click();

  await nav('Projekte');
  // template and rules
  await page.getByRole('button', { name: 'Demo B – NE4-Ausbau öffnen' }).click();
  await page.locator('#title', { hasText: 'Objekte' }).waitFor();
  await nav('Prozessvorlage');
  const overview = page.locator('#dependencies');
  await shot('dependencies.png', [overview.locator('.flow'), overview.locator('.flow + p'), overview.getByText('Als Tabelle')], { height: 1100, clip: overview });
  const gee = page.getByRole('group', { name: 'GEE', exact: true });
  await shot('template.png', [page.locator('#main section', { has: page.getByRole('heading', { name: 'Feldnamen und Spalten' }) }), gee.getByLabel('Eingabetyp'), gee.getByText('Pflicht für Abschluss')], { height: 1100 });
  const montage = page.getByRole('group', { name: 'Montage', exact: true });
  await montage.getByText(/^Vorgänger \(/).click();
  await montage.getByText(/^Wert- und Fristregeln/).click();
  const cards = montage.locator('details .card');
  await shot('rules.png', [montage.locator('details').first(), cards.first(), button('Regeln speichern')], { height: 2000, clip: page.locator('#main section', { has: page.getByRole('heading', { name: 'Prozessschritte und Regeln' }) }) });
  const deadline = cards.nth(1);
  await shot('deadline.png', [deadline.getByLabel('Voraussetzung aus Feld'), deadline.getByLabel('Nur wenn Datum nahe ist'), deadline.getByLabel('Kalendertage vorher')], { height: 1100, clip: deadline });

  await nav('Prozessvorlage');
  await page.getByText('Eigene Hilfetexte bearbeiten').click();
  const gee2 = page.locator('#explanations').getByRole('group', { name: 'GEE', exact: true });
  await shot('explanations.png', [page.getByLabel('Über dieses Projekt: Ziel und Zusammenhänge'), gee2], { height: 2200, clip: page.locator('#explanations') .locator('fieldset').nth(5).locator('xpath=..') });
  await nav('Objekte');
  await page.getByLabel('NE4-002 zum Delegieren auswählen').check();
  await page.getByLabel('NE4-004 zum Delegieren auswählen').check();
  await page.getByRole('button', { name: /Ausgewählte delegieren/ }).click();
  const panel2 = page.getByRole('region', { name: 'Delegation' });
  await shot('delegate.png', [panel2.locator('.grid').nth(1), page.getByRole('button', { name: 'Excel zum Delegieren speichern …' }), page.getByRole('button', { name: /Ausgewählte delegieren/ }), page.getByRole('button', { name: 'Delegation zurücklesen …' })], { height: 1500 });
  await panel2.getByRole('button', { name: 'Abbrechen' }).click();

  await nav('Eingabelayout');
  const tableSection = page.locator('#table-layout');
  await shot('tablelayout.png', [page.getByLabel('Standardansicht beim Öffnen von Objekten'), page.getByRole('region', { name: 'Tabellenspalten' })], { height: 1400, clip: tableSection });
  await nav('Objekte');
  await button('Tabelle').click();
  await page.getByLabel('Sichtbare Zeilen').fill('6');
  await page.getByLabel('NE4-002 zum Delegieren auswählen').check();
  await page.getByLabel('NE4-003 zum Delegieren auswählen').check();
  await page.waitForTimeout(300);
  await shot('grid.png', [page.getByRole('group', { name: 'Ansicht der Objekte' }), page.getByRole('region', { name: 'Objektliste' }), page.getByRole('button', { name: /Wert für Auswahl setzen/ })], { height: 1300 });
  await button('Karten').click();
  await page.getByLabel('Objekt suchen').fill('NE4-008');
  await page.waitForTimeout(300);
  await shot('cards.png', [page.getByRole('group', { name: 'Ansicht der Objekte' }), page.getByRole('article', { name: 'Objekt NE4-008' }), page.getByRole('article', { name: 'Objekt NE4-008' }).locator('.actions')], { height: 1300 });
  await page.getByLabel('Objekt suchen').fill('');
  await button('Formular').click();
  await nav('Eingabelayout');
  await shot('layout.png', [page.getByLabel('Gruppe für Straße'), page.getByLabel('Breite für Straße'), page.getByRole('button', { name: 'Straße nach unten' })]);

  // V2: field definitions (nothing is saved, the project stays as it is)
  await nav('Felddefinitionen');
  await button('+ Muster').click();
  await page.getByLabel('Typ für Straße').selectOption('Einzelauswahl');
  await page.getByLabel('Liste für Straße').selectOption({ index: 1 });
  await page.getByLabel('Muster für Straße').selectOption({ index: 1 });
  await shot('fields.png', [page.getByLabel('Typ für Straße'), page.getByLabel('Liste für Straße'), page.getByLabel('Muster für Straße')]);

  // V2: structure (nothing is saved)
  await nav('Struktur');
  for (const name of ['Straße 1', 'Montage']) {
    await page.getByLabel('Name des neuen Themenblocks').fill(name);
    await button('+ Themenblock').click();
  }
  await page.getByLabel('Obergruppe von Themenblock 2').selectOption({ index: 1 });
  await shot('structure.png', [page.getByLabel('Name von Themenblock 1', { exact: true }), page.getByLabel('Obergruppe von Themenblock 1.1', { exact: true }), button('+ Themenblock')]);

  // V2: schedule (nothing is saved)
  await nav('Termine');
  await page.getByLabel('Projektstart').fill('2027-01-04');
  await page.getByLabel('Spalte mit der Dauer (Arbeitstage, 0 = Meilenstein)').selectOption({ index: 4 });
  await shot('schedule.png', [page.getByLabel('Projektstart'), page.getByLabel('Spalte mit der Dauer (Arbeitstage, 0 = Meilenstein)'), button('Terminplan speichern')]);

  // V2: agile view (nothing is saved)
  await nav('Agil');
  await page.getByLabel('Statusspalte des Boards').selectOption({ label: 'Begehung' });
  await page.getByLabel('WIP-Limit der Spalte 2').fill('3');
  await button('+ Sprint').click();
  await page.getByLabel('Start von Sprint S1').fill('2027-01-04');
  await page.getByLabel('Ende von Sprint S1').fill('2027-01-15');
  await shot('agile.png', [page.getByLabel('Statusspalte des Boards'), page.getByLabel('WIP-Limit der Spalte 2'), button('+ Sprint')]);

  // import wizard (nothing is saved)
  await nav('Projekte');
  await button('Import-Assistent …').click();
  const sample = await page.evaluate(async () => Array.from(await window.pt.practiceWorkbook()));
  await page.locator('input[type=file]').last().setInputFiles({ name: 'Ausbauliste.xlsx', mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', buffer: Buffer.from(sample) });
  await page.getByLabel('Zeile mit den Spaltenüberschriften').waitFor();
  await button('Weiter').click();
  await page.getByRole('region', { name: 'Spalten der Datei' }).waitFor();
  await shot('wizard.png', [page.getByRole('list', { name: 'Schritte des Assistenten' }), button('Weiter')], { height: 1500 });
  await button('Assistent beenden').click();

  // V2: reports and portfolio (nothing is saved)
  await nav('Berichte');
  await button('+ Profil').click();
  await shot('reports.png', [page.getByLabel('Name von Profil 1'), page.getByLabel('Umfang von Profil 1'), button('+ Profil')]);
  await nav('Ressourcen');
  await shot('resources.png', [page.getByRole('region', { name: 'Ressourcen', exact: true }), page.getByRole('region', { name: 'Risikomatrix', exact: true })], { height: 1500 });
  await nav('Delegationen');
  await shot('delegations.png', [page.getByRole('button', { name: 'Themenblock delegieren …' }), page.getByRole('region', { name: 'Delegationscockpit' })]);
  await nav('Portfolio');
  await shot('portfolio.png', [page.getByRole('region', { name: 'Portfolio der Projekte' }), button('Portfolio als Excel speichern …')]);

  await nav('Objekte');
  await page.getByRole('region', { name: 'Objektliste' }).locator('tbody').getByRole('button').nth(3).click();
  const reason = page.getByText(/Voraussetzung: .*Teamzuordnung/).first();
  await page.getByRole('region', { name: 'Objektliste' }).evaluate((e) => (e.style.maxHeight = '14rem'));
  await page.locator('details.group .node.blocked').first().click();
  const flowBox = page.locator('details.group', { hasText: 'Prozessverlauf dieses Objekts' });
  await shot('flow.png', [flowBox.locator('.flow'), flowBox.locator('.node.blocked').first(), flowBox.locator('.stepinfo')], { height: 1100, clip: flowBox });
  // The process flow has its own picture; fold it here so that the form fits.
  await page.locator('details.group > summary', { hasText: 'Prozessverlauf dieses Objekts' }).click();
  await page.waitForTimeout(200);
  await shot('object.png', [page.getByLabel('Objekt suchen'), page.getByRole('region', { name: 'Objektliste' }), page.getByRole('region', { name: 'Objektdetails' }), reason], { height: 2200 });

  await nav('Dashboard');
  await shot('dashboard.png', [page.locator('#main .grid'), page.getByRole('region', { name: 'Prozessschritte' })], { height: 900 });

  // backups
  await nav('Assistent');
  await shot('assistant.png', [page.getByText('Anbieter einrichten', { exact: true }), page.getByLabel('Ihre Frage')], { height: 1000 });
  // the design preview, with the simulated provider and invented data
  await nav('Projekte');
  await nav('Assistent');
  await page.getByLabel('Projekt-Endpunkt').fill('https://beispiel.services.ai.azure.com/api/projects/demo');
  await page.getByLabel('Schlüssel', { exact: true }).fill('erfundener-schluessel');
  await page.getByLabel('Modell oder Deployment').fill('beispiel');
  await button('Speichern').click();
  await page.locator('#status').getByText('Anbieter gespeichert').waitFor();
  await page.getByLabel('Ihre Frage').fill('dialog');
  await button('Fragen').click();
  const notice = page.getByRole('dialog', { name: 'Datenschutz und KI-Nutzung' });
  await notice.getByRole('checkbox').check();
  await notice.getByRole('button', { name: 'Zustimmen und KI verwenden / Accept and use AI' }).click();
  await button('Vorschläge übernehmen').click();
  await button('Antworten speichern und weiter').click();
  await page.getByRole('region', { name: 'Prozessschritte' }).waitFor();
  await shot('assistant-design.png', [page.getByRole('region', { name: 'Prozessschritte' }), button('Projekt anlegen')], { height: 900 });
  await nav('Einstellungen');
  const settingsSection = (text) => page.locator('#main section', { has: page.getByRole('heading', { name: new RegExp(text) }) });
  await button('Ordner wählen …').nth(1).click();
  await page.locator('#status', { hasText: 'Gespeichert' }).waitFor();
  await shot('settings.png', [settingsSection('Lokaler Sicherungsordner'), settingsSection('Zusätzlicher Zielordner')]);
  const policy = page.locator('#backup-policy');
  await shot('backup-policy.png', [page.getByLabel('Sicherungsintervall'), policy.getByLabel('Täglich (Tage)'), button('Einstellungen speichern')], { height: 1600, clip: policy });
  await shot('appearance.png', [page.getByLabel('Farbschema'), page.getByLabel('Schriftgröße')], { clip: settingsSection('Darstellung') });
  await button('Ordner wählen …').nth(0).click();
  await page.locator('#status', { hasText: 'Gespeichert' }).waitFor();
  // one entered value, so that the history shows an entry that can be taken back
  await page.evaluate(async () => {
    const { projects } = await window.pt.overview();
    for (const p of projects) {
      const { data } = await window.pt.open(p.uuid);
      const col = data.headers.indexOf('Straße');
      if (col >= 0) await window.pt.setValue(p.uuid, 0, col, 'Lindenallee');
    }
  });
  await nav('Sicherungen');
  await shot('share.png', [button('Jetzt sichern'), button('Teilen als .ptdb …'), button('Excel exportieren …')], { clip: page.locator('#main section').first() });
  await page.getByRole('region', { name: 'Sicherungsstände' }).evaluate((e) => (e.style.maxHeight = '16rem'));
  await shot('restore.png', [page.locator('#roots'), button('Andere .ptdb-Datei prüfen …'), page.getByRole('region', { name: 'Sicherungsstände' })], { height: 1000 });

  const history = page.locator('#history');
  await history.getByRole('button', { name: /zurücksetzen$/ }).first().waitFor();
  await shot('history.png', [history.getByLabel('Suchbegriff'), history.getByRole('button', { name: /zurücksetzen$/ }).first()], { height: 1000, clip: history });

  await nav('Hilfe & Anleitung');
  await shot('help.png', [page.getByLabel('Hilfe durchsuchen'), page.getByRole('navigation', { name: 'Kapitel' })]);

  await app.close();
  fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5 });
  const missing = Object.keys(marksOf).filter((f) => !done.includes(f));
  if (missing.length) throw Error('no picture for ' + missing.join());
  console.log(done.length + ' pictures written to src/renderer/help');
}

main().catch((e) => { console.error(e.message); process.exit(1); });
