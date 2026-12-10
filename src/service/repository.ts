import { createHash, randomUUID } from 'node:crypto';
import { existsSync } from 'node:fs';
import { DatabaseSync, type SQLInputValue } from 'node:sqlite';
import type { Gate, Issued, ProjectData, Step } from '../domain/model.js';
import { validate } from '../domain/validate.js';
import type { StatusEvent } from '../domain/v2/relations.js';
import { APPLICATION_ID, checkDatabase, createSchema, migrate, transaction } from './schema.js';

export interface ProjectInfo {
  uuid: string; name: string; revision: number; createdAt: string; updatedAt: string;
  archivedAt: string | null; originUuid: string | null; lastBackupAt: string | null; backupRevision: number | null;
}

const toInfo = (r: any): ProjectInfo => ({
  uuid: r.uuid, name: r.name, revision: r.revision, createdAt: r.created_at, updatedAt: r.updated_at,
  archivedAt: r.archived_at, originUuid: r.origin_uuid, lastBackupAt: r.last_backup_at, backupRevision: r.backup_revision,
});

export function cleanName(name: unknown): string {
  const n = typeof name === 'string' ? name.trim() : '';
  if (!n || n.length > 120) throw Error('Projektname: 1 bis 120 Zeichen.');
  return n;
}

/** Writes a complete project. Must run inside a transaction. */
/** Identities to keep when a project is rewritten: field uuids by new position, object uuids by new row position (undefined = new). */
export interface Keep { fields: (string | undefined)[]; objects: (string | undefined)[] }

/**
 * Matches the rewritten project with the stored one so that uuids survive structural edits (ADR 0018).
 * Same name (object id) first; otherwise only an unambiguous single rename at the same position keeps the uuid. Everything else is new.
 */
export function keepIdentities(db: DatabaseSync, uuid: string, next: ProjectData): Keep {
  const match = <T extends { key: string; at: number; uuid: string }>(old: T[], keys: string[]) => {
    const byKey = new Map(old.map((o) => [o.key, o]));
    const out: (string | undefined)[] = keys.map((k) => byKey.get(k)?.uuid);
    // A rename is only recognised when it is unambiguous: exactly one old key vanished and exactly one new key appeared, at the same position.
    const vanished = old.filter((o) => !keys.includes(o.key)), fresh = keys.map((k, i) => ({ k, i })).filter(({ k }) => !byKey.has(k));
    if (vanished.length === 1 && fresh.length === 1 && vanished[0]!.at === fresh[0]!.i) out[fresh[0]!.i] = vanished[0]!.uuid;
    return out;
  };
  const fields = db.prepare('SELECT uuid, position AS at, name AS key FROM field WHERE project_uuid = ?').all(uuid) as { uuid: string; at: number; key: string }[];
  const objects = db.prepare('SELECT uuid, position AS at, external_id AS key FROM object WHERE project_uuid = ?').all(uuid) as { uuid: string; at: number; key: string }[];
  return { fields: match(fields, next.headers), objects: match(objects, next.rows.map((r) => r[next.id]!.trim())) };
}

/** Stores events; object and field uuid are looked up, so the rows of the project must already exist. */
function addEvents(db: DatabaseSync, p: string, events: StatusEvent[]): void {
  const put = db.prepare('INSERT INTO status_event VALUES (?,?,(SELECT uuid FROM object WHERE project_uuid = ? AND external_id = ?),(SELECT uuid FROM field WHERE project_uuid = ? AND position = ?),?,?,?,?,?,?,?)');
  for (const e of events) put.run(p, e.id ?? randomUUID(), p, e.object, p, e.col, e.object, e.col, e.before, e.after, e.at, e.revision ?? null, e.source ?? 'Import');
}
/** The events of a project; a renamed object or a moved field is resolved through its uuid. */
function readEvents(db: DatabaseSync, uuid: string): StatusEvent[] {
  return db.prepare(`SELECT e.event_uuid AS id, COALESCE(o.external_id, e.object) AS object, COALESCE(f.position, e.col) AS col, e.before, e.after, e.at, e.revision, e.source
    FROM status_event e LEFT JOIN object o ON o.uuid = e.object_uuid AND o.project_uuid = e.project_uuid LEFT JOIN field f ON f.uuid = e.field_uuid AND f.project_uuid = e.project_uuid
    WHERE e.project_uuid = ? ORDER BY e.at, e.rowid`).all(uuid).map((r: any) => ({ id: r.id, object: String(r.object).trim(), col: r.col, before: r.before, after: r.after, at: r.at, ...(r.revision === null ? {} : { revision: r.revision }), source: r.source }));
}

