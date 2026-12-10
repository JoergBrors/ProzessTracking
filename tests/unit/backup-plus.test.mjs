import assert from 'node:assert/strict';
import { mkdirSync, rmSync, writeFileSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { DEFAULT_POLICY, keptSets, parsePolicy, validatePolicy } from '../../dist/domain/backup-policy.js';
import { entry, parseHistory, untrusted } from '../../dist/domain/v2/history.js';
import { AppService } from '../../dist/service/app-service.js';
import { listSets, projectDir } from '../../dist/service/backup.js';
import { readMeta, storedHistory } from '../../dist/service/ptdb.js';
import { tempDir } from './helpers.mjs';

function setup(t) {
  const service = new AppService(tempDir(), 3_600_000);
  t.after(() => service.close());
  return service;
}
const dirOf = (s, key) => (key === 'full' ? join(s.backupRoot, 'full') : projectDir(s.backupRoot, key));
const sets = (s, key) => listSets(dirOf(s, key));
const MINUTE = 60_000;

/** Changes one value so that the project gets a history entry. */
function edit(service, uuid, value) {
  const { data } = service.open(uuid);
  const col = data.headers.findIndex((_, c) => c !== data.id && !data.steps.some((s) => s.col === c) && !data.defs?.fields.some((f) => f.col === c));
  service.setValue(uuid, 0, col, value);
}

test('Einstellungen: Standardwerte, strenge Prüfung, beschädigte Ablage', () => {
  assert.equal(DEFAULT_POLICY.intervalMinutes, 60);
  assert.equal(DEFAULT_POLICY.onStart, true);
  assert.throws(() => validatePolicy({ ...DEFAULT_POLICY, intervalMinutes: 7 }));
  assert.throws(() => validatePolicy({ ...DEFAULT_POLICY, retention: { ...DEFAULT_POLICY.retention, dailyDays: 1 } }));
  assert.deepEqual(parsePolicy('kaputt'), DEFAULT_POLICY);
  assert.deepEqual(parsePolicy('{"intervalMinutes":-3,"onExit":false}'), { ...DEFAULT_POLICY, onExit: false });
});

test('Aufbewahrung: Stunden, Tage, Wochen, Monate; Geschütztes und Altbestand bleiben', () => {
  const now = new Date(2026, 5, 30, 18, 30);
  const set = (y, m, d, h, extra = {}) => {
    const at = new Date(y, m - 1, d, h);
    return { createdAt: at.toISOString(), day: `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`, reason: 'periodic', ...extra };
  };
  const list = [
    set(2026, 6, 30, 18), set(2026, 6, 30, 17), // two different hours
    set(2026, 6, 25, 12), set(2026, 6, 25, 9), // one per day
    set(2026, 6, 10, 12), set(2026, 6, 9, 12), // same week
    set(2026, 1, 20, 12), set(2026, 1, 5, 12), // one per month
    set(2024, 1, 1, 12), set(2024, 1, 1, 11, { protected: true }), set(2023, 1, 1, 12, { reason: undefined }),
  ];
  assert.deepEqual(keptSets(list, DEFAULT_POLICY.retention, now), [true, true, true, false, true, false, true, false, false, true, true]);
});

test('Programmstart sichert Projekte und Vollbackup, abschaltbar', async (t) => {
  const service = setup(t);
  const a = service.createDemo('A');
  assert.deepEqual(await service.startup(), []);
  assert.equal(sets(service, a)[0].manifest.reason, 'startup');
  assert.equal(sets(service, 'full')[0].manifest.reason, 'startup');
  await service.startup(); // immediately again, nothing changed: no duplicate
  assert.equal(sets(service, 'full').length, 1);

  const off = setup(t);
  off.createDemo('B');
  await off.setBackupSettings({ ...DEFAULT_POLICY, onStart: false });
  await off.startup();
  assert.equal(sets(off, 'full')[0].manifest.reason, 'daily');
});

test('Intervall: erst wenn fällig, nur bei Änderungen, nach Standby einmal', async (t) => {
  const service = setup(t);
  const a = service.createDemo('A'), start = Date.now();
  await service.startup(start);
  // counted by identity: the retention thins several copies of the same hour
  const made = new Set();
  const runs = async (minutes) => {
    await service.tick(start + minutes * MINUTE);
    for (const s of sets(service, 'full')) if (s.manifest.reason === 'periodic') made.add(s.manifest.backupId);
    return made.size;
  };
  assert.equal(await runs(61), 0, 'unchanged data: no copy');
  edit(service, a, 'neu');
  assert.equal(await runs(90), 0, 'not due yet');
  assert.equal(await runs(600), 1, 'several missed intervals: one copy');
  assert.equal(await runs(601), 1);
  await service.setBackupSettings({ ...DEFAULT_POLICY, intervalMinutes: 0 });
  edit(service, a, 'noch neuer');
  assert.equal(await runs(2000), 1, 'switched off');
  await service.setBackupSettings({ ...DEFAULT_POLICY, intervalMinutes: 15, onlyIfChanged: false });
  assert.equal(await runs(2016), 2);
});

test('Änderungen am Datenbestand werden erkannt, auch während einer Sicherung', async (t) => {
  const service = setup(t);
  const a = service.createDemo('A');
  await service.backup('full');
  const clean = () => service.repo.meta('full_fingerprint') === service.repo.fingerprint();
  assert.equal(clean(), true, 'bookkeeping of the backup itself does not count');
  service.setAppearance('dark', 125);
  assert.equal(clean(), false);
  const running = service.backup('full');
  await Promise.resolve();
  edit(service, a, 'während der Sicherung');
  await running;
  await service.flush();
  assert.equal(clean(), true);
  assert.equal(service.repo.info(a).backupRevision, service.repo.info(a).revision);
});

test('Programmende und Projektwechsel folgen der Einstellung', async (t) => {
  const service = setup(t);
  const a = service.createDemo('A');
  await service.flush('project-switch');
  assert.equal(sets(service, a).length, 0);
  await service.setBackupSettings({ ...DEFAULT_POLICY, onExit: false });
  await service.flush('shutdown');
  assert.equal(sets(service, a).length, 0);
  service.setBackupSettings(DEFAULT_POLICY);
  await service.flush('shutdown');
  assert.equal(sets(service, a)[0].manifest.reason, 'shutdown');
});

test('Von Hand erstellte und Sicherheitskopien sind geschützt; Schutz lässt die Prüfsummen gültig', async (t) => {
  const service = setup(t);
  const a = service.createDemo('A');
  await service.backup(a, 'manual');
  const [manual] = sets(service, a);
  assert.equal(manual.manifest.protected, true);
  service.protectBackup(a, manual.manifest.createdAt, false, 'Projektabnahme');
  const [released] = sets(service, a);
  assert.equal(released.valid, true);
  assert.equal(released.manifest.protected, false);
  assert.equal(released.manifest.description, 'Projektabnahme');
  await service.remove(a);
  assert.equal(sets(service, a)[0].manifest.reason, 'pre-delete');
  assert.equal(sets(service, a)[0].manifest.protected, true);
});

test('Fehlgeschlagene Sicherheitssicherung verhindert das Löschen und bleibt sichtbar', async (t) => {
  const service = setup(t);
  const a = service.createDemo('A');
  mkdirSync(service.backupRoot, { recursive: true });
  writeFileSync(join(service.backupRoot, 'projects'), 'keine Ordner');
  await assert.rejects(service.remove(a), /Sicherung fehlgeschlagen/);
  assert.equal(service.overview().projects.length, 1);
  assert.equal(service.health(a).backupFailed, true);
  rmSync(join(service.backupRoot, 'projects'));
  await service.backup(a);
  assert.equal(service.health(a).backupFailed, false);
});

test('Historie: vollständige Werte, Lesen kürzt nicht', () => {
  const long = 'x'.repeat(5000);
  assert.equal(entry(1, 'e', 'o', 'f', long, long).after, long);
  assert.equal(parseHistory(Array.from({ length: 2500 }, (_, i) => entry(i, 'e', 'o'))).length, 2500);
});

test('Historie liegt in Projekt- und Vollsicherung und kommt bei jeder Wiederherstellung zurück', async (t) => {
  const service = setup(t);
  const a = service.createDemo('A'), b = service.createDemo('B');
  edit(service, a, 'eins');
  edit(service, a, 'x'.repeat(3000));
  edit(service, b, 'fremd');
  const history = service.history(a);
  assert.equal(history.length, 2);
  await service.backup(a);
  await service.backup('full');

  const file = join(tempDir(), 'a.ptdb');
  service.exportProject(a, file, 'ptdb');
  assert.deepEqual(storedHistory(readMeta(file), a), history);
  assert.deepEqual([...readMeta(file).keys()].filter((k) => k.startsWith('hist:')), ['hist:' + a]);
  assert.deepEqual(service.history(service.importCopy(file)), untrusted(history), 'a copy is never a basis for a rollback');

  const point = sets(service, a)[0].manifest.createdAt;
  const stored = service.backupFile(a, point);
  edit(service, a, 'drei');
  await service.restoreReplace(stored);
  const after = service.history(a);
  assert.deepEqual(after.slice(0, 2), history);
  assert.deepEqual(after.slice(2).map((e) => e.event), ['Wert geändert', 'Sicherung wiederhergestellt']);

  const full = sets(service, 'full')[0].manifest.createdAt;
  await service.remove(a);
  assert.deepEqual(service.history(a), []);
  assert.equal(service.restoreMissing(full), 1);
  assert.deepEqual(service.history(a), history);
});

test('Kürzere Aufbewahrung braucht eine Bestätigung', async (t) => {
  const service = setup(t);
  const a = service.createDemo('A');
  const dir = dirOf(service, a);
  // two sets, aged to two different weeks (one after the other, so the retention does not thin them first)
  for (const age of [21, 14]) {
    await service.backup(a);
    const set = listSets(dir)[0], at = new Date(Date.now() - age * 86_400_000);
    writeFileSync(set.path, JSON.stringify({ ...JSON.parse(readFileSync(set.path, 'utf8')), createdAt: at.toISOString(), day: at.toISOString().slice(0, 10) }));
  }
  const shorter = { ...DEFAULT_POLICY, retention: { hourlyHours: 0, dailyDays: 5, weeklyWeeks: 0, monthlyMonths: 0 } };
  assert.deepEqual(await service.setBackupSettings(shorter), { saved: false, affected: 1, entries: 0 });
  assert.equal(service.backupSettings().retention.monthlyMonths, 12);
  assert.equal((await service.setBackupSettings(shorter, true)).saved, true);
  assert.equal(listSets(dir).length, 2, 'saving settings deletes nothing');
});
