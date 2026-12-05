import { randomUUID } from 'node:crypto';
import { join, resolve } from 'node:path';
import { existsSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { demoData } from '../domain/demo.js';
import type { ProjectData, Step } from '../domain/model.js';
import { addColumn, addObject, applyRules, hasConditionalCycle, renameFields } from '../domain/schema-ops.js';
import { canChange, metrics, missingReasons, overdueSteps, satisfied, violations } from '../domain/rules.js';
import { validate } from '../domain/validate.js';
import { canonical, kindOf, todayKey } from '../domain/values.js';
import { backupAll, backupProject, listSets, mirrorSet, projectDir } from './backup.js';
import { explain } from './errors.js';
import { readMeta, readPtdb, readUntrusted, writePtdb } from './ptdb.js';
import { excelRows, xlsx } from './xlsx.js';
import { Repository } from './repository.js';

const MAX_JSON = 50_000_000; // deliberately above the PoC's 10 MB (finding B4)
const DEBOUNCE_MS = 45_000;

const text = (v: unknown, max = 10_000): string => {
  if (typeof v !== 'string' || v.length > max) throw Error('Ungültige Eingabe.');
  return v;
};
const index = (v: unknown): number => {
  if (!Number.isInteger(v) || (v as number) < 0) throw Error('Ungültige Eingabe.');
  return v as number;
};

export class AppService {
  readonly repo: Repository;
  private readonly defaultRoot: string;
  private readonly timers = new Map<string, NodeJS.Timeout>();
  private queue: Promise<unknown> = Promise.resolve();
  private readonly debounceMs: number;

  constructor(dataDir: string, debounceMs = DEBOUNCE_MS) {
    this.debounceMs = debounceMs;
    this.repo = new Repository(join(dataDir, 'prozesstracking.db'));
    this.defaultRoot = join(dataDir, 'Backups');
  }

  // Failures survive a restart until the next success.
  private error(key: string): string | null { return this.repo.meta('error:' + key) || null; }
  private setError(key: string, message: string | null) { this.repo.setMeta('error:' + key, message ?? ''); }

  get backupRoot() { return this.repo.meta('backup_root') ?? this.defaultRoot; }

  get mirrorRoot() { return this.repo.meta('mirror_root') || null; }

  settings() {
    const theme = this.repo.meta('theme') ?? 'system';
    return { theme, fontScale: Number(this.repo.meta('font_scale') ?? 100), backupRoot: this.backupRoot, mirrorRoot: this.mirrorRoot };
  }
  setAppearance(theme: unknown, fontScale: unknown) {
    if (!['system', 'light', 'dark'].includes(theme as string) || ![100, 125, 150].includes(fontScale as number)) throw Error('Ungültige Eingabe.');
    this.repo.setMeta('theme', theme as string);
    this.repo.setMeta('font_scale', String(fontScale));
    this.changed();
  }

  overview() {
    const today = todayKey();
    return {
      fullBackupError: this.error('full'),
      projects: this.repo.list().map((info) => {
        const data = this.repo.data(info.uuid);
        const m = data.rows.map((r) => metrics(data, r, today));
        let openSteps = 0, blockedSteps = 0, overdue = 0;
        for (const r of data.rows) {
          for (const t of data.steps) {
            if (!t.required || satisfied(data, r, t.col)) continue;
            openSteps++;
            if (missingReasons(data, r, t, today).length) blockedSteps++;
          }
          overdue += overdueSteps(data, r, today).length;
        }
        return {
          ...info,
          objects: data.rows.length,
          progress: m.length ? Math.round(m.reduce((a, x) => a + x.progress, 0) / m.length) : 0,
          openSteps, blockedSteps, overdue,
          backupError: this.error(info.uuid),
          mirrorState: this.mirrorState(info.uuid),
        };
      }),
    };
  }

  private mirrorState(uuid: string): string | null {
    if (!this.mirrorRoot) return null;
    return this.error('mirror:' + uuid) ?? (this.repo.meta('mirror:' + uuid) ? 'In Zielordner geschrieben (Synchronisierung nicht prüfbar)' : 'Noch nicht in den Zielordner geschrieben');
  }

  open(uuid: unknown) {
    const id = text(uuid, 36);
    return { info: this.repo.info(id), data: this.repo.data(id), backupError: this.error(id) };
  }

  private created(uuid: string) { this.changed(uuid); return uuid; }

  createDemo(name: unknown) { return this.created(this.repo.create(text(name), demoData()).uuid); }

  importJson(path: string, name: unknown) {
    if (statSync(path).size > MAX_JSON) throw Error('Backup zu groß (max. 50 MB).');
    let data: ProjectData;
    try { data = validate(JSON.parse(readFileSync(path, 'utf8').replace(/^﻿/, ''))); }
    catch (e) { throw Error('Backup nicht lesbar: ' + (e as Error).message); }
    return this.created(this.repo.create(text(name), data).uuid);
  }

  rename(uuid: unknown, name: unknown) { const id = text(uuid, 36); this.repo.rename(id, text(name)); this.changed(id); }
  archive(uuid: unknown, archived: unknown) { const id = text(uuid, 36); this.repo.setArchived(id, archived === true); this.changed(id); }
  duplicate(uuid: unknown) {
    const id = text(uuid, 36);
    return this.created(this.repo.create((this.repo.info(id).name + ' (Kopie)').slice(0, 120), this.repo.data(id), id).uuid);
  }

  /** Deletion happens only after a successful backup of the current state. */
  async remove(uuid: unknown) {
    const id = text(uuid, 36);
    await this.backup(id);
    this.cancel(id);
    this.repo.remove(id);
    this.setError(id, null);
    this.changed();
  }

  setValue(uuid: unknown, row: unknown, col: unknown, raw: unknown) {
    const id = text(uuid, 36), r = index(row), c = index(col);
    const data = this.repo.data(id);
    const values = data.rows[r];
    if (!values || c >= data.headers.length || c === data.id) throw Error('Dieses Feld kann nicht geändert werden.');
    const step = data.steps.find((t) => t.col === c);
    const value = step ? canonical(kindOf(step), text(raw)) : text(raw);
    if (!canChange(data, values, c, value)) {
      const next = values.slice();
      next[c] = value;
      const reasons = data.steps.flatMap((t) => missingReasons(data, next, t).map((x) => data.headers[t.col] + ': ' + x));
      throw Error('Änderung nicht zulässig. ' + (reasons.slice(0, 5).join(' · ') || 'Wert oder Pflichtregel prüfen.'));
    }
    this.repo.setCell(id, r, c, value);
    this.changed(id);
    return { revision: this.repo.info(id).revision, conflicts: violations(data, data.rows[r]!.map((v, i) => (i === c ? value : v))).length };
  }

  private update(uuid: unknown, revision: unknown, change: (data: ProjectData) => ProjectData) {
    const id = text(uuid, 36);
    const info = this.repo.info(id);
    const next = this.repo.replace(id, info.name, change(this.repo.data(id)), index(revision));
    this.changed(id);
    return { revision: next.revision };
  }

  addObject(uuid: unknown, revision: unknown, id: unknown, label: unknown) {
    return this.update(uuid, revision, (d) => addObject(d, text(id, 200), text(label, 500)));
  }
  addColumn(uuid: unknown, revision: unknown, name: unknown, role: unknown) {
    return this.update(uuid, revision, (d) => addColumn(d, text(name, 200), role as 'data' | 'step'));
  }
  renameFields(uuid: unknown, revision: unknown, names: unknown) {
    return this.update(uuid, revision, (d) => renameFields(d, names as string[]));
  }
  setLayout(uuid: unknown, revision: unknown, layout: unknown) {
    return this.update(uuid, revision, (d) => {
      const next = { ...d };
      if (layout === null) delete next.layout;
      else next.layout = layout as NonNullable<ProjectData['layout']>;
      return next;
    });
  }
  /** Without confirmation, rules that create conflicts or mutual blocking are only reported. */
  saveRules(uuid: unknown, revision: unknown, steps: unknown, confirmed: unknown) {
    if (!Array.isArray(steps)) throw Error('Ungültige Eingabe.');
    const data = this.repo.data(text(uuid, 36));
    const result = applyRules(data, steps as Step[]);
    const cycle = hasConditionalCycle(result.data);
    if ((result.conflicts || cycle) && confirmed !== true) return { saved: false, conflicts: result.conflicts, cycle };
    this.update(uuid, revision, () => result.data);
    return { saved: true, conflicts: result.conflicts, cycle };
  }

  /** Creates a project from data mapped by the Excel import in the renderer. */
  createFromImport(name: unknown, data: unknown) { return this.created(this.repo.create(text(name), validate(data)).uuid); }

  // --- backups -------------------------------------------------------------

  private cancel(key: string) { clearTimeout(this.timers.get(key)); this.timers.delete(key); }

  /** Debounced from the first unsaved change, so continuous typing cannot postpone the backup. */
  private changed(uuid?: string) {
    for (const key of uuid ? [uuid, 'full'] : ['full']) {
      if (this.timers.has(key)) continue;
      const timer = setTimeout(() => { this.timers.delete(key); void this.backup(key).catch(() => {}); }, this.debounceMs);
      timer.unref();
      this.timers.set(key, timer);
    }
  }

  /** Runs backups one after another and records failures so they stay visible. */
  backup(key: unknown): Promise<void> {
    const id = text(key, 36);
    const run = this.queue.then(async () => {
      this.cancel(id);
      try {
        if (id === 'full') await backupAll(this.repo, this.backupRoot);
        else await backupProject(this.repo, this.backupRoot, id);
        this.setError(id, null);
        if (id !== 'full') this.mirror(id);
      } catch (e) {
        const message = 'Sicherung fehlgeschlagen: ' + explain(e);
        this.setError(id, message);
        throw Error(message);
      }
    });
    this.queue = run.catch(() => {});
    return run;
  }

  /** A failing mirror never affects the local backup; it is retried by flush(). */
  private mirror(uuid: string) {
    if (!this.mirrorRoot) return;
    try {
      mirrorSet(projectDir(this.backupRoot, uuid), this.mirrorRoot, this.repo.info(uuid).name, uuid);
      this.repo.setMeta('mirror:' + uuid, String(this.repo.info(uuid).revision));
      this.setError('mirror:' + uuid, null);
    } catch (e) {
      this.setError('mirror:' + uuid, 'Zielordner: ' + explain(e) + ' Neuer Versuch folgt.');
    }
  }

  async setMirrorRoot(path: string | null) {
    this.repo.setMeta('mirror_root', path ? resolve(path) : '');
    for (const p of this.repo.list()) {
      this.repo.setMeta('mirror:' + p.uuid, '');
      this.setError('mirror:' + p.uuid, null);
      if (path) await this.backup(p.uuid).catch(() => {});
    }
  }

  retryMirror() {
    for (const p of this.repo.list()) {
      if (this.repo.meta('mirror:' + p.uuid) !== String(p.revision) && p.backupRevision === p.revision) this.mirror(p.uuid);
    }
  }

  /** On project switch, quit and periodically: backs up what changed and creates the daily restore point. */
  async flush(): Promise<string[]> {
    this.retryMirror();
    const today = todayKey();
    const stale = (at: string | null) => !at || todayKey(new Date(at)) !== today;
    const keys = this.repo.list()
      .filter((p) => p.backupRevision !== p.revision || (!p.archivedAt && stale(p.lastBackupAt)))
      .map((p) => p.uuid);
    if (keys.length || this.timers.has('full') || stale(listSets(join(this.backupRoot, 'full'))[0]?.manifest.createdAt ?? null)) keys.push('full');
    const failed: string[] = [];
    for (const key of keys) await this.backup(key).catch((e) => failed.push((e as Error).message));
    return failed;
  }

  async setBackupRoot(path: string) {
    this.repo.setMeta('backup_root', resolve(path));
    for (const p of this.repo.list()) await this.backup(p.uuid).catch(() => {});
    await this.backup('full').catch(() => {});
  }

  /** Restore points of all projects, including deleted ones. */
  restorePoints() {
    const dir = join(this.backupRoot, 'projects');
    const projects = existsSync(dir) ? readdirSync(dir).filter((n) => /^[0-9a-f-]{36}$/.test(n)) : [];
    const known = new Set(this.repo.list().map((p) => p.uuid));
    const points = projects.flatMap((uuid) => listSets(join(dir, uuid)).map((s) => ({
      uuid, deleted: !known.has(uuid), createdAt: s.manifest.createdAt, revision: s.manifest.revision, projectName: s.manifest.projectName, valid: s.valid,
    })));
    const full = listSets(join(this.backupRoot, 'full')).map((s) => ({ createdAt: s.manifest.createdAt, valid: s.valid }));
    return { points: points.sort((a, b) => b.createdAt.localeCompare(a.createdAt)), full };
  }

  private setFile(dir: string, createdAt: unknown, ext: string): string {
    const set = listSets(dir).find((s) => s.manifest.createdAt === createdAt);
    const file = set?.valid ? set.manifest.files.find((f) => f.name.endsWith(ext)) : undefined;
    if (!file) throw Error('Sicherung fehlt oder ist beschädigt.');
    return join(dir, file.name);
  }

  backupFile(uuid: unknown, createdAt: unknown): string {
    const id = text(uuid, 36);
    if (!/^[0-9a-f-]{36}$/.test(id)) throw Error('Ungültige Eingabe.');
    return this.setFile(projectDir(this.backupRoot, id), createdAt, '.ptdb');
  }

  /** Adds projects from a full backup that no longer exist. Existing projects are never touched. */
  restoreMissing(createdAt: unknown) {
    const known = new Set(this.repo.list().map((p) => p.uuid));
    const missing = readUntrusted(this.setFile(join(this.backupRoot, 'full'), createdAt, '.db')).filter((p) => !known.has(p.info.uuid));
    for (const p of missing) {
      this.repo.restore(p.info, p.data);
      this.changed(p.info.uuid);
    }
    return missing.length;
  }

  preview(path: string) {
    const { info, data } = readPtdb(path);
    return { name: info.name, uuid: info.uuid, revision: info.revision, updatedAt: info.updatedAt, objects: data.rows.length, steps: data.steps.length };
  }

  importCopy(path: string) {
    const { info, data } = readPtdb(path);
    return this.created(this.repo.create((info.name + ' (Import)').slice(0, 120), data, info.uuid).uuid);
  }

  /** Explicitly confirmed replacement of the project with the same ID, after backing it up. */
  async restoreReplace(path: string) {
    const { info, data } = readPtdb(path);
    if (this.repo.list().some((p) => p.uuid === info.uuid)) {
      await this.backup(info.uuid);
      // Re-read: rotation may have removed the chosen same-day set, the content is already in memory.
      this.repo.replace(info.uuid, info.name, data);
    } else throw Error('Kein Projekt mit dieser ID vorhanden. Bitte als Kopie importieren.');
    this.changed(info.uuid);
    return info.uuid;
  }

  /** Manual export of exactly one project; never part of rotation. */
  exportProject(uuid: unknown, path: string, format: 'xlsx' | 'ptdb') {
    const id = text(uuid, 36);
    const info = this.repo.info(id), data = this.repo.data(id);
    const tmp = path + '.' + randomUUID().slice(0, 8) + '.tmp'; // never an existing file of the user
    try {
      if (format === 'ptdb') writePtdb(tmp, info, data);
      else writeFileSync(tmp, xlsx(excelRows(data)));
      renameSync(tmp, path);
    } catch (e) {
      throw Error('Export fehlgeschlagen: ' + explain(e));
    } finally {
      rmSync(tmp, { force: true });
    }
  }

  /** Restores settings only. Folders are taken over only if they exist on this computer. */
  restoreSettings(createdAt: unknown): string[] {
    const meta = readMeta(this.setFile(join(this.backupRoot, 'full'), createdAt, '.db'));
    const skipped: string[] = [];
    const theme = meta.get('theme'), scale = Number(meta.get('font_scale') ?? 100);
    if (theme) this.setAppearance(theme, scale);
    for (const [key, label] of [['backup_root', 'Sicherungsordner'], ['mirror_root', 'Zielordner']] as const) {
      const path = meta.get(key);
      if (!path) continue;
      if (existsSync(path) && statSync(path).isDirectory()) this.repo.setMeta(key, path);
      else skipped.push(label + ' nicht vorhanden: ' + path);
    }
    this.changed();
    return skipped;
  }

  close() {
    for (const key of [...this.timers.keys()]) this.cancel(key);
    this.repo.close();
  }
}