/** `events`: false when the stored events are kept (a normal content change). */
export function insertProject(db: DatabaseSync, info: ProjectInfo, input: ProjectData, keep?: Keep, events = true): void {
  const data = validate(input);
  const statements = new Map<string, ReturnType<DatabaseSync['prepare']>>();
  const run = (sql: string, ...args: SQLInputValue[]) => {
    let statement = statements.get(sql);
    if (!statement) statements.set(sql, (statement = db.prepare(sql)));
    statement.run(...args);
  };
  const p = info.uuid;
  run('INSERT INTO project VALUES (?,?,?,?,?,?,?,?,?,?,?)', p, info.name, info.archivedAt, info.revision, info.createdAt,
    info.updatedAt, info.originUuid, data.id, data.label, info.lastBackupAt, info.backupRevision);
  const fields = data.headers.map((_, i) => keep?.fields[i] ?? randomUUID());
  data.headers.forEach((name, i) => {
    const excel = data.excelColumns?.[i];
    const at = data.layout?.findIndex((l) => l.col === i) ?? -1;
    const layout = at < 0 ? undefined : data.layout![at];
    run('INSERT INTO field VALUES (?,?,?,?,?,?,?,?,?)', fields[i]!, p, i, name, excel?.index ?? null, excel?.header ?? null,
      layout ? at : null, layout?.group ?? null, layout?.width ?? null);
  });
  data.steps.forEach((t, i) => run('INSERT INTO step VALUES (?,?,?,?,?,?)', p, fields[t.col]!, i, t.required ? 1 : 0, t.kind ?? null, t.gates ? 1 : 0));
  for (const t of data.steps) {
    t.deps.forEach((d, i) => run('INSERT INTO dependency VALUES (?,?,?,?)', p, fields[t.col]!, i, fields[d]!));
    (t.gates ?? []).forEach((g, i) => run('INSERT INTO gate VALUES (?,?,?,?,?,?,?,?,?)', p, fields[t.col]!, i, fields[g.source]!, g.op,
      g.expected ?? null, g.compare == null ? null : fields[g.compare] ?? null, g.whenDate == null ? null : fields[g.whenDate]!,
      Number.isInteger(g.days) ? g.days! : null));
  }
  if (data.help) run('INSERT INTO meta VALUES (?,?) ON CONFLICT(key) DO UPDATE SET value = excluded.value', 'help:' + p, JSON.stringify(data.help));
  else run('DELETE FROM meta WHERE key = ?', 'help:' + p);
  if (data.entry) run('INSERT INTO meta VALUES (?,?) ON CONFLICT(key) DO UPDATE SET value = excluded.value', 'entry:' + p, JSON.stringify(data.entry));
  else run('DELETE FROM meta WHERE key = ?', 'entry:' + p);
  if (data.defs) run('INSERT INTO meta VALUES (?,?) ON CONFLICT(key) DO UPDATE SET value = excluded.value', 'defs:' + p, JSON.stringify(data.defs));
  else run('DELETE FROM meta WHERE key = ?', 'defs:' + p);
  const { statusLog, ...rel } = data.rel ?? ({} as NonNullable<ProjectData['rel']>);
  if (data.rel) run('INSERT INTO meta VALUES (?,?) ON CONFLICT(key) DO UPDATE SET value = excluded.value', 'rel:' + p, JSON.stringify(rel));
  else run('DELETE FROM meta WHERE key = ?', 'rel:' + p);
  if (data.issued?.length) run('INSERT INTO meta VALUES (?,?) ON CONFLICT(key) DO UPDATE SET value = excluded.value', 'iss:' + p, JSON.stringify(data.issued));
  // an absent list never deletes what is stored: the baseline of an open delegation must not get lost by a code path that did not carry it
  const object = db.prepare('INSERT INTO object VALUES (?,?,?,?)');
  const cell = db.prepare('INSERT INTO cell VALUES (?,?,?,?)');
  const used = new Set<string>();
  data.rows.forEach((row, i) => {
    const uuid = keep?.objects[i] ?? randomUUID();
    used.add(uuid);
    object.run(uuid, p, i, row[data.id]!.trim());
    row.forEach((value, c) => cell.run(p, uuid, fields[c]!, value));
  });
  // like the delegations, an absent trash never deletes the stored one; an object that is back is no longer in it
  const stored = data.trash ?? JSON.parse(String(db.prepare('SELECT value FROM meta WHERE key = ?').get('trash:' + p)?.['value'] ?? '[]')) as NonNullable<ProjectData['trash']>;
  const trash = stored.filter((t) => !used.has(t.uuid));
  if (trash.length) run('INSERT INTO meta VALUES (?,?) ON CONFLICT(key) DO UPDATE SET value = excluded.value', 'trash:' + p, JSON.stringify(trash));
  else run('DELETE FROM meta WHERE key = ?', 'trash:' + p);
  if (events) {
    db.prepare('DELETE FROM status_event WHERE project_uuid = ?').run(p);
    addEvents(db, p, statusLog ?? []);
  }
}

