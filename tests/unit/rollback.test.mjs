// Field rollback, history limit, paged history and backup status (QW-08 to QW-13).
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { DEFAULT_POLICY } from '../../dist/domain/backup-policy.js';
import { entry } from '../../dist/domain/v2/history.js';
import { pageHistory } from '../../dist/domain/v2/history-view.js';
import { AppService } from '../../dist/service/app-service.js';
import { listSets, projectDir } from '../../dist/service/backup.js';
import { tempDir } from './helpers.mjs';

function setup(t) {
  const service = new AppService(tempDir(), 3_600_000);
  t.after(() => service.close());
  const uuid = service.createDemo('A');
  const { data } = service.open(uuid);
  const free = data.headers.map((_, c) => c).filter((c) => c !== data.id && !data.steps.some((s) => s.col === c) && !data.defs?.fields.some((f) => f.col === c));
  const value = (row, col) => service.open(uuid).data.rows[row][col];
  const entries = () => service.listHistory(uuid).entries;
  return { service, uuid, col: free[0], other: free[1], value, entries };
}

test('eigene Eingabe wird als neue Änderung zurückgesetzt, mit Sicherheitskopie', async (t) => {
  const { service, uuid, col, other, value, entries } = setup(t);
  const former = value(0, col);
  service.setValue(uuid, 0, col, 'neu');
  service.setValue(uuid, 0, other, 'anderes Feld');
  const target = entries().find((e) => e.after === 'neu');
  assert.equal(target.rollback, true);
  const preview = service.previewRollback(uuid, target.id);
  assert.deepEqual([preview.current, preview.target], ['neu', former]);
  await service.rollbackValue(uuid, target.id, preview.projectRevision);
  assert.equal(value(0, col), former);
  const [last] = entries();
  assert.deepEqual([last.event, last.rollbackOf], ['Zurückgesetzt', target.id]);
  assert.ok(entries().some((e) => e.id === target.id), 'the original entry stays');
  assert.equal(listSets(projectDir(service.backupRoot, uuid))[0].manifest.reason, 'pre-rollback');
});

test('spätere Änderung desselben Felds sperrt, auch wenn der Wert wieder gleich ist', async (t) => {
  const { service, uuid, col, entries } = setup(t);
  for (const v of ['erledigt', 'offen', 'erledigt']) service.setValue(uuid, 0, col, v);
  const [newest, , oldest] = entries();
  assert.equal(oldest.after, newest.after);
  assert.equal(oldest.rollback, false);
  assert.match(oldest.reason, /erneut geändert/);
  assert.throws(() => service.previewRollback(uuid, oldest.id), /erneut geändert/);
});

test('veraltete Vorschau, fehlgeschlagene Sicherung und fehlgeschlagene Historie ändern nichts', async (t) => {
  const { service, uuid, col, other, value, entries } = setup(t);
  service.setValue(uuid, 0, col, 'neu');
  const target = entries()[0];
  const { projectRevision } = service.previewRollback(uuid, target.id);
  service.setValue(uuid, 0, other, 'dazwischen');
  await assert.rejects(service.rollbackValue(uuid, target.id, projectRevision), /inzwischen geändert/);

  const revision = service.open(uuid).info.revision;
  service.fault = (point) => { if (point === 'value-inside') throw Error('Abbruch'); };
  await assert.rejects(service.rollbackValue(uuid, target.id, revision), /Abbruch/);
  assert.equal(value(0, col), 'neu');
  assert.equal(entries()[0].event, 'Wert geändert');
  service.fault = undefined;

  const blocked = tempDir();
  mkdirSync(blocked, { recursive: true });
  writeFileSync(join(blocked, 'projects'), 'keine Ordner');
  service.repo.setMeta('backup_root', blocked);
  await assert.rejects(service.rollbackValue(uuid, target.id, revision), /Sicherung fehlgeschlagen/);
  assert.equal(value(0, col), 'neu');
});