export function readInfo(db: DatabaseSync, uuid: string): ProjectInfo {
  const r = db.prepare('SELECT * FROM project WHERE uuid = ?').get(uuid);
  if (!r) throw Error('Projekt nicht gefunden.');
  return toInfo(r);
}

export function readData(db: DatabaseSync, uuid: string): ProjectData {
  const all = (sql: string) => db.prepare(sql).all(uuid) as any[];
  const project = db.prepare('SELECT * FROM project WHERE uuid = ?').get(uuid) as any;
  if (!project) throw Error('Projekt nicht gefunden.');
  const fields = all('SELECT * FROM field WHERE project_uuid = ? ORDER BY position');
  const index = new Map<string, number>(fields.map((f, i) => [f.uuid, i]));
  const at = (id: string) => index.get(id)!;
  const deps = all('SELECT * FROM dependency WHERE project_uuid = ? ORDER BY position');
  const gates = all('SELECT * FROM gate WHERE project_uuid = ? ORDER BY position');
  const steps: Step[] = all('SELECT * FROM step WHERE project_uuid = ? ORDER BY position').map((t) => {
    const step: Step = { col: at(t.field_uuid), required: !!t.required, deps: deps.filter((d) => d.field_uuid === t.field_uuid).map((d) => at(d.depends_on)) };
    if (t.kind) step.kind = t.kind;
    if (t.has_gates) {
      step.gates = gates.filter((g) => g.field_uuid === t.field_uuid).map((g) => {
        const gate: Gate = { source: at(g.source_uuid), op: g.op, whenDate: g.when_uuid ? at(g.when_uuid) : null };
        if (g.expected !== null) gate.expected = g.expected;
        if (g.compare_uuid) gate.compare = at(g.compare_uuid);
        if (g.days !== null) gate.days = g.days;
        return gate;
      });
    }
    return step;
  });
  const objects = all('SELECT uuid FROM object WHERE project_uuid = ? ORDER BY position');
  const rowOf = new Map<string, string[]>(objects.map((o) => [o.uuid, Array<string>(fields.length).fill('')]));
  for (const c of all('SELECT * FROM cell WHERE project_uuid = ?')) rowOf.get(c.object_uuid)![at(c.field_uuid)] = c.value;
  const data: ProjectData = {
    version: 1, headers: fields.map((f) => f.name), id: project.id_position, label: project.label_position,
    steps, rows: objects.map((o) => rowOf.get(o.uuid)!),
  };
  if (fields.every((f) => f.excel_index !== null)) data.excelColumns = fields.map((f) => ({ index: f.excel_index, header: f.excel_header }));
  const layout = fields.map((f, col) => ({ f, col })).filter((x) => x.f.layout_position !== null).sort((a, b) => a.f.layout_position - b.f.layout_position);
  if (layout.length) data.layout = layout.map(({ f, col }) => ({ col, group: f.layout_group, width: f.layout_width }));
  const help = db.prepare('SELECT value FROM meta WHERE key = ?').get('help:' + uuid)?.['value'];
  if (typeof help === 'string') data.help = JSON.parse(help);
  const entry = db.prepare('SELECT value FROM meta WHERE key = ?').get('entry:' + uuid)?.['value'];
  if (typeof entry === 'string') data.entry = JSON.parse(entry);
  const defs = db.prepare('SELECT value FROM meta WHERE key = ?').get('defs:' + uuid)?.['value'];
  if (typeof defs === 'string') data.defs = JSON.parse(defs);
  const rel = db.prepare('SELECT value FROM meta WHERE key = ?').get('rel:' + uuid)?.['value'];
  if (typeof rel === 'string') data.rel = JSON.parse(rel);
  // schema 1 files keep the events inside the relations
  if (db.prepare("SELECT 1 FROM sqlite_schema WHERE name = 'status_event'").get()) {
    const statusLog = readEvents(db, uuid);
    if (statusLog.length) data.rel = { ...(data.rel ?? { v: 1, blocks: [], blockOf: {}, links: [] }), statusLog };
  }
  const issued = db.prepare('SELECT value FROM meta WHERE key = ?').get('iss:' + uuid)?.['value'];
  if (typeof issued === 'string') data.issued = JSON.parse(issued);
  const trash = db.prepare('SELECT value FROM meta WHERE key = ?').get('trash:' + uuid)?.['value'];
  if (typeof trash === 'string') data.trash = JSON.parse(trash);
  return validate(data);
}

/** One event for every board status that differs between the two states. */
function changedStatus(former: ProjectData, next: ProjectData, at: string, revision: number, source: string): StatusEvent[] {
  const col = former.rel?.agile?.board?.statusCol ?? next.rel?.agile?.board?.statusCol;
  if (col === undefined) return [];
  const old = new Map(former.rows.map((r) => [r[former.id]!.trim(), r[col] ?? '']));
  return next.rows.flatMap((r) => {
    const object = r[next.id]!.trim(), before = old.get(object) ?? '', after = r[col] ?? '';
    return before === after ? [] : [{ object, col, before, after, at, revision, source }];
  });
}

export class Repository {
  readonly db: DatabaseSync;

  /** Never recreates or overwrites an existing database it cannot read. */
  constructor(path: string) {
    const fresh = !existsSync(path);
    this.db = new DatabaseSync(path);
    try {
      // secure_delete overwrites removed rows, so deleted projects do not linger in free pages.
      this.db.exec('PRAGMA foreign_keys = ON; PRAGMA trusted_schema = OFF; PRAGMA secure_delete = ON');
      if (fresh) createSchema(this.db);
      else if (this.db.prepare('PRAGMA application_id').get()!['application_id'] === APPLICATION_ID) {
        // A consistent copy next to the database before any schema change.
        migrate(this.db, (from) => this.db.prepare('VACUUM INTO ?').run(`${path}.vor-migration-v${from}-${Date.now()}`));
      }
      checkDatabase(this.db);
      this.db.exec('PRAGMA journal_mode = WAL; PRAGMA synchronous = FULL');
    } catch (e) {
      this.db.close();
      throw e;
    }
  }

  close() { this.db.close(); }

  list(): ProjectInfo[] {
    return this.db.prepare('SELECT * FROM project ORDER BY name COLLATE NOCASE, created_at').all().map(toInfo);
  }
  info(uuid: string) { return readInfo(this.db, uuid); }