test('Umbenennen des Felds behält die Zuordnung; Kopien und Alteinträge sind nicht zurücksetzbar', async (t) => {
  const { service, uuid, col, value, entries } = setup(t);
  service.setValue(uuid, 0, col, 'neu');
  const { data, info } = service.open(uuid);
  service.renameFields(uuid, info.revision, data.headers.map((h, c) => (c === col ? 'Umbenannt' : h)));
  const target = entries().find((e) => e.after === 'neu');
  assert.equal(service.previewRollback(uuid, target.id).field, 'Umbenannt');

  const file = join(tempDir(), 'a.ptdb');
  service.exportProject(uuid, file, 'ptdb');
  const copy = service.importCopy(file);
  assert.equal(service.listHistory(copy).entries[0].rollback, false);

  service.repo.setMeta('hist:' + uuid, JSON.stringify([{ revision: 1, at: new Date().toISOString(), event: 'Wert geändert', object: data.rows[0][data.id], field: 'Umbenannt', before: 'x', after: value(0, col) }]));
  assert.equal(entries()[0].status, 'ältere Version');
  assert.equal(entries()[0].rollback, false);
});

test('Historie: Seiten und Filter', () => {
  const list = Array.from({ length: 120 }, (_, i) => entry(i, i % 2 ? 'Wert geändert' : 'Objekt angelegt', 'OBJ-' + i, 'Feld', '', 'Wert ' + i, `2026-01-0${1 + (i % 3)}T12:00:00.000Z`));
  const day = (iso) => iso.slice(0, 10);
  const first = pageHistory(list, {}, day);
  assert.deepEqual([first.entries.length, first.pages, first.entries[0].revision], [50, 3, 119]);
  assert.equal(pageHistory(list, { page: 99, size: 25 }, day).page, 5);
  assert.equal(pageHistory(list, { event: 'Wert geändert' }, day).found, 60);
  assert.equal(pageHistory(list, { from: '2026-01-02', to: '2026-01-02' }, day).found, 40);
  assert.equal(pageHistory(list, { revision: '7' }, day).found, 1);
  assert.equal(pageHistory(list, { query: 'wert 11' }, day).found, 11);
});

test('kleinere Historiengrenze: erst Bestätigung und Sicherung, dann Kürzung mit Zählung', async (t) => {
  const { service, uuid, col } = setup(t);
  service.repo.setMeta('hist:' + uuid, JSON.stringify(Array.from({ length: 2100 }, (_, i) => entry(i, 'e', 'o'))));
  const smaller = { ...DEFAULT_POLICY, historyLimit: 2000 };
  assert.deepEqual(await service.setBackupSettings(smaller), { saved: false, affected: 0, entries: 100 });
  assert.equal(service.history(uuid).length, 2100);
  await service.setBackupSettings(smaller, true);
  assert.equal(service.history(uuid).length, 2000);
  assert.equal(service.listHistory(uuid).removed, 100);
  assert.equal(listSets(projectDir(service.backupRoot, uuid))[0].manifest.reason, 'pre-trim');
  service.setValue(uuid, 0, col, 'neu');
  assert.equal(service.listHistory(uuid).removed, 101);
});

test('Status und Vorschau einer Sicherung', async (t) => {
  const { service, uuid, col } = setup(t);
  assert.equal(service.backupStatus().state, 'Änderungen noch nicht gesichert');
  service.setValue(uuid, 0, col, 'gesichert');
  await service.flush();
  const status = service.backupStatus(uuid);
  assert.equal(status.state, 'Sicherung erfolgreich');
  assert.ok(status.sets >= 2 && status.backupBytes > 0 && status.history.entries === 1);

  const path = service.backupFile(uuid, listSets(projectDir(service.backupRoot, uuid))[0].manifest.createdAt);
  service.setValue(uuid, 0, col, 'danach');
  const before = service.repo.fingerprint();
  const preview = service.preview(path);
  assert.equal(preview.history.entries, 1);
  assert.deepEqual(preview.compare.values[0].slice(2), ['gesichert', 'danach']);
  assert.equal(service.backupHistory(path).entries[0].rollback, false);
  assert.equal(service.repo.fingerprint(), before, 'looking changes nothing');
});