  /** Stores the baselines of handed-out delegations. Does not change the project revision: it is bookkeeping, not content. */
  saveIssued(uuid: string, issued: Issued[]) {
    if (!this.db.prepare('SELECT 1 FROM project WHERE uuid = ?').get(uuid)) throw Error('Projekt nicht gefunden.');
    this.db.prepare('INSERT INTO meta VALUES (?,?) ON CONFLICT(key) DO UPDATE SET value = excluded.value').run('iss:' + uuid, JSON.stringify(issued));
  }
  data(uuid: string) { return readData(this.db, uuid); }

  identities(uuid: string): { fields: [string, string][]; objects: [string, string][] } {
    const read = (sql: string) => this.db.prepare(sql).all(uuid).map((r): [string, string] => [String(r['name']), String(r['uuid'])]);
    return { fields: read('SELECT name, uuid FROM field WHERE project_uuid = ? ORDER BY position'), objects: read('SELECT external_id AS name, uuid FROM object WHERE project_uuid = ? ORDER BY position') };
  }

  /** Keeps given ids only where no other project uses them: a second copy of a project gets new ones. */
  private free(table: 'field' | 'object', ids: (string | undefined)[]): (string | undefined)[] {
    const used = this.db.prepare(`SELECT 1 FROM ${table} WHERE uuid = ?`), seen = new Set<string>();
    return ids.map((id) => (id && /^[0-9a-f-]{36}$/.test(id) && !seen.has(id) && !used.get(id) && seen.add(id) ? id : undefined));
  }

  create(name: string, data: ProjectData, originUuid: string | null = null, keep?: Keep): ProjectInfo {
    const now = new Date().toISOString();
    const info: ProjectInfo = { uuid: randomUUID(), name: cleanName(name), revision: 1, createdAt: now, updatedAt: now, archivedAt: null, originUuid, lastBackupAt: null, backupRevision: null };
    transaction(this.db, () => insertProject(this.db, info, data, keep && { fields: this.free('field', keep.fields), objects: this.free('object', keep.objects) }));
    return info;
  }

  /** Brings back a project that no longer exists, with its identity, so that repeating a restore adds nothing. */
  restore(info: ProjectInfo, data: ProjectData): void {
    transaction(this.db, () => insertProject(this.db, { ...info, lastBackupAt: null, backupRevision: null }, data));
  }

  /** Replaces content but keeps identity; the revision keeps increasing. */
  replace(uuid: string, name: string, data: ProjectData, expectedRevision?: number, also?: (info: ProjectInfo) => void, source = 'Änderung', restored?: Map<string, string>): ProjectInfo {
    return transaction(this.db, () => {
      const old = readInfo(this.db, uuid);
      if (expectedRevision !== undefined && old.revision !== expectedRevision) throw Error('Das Projekt wurde inzwischen geändert. Bitte Ansicht neu laden.');
      const info = { ...old, name: cleanName(name), revision: old.revision + 1, updatedAt: new Date().toISOString() };
      // status events are recorded here, whatever changed the value; a normal write can neither drop nor rewrite them
      const former = expectedRevision === undefined ? undefined : readData(this.db, uuid);
      const valid = validate(data);
      const keep = keepIdentities(this.db, uuid, valid);
      // objects brought back from the trash get their former identity again
      if (restored) valid.rows.forEach((r, i) => { keep.objects[i] ??= this.free('object', [restored.get(r[valid.id]!.trim())])[0]; });
      this.db.prepare('DELETE FROM project WHERE uuid = ?').run(uuid);
      // with an expected revision the events stay and grow; otherwise (restore, reset) the content brings its own
      insertProject(this.db, info, valid, keep, !former);
      if (former) addEvents(this.db, uuid, changedStatus(former, valid, info.updatedAt, info.revision, source));
      also?.(info); // further writes of the same transaction
      return info;
    });
  }

  private touch(uuid: string) {
    const result = this.db.prepare('UPDATE project SET revision = revision + 1, updated_at = ? WHERE uuid = ?').run(new Date().toISOString(), uuid);
    if (!result.changes) throw Error('Projekt nicht gefunden.');
  }

  rename(uuid: string, name: string) {
    transaction(this.db, () => {
      this.db.prepare('UPDATE project SET name = ? WHERE uuid = ?').run(cleanName(name), uuid);
      this.touch(uuid);
    });
  }

  setArchived(uuid: string, archived: boolean) {
    transaction(this.db, () => {
      this.db.prepare('UPDATE project SET archived_at = ? WHERE uuid = ?').run(archived ? new Date().toISOString() : null, uuid);
      this.touch(uuid);
    });
  }

  remove(uuid: string) {
    transaction(this.db, () => {
      this.db.prepare('DELETE FROM project WHERE uuid = ?').run(uuid);
      this.db.prepare('DELETE FROM status_event WHERE project_uuid = ?').run(uuid);
      this.db.prepare('DELETE FROM meta WHERE key IN (?, ?, ?, ?, ?, ?, ?, ?, ?)').run('hist_cut:' + uuid, 'help:' + uuid, 'entry:' + uuid, 'defs:' + uuid, 'rel:' + uuid, 'iss:' + uuid, 'hist:' + uuid, 'master_base:' + uuid, 'master_origin:' + uuid);
      this.db.prepare('DELETE FROM meta WHERE key IN (?, ?)').run('exports:' + uuid, 'trash:' + uuid);
    });
  }

  setCell(uuid: string, row: number, col: number, value: string) { this.setCells(uuid, row, [[col, value]]); }

  /** Several values of one object in one transaction and one revision; `also` writes what belongs to it. */
  setCells(uuid: string, row: number, values: [number, string][], also?: (revision: number) => void) {
    transaction(this.db, () => {
      const stored = this.meta('rel:' + uuid);
      const status = stored ? (JSON.parse(stored) as NonNullable<ProjectData['rel']>).agile?.board?.statusCol : undefined;
      for (const [col, value] of values) {
        if (col === status) {
          const data = readData(this.db, uuid), old = data.rows[row]?.[col] ?? '';
          if (old !== value) addEvents(this.db, uuid, [{ object: data.rows[row]![data.id]!.trim(), col, before: old, after: value, at: new Date().toISOString(), revision: this.info(uuid).revision + 1, source: 'Eingabe' }]);
        }
        const result = this.db.prepare(`UPDATE cell SET value = ? WHERE object_uuid = (SELECT uuid FROM object WHERE project_uuid = ? AND position = ?)
          AND field_uuid = (SELECT uuid FROM field WHERE project_uuid = ? AND position = ?)`).run(value, uuid, row, uuid, col);
        if (result.changes !== 1) throw Error('Objekt oder Feld nicht gefunden.');
      }
      this.touch(uuid);
      also?.(this.info(uuid).revision);
    });
  }

  markBackup(uuid: string, revision: number, at: string) {
    this.db.prepare('UPDATE project SET last_backup_at = ?, backup_revision = ? WHERE uuid = ?').run(at, revision, uuid);
  }

  /** Everything a full backup is made for. Bookkeeping of backups and exports is left out, so it never causes a new backup. */
  fingerprint(): string {
    const hash = createHash('sha256');
    hash.update(JSON.stringify(this.db.prepare('SELECT uuid, name, revision, archived_at FROM project ORDER BY uuid').all()));
    for (const row of this.db.prepare('SELECT key, value FROM meta ORDER BY key').all()) {
      if (!/^(error:|mirror:|master_(rev|at|hash|next|base|file):|exports:|full_fingerprint$)/.test(String(row['key']))) hash.update(JSON.stringify([row['key'], row['value']]));
    }
    return hash.digest('hex');
  }

  meta(key: string): string | null {
    return (this.db.prepare('SELECT value FROM meta WHERE key = ?').get(key)?.['value'] as string) ?? null;
  }
  setMeta(key: string, value: string) {
    this.db.prepare('INSERT INTO meta VALUES (?,?) ON CONFLICT(key) DO UPDATE SET value = excluded.value').run(key, value);
  }
}
