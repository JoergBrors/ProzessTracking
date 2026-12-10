import { impact, purgeObjects, removeObjects, restoreObjects, TRASH_LIMIT } from '../domain/trash.js';
import { convertValues } from '../domain/v2/kinds.js';
import { keepBaselines } from '../domain/v2/tracking.js';
import { importLimits, joinLong } from '../domain/v2/limits.js';
import { createHash, randomUUID } from 'node:crypto';
import { basename, join, resolve, sep } from 'node:path';
import { copyFileSync, existsSync, mkdtempSync, readdirSync, readFileSync, renameSync, rmSync, statfsSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { merge, trusted, type Returned } from '../domain/delegation.js';
import { demoData } from '../domain/demo.js';
import type { ReturnLine, DelegationStatus, EntryLayout, Issued, ProjectData, Step } from '../domain/model.js';
import { addColumn, addObject, applyRules, hasConditionalCycle, renameFields } from '../domain/schema-ops.js';
import { canChange, metrics, missingReasons, overdueSteps, satisfied, violations, waitingFor } from '../domain/rules.js';
import { validate } from '../domain/validate.js';
import { checkCell, dependencyProblems, renameEntries, type Definitions, recomputeRow, validateDefinitions, withDefaults } from '../domain/v2/definitions.js';
import { nextNumber } from '../domain/v2/numbering.js';
import { canonical, kindOf, todayKey } from '../domain/values.js';
import { DEMOS, practiceSheets, type DemoKey } from '../domain/demos.js';
import { delegationWorkbook, type Mode, type Reserved } from './delegate.js';
import { format as formatNumber, reserve as reserveNumbers } from '../domain/v2/numbering.js';
import { backupAll, backupProject, cutoffDay, expiring, listSets, mirrorSet, projectDir, protectSet, purgeMirror, purgeSets, rotate } from './backup.js';
import { parsePolicy, REASON_TEXT, validatePolicy, type BackupReason } from '../domain/backup-policy.js';
import { masterFileName, publishMaster } from './master-export.js';
import { EXCEL_PROFILES, type ExcelProfile } from '../domain/v2/excelview.js';
import { verifyMasterFile } from './master-check.js';
import { masterBook } from './master-book.js';
import { catalogDemo, CATALOG } from '../domain/v2/catalog.js';
import { append, entry, parseHistory, untrusted, type HistoryEntry } from '../domain/v2/history.js';
import { pageHistory, rollbackBlock, type HistoryFilter } from '../domain/v2/history-view.js';
import { planMerge, type MergeBase } from '../domain/v2/merge.js';
import { explain } from './errors.js';
import { readMeta, readPtdb, readUntrusted, storedHistory, writePtdb } from './ptdb.js';
import { PORTFOLIO_HEAD, portfolioCells, portfolioRow, reportOf } from '../domain/v2/reporting.js';
import { moveProblem } from '../domain/v2/agile.js';
import { validateRelations } from '../domain/v2/relations.js';
import { doubtfulValue, history, olderReturn, acceptsReturn, overview, selectObjects, type Selection } from '../domain/v2/delegations.js';
import { checkMaster, FORMAT_VERSION, type Sheets } from '../domain/v2/contract.js';
import { extendProject } from '../domain/v2/extend.js';
import { SECTIONS } from '../domain/v2/relations.js';
import { buildDesign, patchDesign } from '../domain/v2/design.js';
import { gateText } from '../domain/v2/gates.js';
import { compare as compareDrafts, map as mapDialog, move as moveDialog, newDialog, open as openDialog, record, type Dialog } from '../domain/v2/requirements.js';
import { buildDraft } from '../domain/v2/draft.js';
import { masterSheets, projectFromMaster, workColumnTypes } from '../domain/v2/master.js';
import { escape, excelRows, workbook, xlsx, zip } from './xlsx.js';
import { Repository } from './repository.js';

const MAX_JSON = 50_000_000; // deliberately above the PoC's 10 MB (finding B4)
const DEBOUNCE_MS = 45_000;
const UUID = /^[0-9a-f-]{36}$/;
const samePath = (a: string, b: string) => (process.platform === 'win32' ? resolve(a).toLowerCase() === resolve(b).toLowerCase() : resolve(a) === resolve(b));

const text = (v: unknown, max = 10_000): string => {
  if (typeof v !== 'string' || v.length > max) throw Error('Ungültige Eingabe.');
  return v;
};
const index = (v: unknown): number => {
  if (!Number.isInteger(v) || (v as number) < 0) throw Error('Ungültige Eingabe.');
  return v as number;
};


const size = (path: string) => { try { return statSync(path).size; } catch { return 0; } };
const hashOf = (data: Buffer) => createHash('sha256').update(data).digest('hex');
/** A free name next to the master file for a copy that must not be lost. */
function asideName(root: string, name: string): string {
  const stem = name.replace(/\.master\.xlsx$/i, ''), stamp = new Date().toISOString().slice(0, 19).replace(/:/g, '-');
  for (let n = 1; ; n++) { const path = join(root, `${stem} (extern ${stamp}${n > 1 ? ' ' + n : ''}).xlsx`); if (!existsSync(path)) return path; }
}
export interface Chat { /** a question that got no answer; it is sent again only when the user says so */ unfinished?: string; /** requirements dialog of this conversation */ dialog?: string; id: string; title: string; updatedAt: string; about: string; usage: { input: number; output: number; requests: number; cached?: number }; messages: unknown[]; /** a proposal not yet confirmed or discarded */ pending?: unknown }
const CHAT_LIMIT = 30;

export class AppService {
  readonly repo: Repository;
  private readonly defaultRoot: string;
  private readonly timers = new Map<string, NodeJS.Timeout>();
  private queue: Promise<unknown> = Promise.resolve();
  /** When the interval last ran (or the app started) and when the ten-minute upkeep last ran. */
  private periodicAt = Date.now();
  private upkeepAt = Date.now();
  /** Test hook: called at the interruption points of publishing a delegation file; a thrown error simulates a failure there. */
  fault?: (point: 'after-file' | 'after-prepare' | 'after-publish' | 'apply-inside' | 'value-inside' | 'trash-inside') => void;
  private readonly debounceMs: number;

  private readonly dataDir: string;
  /** Store (MSIX) build: the program data is removed with the app, so backups belong outside of it. */
  private readonly store: boolean;

  constructor(dataDir: string, debounceMs = DEBOUNCE_MS, store = false) {
    this.debounceMs = debounceMs;
    this.dataDir = dataDir;
    this.store = store;
    this.repo = new Repository(join(dataDir, 'prozesstracking.db'));
    this.defaultRoot = join(dataDir, 'Backups');
  }

  // Failures survive a restart until the next success.
  private error(key: string): string | null { return this.repo.meta('error:' + key) || null; }
  private setError(key: string, message: string | null) { this.repo.setMeta('error:' + key, message ?? ''); }

  get backupRoot() { return this.repo.meta('backup_root') ?? this.defaultRoot; }

  /** Folder of the automatic master workbooks, or null while the function is off. */
  get masterRoot() { return this.repo.meta('master_root') || null; }

  get mirrorRoot() { return this.repo.meta('mirror_root') || null; }

  settings() {
    const theme = this.repo.meta('theme') ?? 'system';
    return { theme, fontScale: Number(this.repo.meta('font_scale') ?? 100), backupRoot: this.backupRoot, mirrorRoot: this.mirrorRoot, masterRoot: this.masterRoot, excelProfile: this.excelProfile(), formerRoots: this.formerRoots(), store: this.store, dataLoss: this.dataLoss() };
  }
  /** Store build only: true while every backup lies inside the app's own data folder, which the uninstall deletes. */
  private dataLoss() {
    if (!this.store || this.mirrorRoot) return false;
    const inside = resolve(this.backupRoot).toLowerCase().startsWith(resolve(this.dataDir).toLowerCase() + sep);
    return inside || samePath(this.backupRoot, this.dataDir);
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
          const waits = waitingFor(data, r).length > 0;
          for (const t of data.steps) {
            if (!t.required || satisfied(data, r, t.col)) continue;
            openSteps++;
            if (waits || missingReasons(data, r, t, today).length) blockedSteps++;
          }
          overdue += overdueSteps(data, r, today).length;
        }
        return {
          ...info,
          demo: this.repo.meta('demo:' + info.uuid) || null,
          objects: data.rows.length,
          progress: m.length ? Math.round(m.reduce((a, x) => a + x.progress, 0) / m.length) : 0,
          openSteps, blockedSteps, overdue,
          backupError: this.error(info.uuid),
          mirrorState: this.mirrorState(info.uuid),
          master: this.masterState(info.uuid),
        };
      }),
    };
  }

  /** Backup and master workbook state of one project, shown on every view. */
  health(uuid: unknown) {
    const id = text(uuid, 36), info = this.repo.info(id), error = this.error(id), master = this.masterState(id);
    const full = this.error('full');
    const backup = error ? '⚠ Sicherung fehlgeschlagen: ' + error : full ? '⚠ Vollbackup fehlgeschlagen: ' + full : info.backupRevision === info.revision ? 'Sicherung aktuell' : 'Sicherung: Änderungen noch nicht gesichert';
    return { backup, backupFailed: !!(error || full), master: master.enabled ? 'Master-Excel: ' + master.text : '', masterFailed: master.enabled && !!master.error };
  }

  /** State of the automatic master workbook of one project. A local save is never reported as a confirmed cloud synchronisation. */
  masterState(uuid: string): { enabled: boolean; file: string | null; lastOkAt: string | null; current: boolean; error: string | null; text: string } {
    if (!this.masterRoot) return { enabled: false, file: null, lastOkAt: null, current: false, error: null, text: 'Automatischer Excel-Export ist aus' };
    const info = this.repo.info(uuid), error = this.error('master:' + uuid);
    const lastOkAt = this.repo.meta('master_at:' + uuid) || null, current = this.repo.meta('master_rev:' + uuid) === String(info.revision) && !error;
    const file = this.repo.meta('master_file:' + uuid) || null;
    const text = error ? '⚠ Excel-Stand nicht aktuell: ' + error
      : current ? 'Excel-Datei aktuell (lokal geschrieben, Synchronisierung nicht prüfbar)'
        : lastOkAt ? 'Excel-Datei folgt gleich (Änderungen noch nicht geschrieben)' : 'Excel-Datei noch nicht geschrieben';
    return { enabled: true, file, lastOkAt, current, error, text };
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

  /** Preview of a project draft: builds and checks it, writes nothing. */
  planDraft(draft: unknown) {
    const built = buildDraft(draft, todayKey());
    // the draft must survive the way through the master workbook sheets (the XLSX file itself is not written here)
    const again = projectFromMaster(masterSheets(built.data, { id: 'draft', name: built.name, revision: 1 })).data;
    const core = (d: ProjectData) => JSON.stringify([d.headers, d.rows, d.rel?.blockOf, d.rel?.links, d.rel?.risks, d.rel?.mgmt?.resources?.map((r) => r.name), d.rel?.mgmt?.assignments?.map((a) => [a.object, a.resource]), d.rel?.mgmt?.budget?.map((b) => [b.name, b.planned, b.object ?? '']), d.rel?.tracking?.milestones.map((m) => [m.name, m.due, m.objects])]);
    if (core(again) !== core(built.data)) throw Error('Entwurf: Er übersteht den Weg über die Master-Excel nicht unverändert.');
    return built;
  }
  /** A generic design (process, hybrid, agile, template); it must survive the way through the master workbook sheets. */
  planDesign(design: unknown) {
    const built = buildDesign(design, todayKey());
    const again = projectFromMaster(masterSheets(built.data, { id: 'draft', name: built.name, revision: 1 })).data;
    const core = (d: ProjectData) => JSON.stringify([d.headers, d.rows, d.steps.map((s) => [s.col, s.required, [...s.deps].sort(), s.gates ?? []]), d.rel?.blockOf, d.rel?.links, d.rel?.tracking?.milestones.map((m) => [m.name, m.due])]);
    if (core(again) !== core(built.data)) throw Error('Entwurf: Er übersteht den Weg über die Master-Excel nicht unverändert.');
    return built;
  }
  /** Stores a design as the next revision of its requirements dialog. */
  designRevision(dialogId: unknown, design: unknown) {
    let dialog = this.dialog(dialogId) ?? newDialog(randomUUID(), String((design as { name?: unknown })?.name ?? ''), 'PROCESS_CREATE', new Date().toISOString());
    let built: ReturnType<AppService['planDesign']>;
    try { built = this.planDesign(design); } catch (e) {
      // a valid former draft stays open for approval; a refused first attempt without a conversation dialog leaves nothing behind
      if (this.dialog(dialogId) && dialog.state !== 'COMMITTED' && dialog.state !== 'CANCELLED')
      this.saveDialog(record(dialog.drafts.length ? dialog : moveDialog(dialog, 'DRAFT_INVALID'), 'Entwurf', false, explain(e), new Date().toISOString()));
      throw e;
    }
    if (dialog.state === 'COMMITTED' || dialog.state === 'CANCELLED') dialog = { ...dialog, state: 'NEW' };
    const p = built.preview, former = dialog.drafts.at(-1);
    const revision = (former?.revision ?? 0) + 1;
    const summary = { Felder: p.fields.map((f) => `${f.name} (${f.type}${f.mandatory ? ', Pflicht' : ''})`), Schritte: p.steps.map((s) => s.name), Regeln: p.steps.flatMap((s) => [...s.after.map((a) => `${s.name} nach ${a}`), ...s.gates.map((g) => `${s.name}: ${g}`)]), Objekte: [String(p.objects)], Annahmen: p.assumptions };
    dialog = moveDialog(moveDialog(mapDialog(dialog, p.coverage, 'MAPPED'), 'DRAFT_GENERATED'), 'READY_FOR_REVIEW');
    dialog = record(dialog, 'Entwurf', true, `Revision ${revision}: ${p.objects} Objekte, ${p.steps.length} Schritte`, new Date().toISOString());
    this.saveDialog({ ...dialog, drafts: [...dialog.drafts, { revision, input: design, summary }].slice(-5) });
    return { preview: p, dialog: dialog.id, revision, changes: former ? compareDrafts(former.summary, summary) : [], openRequired: openDialog(dialog).filter((q) => q.priority === 'REQUIRED').map((q) => q.id) };
  }
  /** Creates the project of a confirmed design, once and only for the revision that was shown; reads it back and compares. */
  createDesign(design: unknown, dialogId: unknown, revision: unknown) {
    const dialog = this.dialog(dialogId);
    // checked before anything is created: answers given since the draft also make it outdated
    if (!dialog || dialog.state !== 'READY_FOR_REVIEW' || dialog.drafts.at(-1)?.revision !== revision) throw Error('Diese Entwurfsrevision ist nicht mehr gültig. Bitte den Entwurf neu erstellen lassen.');
    const built = this.planDesign(design);
    const uuid = this.repo.create(built.name, built.data).uuid;
    const stored = this.repo.data(uuid);
    // compared by meaning: storing may order keys and dependencies differently
    const meaning = (d: ProjectData) => JSON.stringify([d.headers, d.rows, d.steps.map((x) => [x.col, x.required, x.kind ?? 'status', [...x.deps].sort((a, b) => a - b), (x.gates ?? []).map((g) => [g.source, g.op, g.expected ?? '', g.compare ?? -1, g.whenDate ?? -1, g.days ?? -1])])]);
    const same = meaning(stored) === meaning(built.data);
    this.saveDialog({ ...record(moveDialog(mapDialog(dialog, built.preview.coverage, same ? 'VERIFIED' : 'IMPLEMENTED'), 'COMMITTED'), 'Anlage', same, same ? 'angelegt und zurückgelesen' : 'angelegt; Rücklesen weicht ab', new Date().toISOString()), project: uuid });
    return this.created(uuid);
  }
  /** Requirements dialogs live beside the conversations and are part of the full backup. */
  private storedDialogs(raw = this.repo.meta('ai:dialogs')): Dialog[] {
    try { const list = JSON.parse(raw || '[]'); return Array.isArray(list) ? list.filter((d): d is Dialog => !!d && typeof d.id === 'string' && Array.isArray(d.requirements) && Array.isArray(d.drafts)) : []; } catch { return []; }
  }
  /** Requirements inside a project file are untrusted text: only the known shape is taken over, under new ids. */
  private importRequirements(path: string, uuid: string) {
    const raw = readMeta(path).get('requirements');
    if (!raw || raw.length > 2_000_000) return;
    const word = (v: unknown, max: number) => String(v ?? '').slice(0, max);
    const found = this.storedDialogs(raw).slice(0, 10).map((d): Dialog => ({
      id: randomUUID(), title: word(d.title, 120), mode: 'PROCESS_CREATE', state: 'COMMITTED', revision: 1, updatedAt: new Date().toISOString(), project: uuid, drafts: [],
      requirements: d.requirements.slice(0, 200).map((q) => ({
        id: word(q?.id, 40), category: word(q?.category, 60), question: word(q?.question, 400), background: '', type: 'text', options: [], default: '', priority: 'OPTIONAL',
        status: word(q?.status, 20) as 'MAPPED', answer: word(q?.answer, 4000), origin: word(q?.origin, 20) as 'USER_EXPLICIT', revision: 1, affects: (Array.isArray(q?.affects) ? q.affects : []).slice(0, 100).map((x) => word(x, 200)),
      })),
    }));
    if (found.length) this.storeDialogs([...found, ...this.storedDialogs()]);
  }
  /** The limit applies to open dialogs only: the one of a created project is its traceability. */
  private storeDialogs(list: Dialog[]) {
    let open = 0;
    this.repo.setMeta('ai:dialogs', JSON.stringify(list.filter((d) => !!d.project || ++open <= 30)));
  }
  dialog(id: unknown): Dialog | null { return this.storedDialogs().find((d) => d.id === id) ?? null; }
  saveDialog(dialog: Dialog) {
    // older draft revisions make room first; the newest one is always kept
    let kept = dialog;
    while (JSON.stringify(kept).length > 2_000_000 && kept.drafts.length > 1) kept = { ...kept, drafts: kept.drafts.slice(1) };
    if (JSON.stringify(kept).length > 2_000_000) throw Error('Der Anforderungsdialog ist zu groß.');
    this.storeDialogs([{ ...kept, updatedAt: new Date().toISOString() }, ...this.storedDialogs().filter((d) => d.id !== dialog.id)]);
    this.changed();
  }

  /** A classic project made from the requirements of a dialog keeps them as its traceability. */
  linkDialog(dialogId: unknown, uuid: string) {
    const dialog = this.dialog(dialogId);
    if (dialog && !dialog.project && dialog.state !== 'CANCELLED') this.saveDialog({ ...record(dialog, 'Anlage', true, 'klassisches Projekt angelegt', new Date().toISOString()), state: 'COMMITTED', project: uuid });
  }
  /** Changes the newest draft of a dialog and stores the result as a new revision. */
  patchDraft(dialogId: unknown, patch: unknown) {
    const latest = this.dialog(dialogId)?.drafts.at(-1);
    if (!latest) throw Error('Entwurf: Zu diesem Dialog gibt es noch keinen Entwurf.');
    const design = patchDesign(latest.input, patch);
    return { design, ...this.designRevision(dialogId, design) };
  }
  /** Which element of the project implements which requirement; empty without a requirements dialog. */
  requirementMatrix(uuid: unknown): string[][] {
    const id = text(uuid, 36);
    return this.storedDialogs().filter((d) => d.project === id).flatMap((d) => d.requirements.map((q) => [q.id, q.question, q.answer.replace(/\n/g, ', '), q.origin, q.status, q.affects.join(', ')]));
  }

  /** Process description, data dictionary and dependencies, generated from the configuration itself. */
  documentationHtml(uuid: unknown) {
    const id = text(uuid, 36), data = this.repo.data(id), info = this.repo.info(id);
    const table = (head: string[], rows: string[][]) => `<table><tr>${head.map((h) => `<th>${escape(h)}</th>`).join('')}</tr>${rows.map((r) => `<tr>${r.map((c) => `<td>${escape(c)}</td>`).join('')}</tr>`).join('')}</table>`;
    const group = (c: number) => data.layout?.find((l) => l.col === c)?.group ?? '';
    const help = (c: number) => data.help?.fields.find((f) => f.col === c)?.text ?? '';
    const def = (c: number) => data.defs?.fields.find((f) => f.col === c);
    const matrix = this.requirementMatrix(id);
    return '<!doctype html><meta charset="utf-8"><style>body{font:10px Segoe UI,sans-serif}table{border-collapse:collapse;width:100%}td,th{border:1px solid #999;padding:2px 4px;text-align:left;vertical-align:top}p{white-space:pre-wrap}</style>'
      + `<h1>${escape(info.name)}</h1><p>Revision ${info.revision}, ${data.rows.length} Objekte</p><p>${escape(data.help?.intro ?? '')}</p>`
      + '<h2>Prozessschritte und Abhängigkeiten</h2>' + table(['Gruppe', 'Schritt', 'Pflicht', 'Erst nach', 'Bedingungen', 'Erläuterung'], data.steps.map((s) => [group(s.col), data.headers[s.col]!, s.required ? 'ja' : 'nein', s.deps.map((c) => data.headers[c]!).join(', '), (s.gates ?? []).map((g) => gateText(data.headers, g)).join('; '), help(s.col)]))
      + '<h2>Datenwörterbuch</h2>' + table(['Nr', 'Feld', 'Typ', 'Pflicht', 'Werte', 'Gruppe', 'Erläuterung'], data.headers.map((h, c) => [String(c + 1), h, def(c)?.type ?? (data.steps.some((s) => s.col === c) ? 'Status' : 'Text'), def(c)?.mandatory ? 'ja' : '', data.defs?.entries.filter((e) => e.list === def(c)?.list && e.active).map((e) => e.display).join(', ') ?? '', group(c), help(c)]))
      + (matrix.length ? '<h2>Anforderungen</h2>' + table(['ID', 'Frage', 'Antwort', 'Herkunft', 'Status', 'Umgesetzt durch'], matrix) : '');
  }

  /** Creates the project of a confirmed draft. */
  createDraft(draft: unknown) { const built = this.planDraft(draft); return this.created(this.repo.create(built.name, built.data).uuid); }

  createDemo(name: unknown) { return this.created(this.repo.create(text(name), demoData()).uuid); }

  private demo(key: unknown): { name: string; data: (today: string) => ProjectData } {
    const catalog = typeof key === 'string' ? catalogDemo(key) : undefined;
    if (catalog) return catalog;
    const demo = DEMOS[key as DemoKey];
    if (!demo) throw Error('Unbekanntes Demoprojekt.');
    return demo;
  }

  /** The demo catalog (IT management examples) without the project data. */
  catalog() { return CATALOG.map(({ id, name, industry, method, summary, objects, guide }) => ({ id, name, industry, method, summary, objects, guide })); }

  /**
   * Sample files of a catalog demo for trying Excel without ProzessTracking: master workbook, empty template, a delegation file for the first
   * objects and a report. Existing files are never overwritten. Nothing of the user's projects is involved (a temporary project is created and removed).
   */
  saveDemoFiles(key: unknown, dir: string): string[] {
    const demo = typeof key === 'string' ? catalogDemo(key) : undefined;
    if (!demo) throw Error('Unbekanntes Demoprojekt.');
    const today = todayKey(), data = demo.data(today), profile = this.excelProfile();
    const make = (d: ProjectData) => masterBook(d, masterSheets(d, { id: demo.id, name: demo.name, revision: 1 }), profile);
    const empty: ProjectData = { ...data, rows: [], rel: undefined, defs: { ...data.defs!, counters: data.defs!.counters.map((c) => ({ ...c, last: 0 })) } };
    delete (empty as { rel?: unknown }).rel;
    const files: [string, Buffer | (() => Buffer)][] = [
      [`${demo.id}-master.xlsx`, () => make(data)],
      [`${demo.id}-leere-vorlage.xlsx`, () => make(empty)],
      [`${demo.id}-delegation.xlsx`, () => {
        const tmpDir = mkdtempSync(join(tmpdir(), 'pt-demo-')), tmp = this.repo.create(demo.name, data).uuid;
        try {
          const path = join(tmpDir, 'd.xlsx');
          this.exportDelegation(tmp, path, data.rows.slice(0, 10).map((_, i) => i), data.headers.map((h) => (h === 'Bezeichnung' ? 'write' : 'read')));
          return readFileSync(path);
        } finally { this.repo.remove(tmp); rmSync(tmpDir, { recursive: true, force: true }); }
      }],
      [`${demo.id}-bericht.xlsx`, () => workbook(reportOf(data, data.rel!.audiences![0]!, demo.name, today))],
    ];
    const written: string[] = [];
    for (const [name] of files) if (existsSync(join(dir, name))) throw Error(`„${name}“ gibt es im Zielordner schon; es wird nichts überschrieben.`);
    for (const [name, content] of files) {
      const bytes = typeof content === 'function' ? content() : content;
      writeFileSync(join(dir, name), bytes, { flag: 'wx' });
      written.push(name);
    }
    return written;
  }

  /** A marked demo project can later be reset; nothing else can. */
  createExample(key: unknown) {
    const demo = this.demo(key);
    const uuid = this.repo.create(demo.name, demo.data(todayKey())).uuid;
    this.repo.setMeta('demo:' + uuid, key as string);
    return this.created(uuid);
  }

  async resetExample(uuid: unknown) {
    const id = text(uuid, 36);
    const key = this.repo.meta('demo:' + id);
    if (!key) throw Error('Nur Demoprojekte können zurückgesetzt werden.');
    const demo = this.demo(key);
    await this.backup(id, 'pre-replace');
    this.repo.replace(id, demo.name, demo.data(todayKey()), undefined, (next) => {
      if (this.history(id).length) this.log(id, [{ ...entry(next.revision, 'Demo zurückgesetzt', demo.name), barrier: true }]);
    });
    this.changed(id);
  }

  /** The practice workbook for the Excel import, as bytes. */
  practiceWorkbook(): Uint8Array { return workbook(practiceSheets(todayKey())); }
  savePracticeWorkbook(path: string) { writeFileSync(path, this.practiceWorkbook()); }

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

  /** New project from the structure of an existing one (fields, lists, rules, layout, help, plan settings, profiles) without any objects, links, delegations or numbers. */
  createTemplate(uuid: unknown, name: unknown) {
    const id = text(uuid, 36), data = this.repo.data(id);
    const title = (typeof name === 'string' && name.trim() ? name.trim() : 'Vorlage: ' + this.repo.info(id).name).slice(0, 120);
    const { issued: _issued, rel, defs, ...rest } = data;
    void _issued;
    const m = rel?.mgmt;
    const mgmt = m ? { ...(m.teams ? { teams: m.teams } : {}), ...(m.profiles ? { profiles: m.profiles } : {}), ...(m.agile ? { agile: { ...m.agile, capacity: {} } } : {}), ...(m.resources ? { resources: m.resources } : {}) } : undefined;
    const template: ProjectData = { ...rest, rows: [],
      ...(defs ? { defs: { ...defs, counters: defs.counters.map((c) => ({ ...c, last: c.start - c.step, reservations: [], ...(c.year !== undefined ? { year: undefined } : {}) })) } } : {}),
      ...(rel ? { rel: { v: 1 as const, blocks: [], blockOf: {}, links: [], ...(rel.plan ? { plan: rel.plan } : {}), ...(rel.audiences ? { audiences: rel.audiences } : {}), ...(mgmt && Object.keys(mgmt).length ? { mgmt } : {}) } } : {}) };
    if (template.defs) for (const c of template.defs.counters) if (c.year === undefined) delete (c as { year?: number }).year;
    return this.created(this.repo.create(title, validate(template)).uuid);
  }

  /** Deletion happens only after a successful backup of the current state. */
  async remove(uuid: unknown) {
    const id = text(uuid, 36);
    await this.backup(id, 'pre-delete');
    this.cancel(id);
    this.repo.remove(id);
    // Only deletions recorded here are ever cleaned up: a shared backup folder may hold other computers' projects.
    this.repo.setMeta('deleted:' + id, new Date().toISOString());
    this.setError(id, null);
    this.changed();
  }

  setValue(uuid: unknown, row: unknown, col: unknown, raw: unknown) {
    const id = text(uuid, 36), r = index(row), c = index(col);
    const data = this.repo.data(id);
    const values = data.rows[r];
    if (!values || c >= data.headers.length || c === data.id) throw Error('Dieses Feld kann nicht geändert werden.');
    return this.writeValue(id, data, r, c, raw, 'Wert geändert');
  }

  private writeValue(id: string, data: ProjectData, r: number, c: number, raw: unknown, event: string, extra: Partial<HistoryEntry> = {}) {
    const values = data.rows[r]!;
    const { value, after, computed } = this.checkedValue(data, values, c, raw);
    // The value, the formula results of the object and the history entry are stored together or not at all.
    const changed = computed.map((v, i): [number, string] => [i, v]).filter(([i, v]) => i === c || v !== values[i]);
    this.repo.setCells(id, r, changed, (revision) => {
      if (values[c] !== value) this.log(id, [{ ...entry(revision, event, values[data.id] ?? '', data.headers[c] ?? '', values[c] ?? '', value), local: true, ...extra }]);
      this.fault?.('value-inside');
    });
    this.changed(id);
    return { revision: this.repo.info(id).revision, conflicts: violations(data, after).length, row: computed };
  }

  /** The one check of an entered value against field definition, dependent lists and process rules. */
  private checkedValue(data: ProjectData, values: string[], c: number, raw: unknown) {
    const step = data.steps.find((t) => t.col === c);
    let value = step ? canonical(kindOf(step), text(raw)) : text(raw);
    // V2: a field with a definition is checked and normalized by its type, list, pattern and mandatory flag.
    const field = data.defs?.fields.find((f) => f.col === c);
    if (field) {
      // a dependent value may always be emptied, so that its parent can be changed; a mandatory one then counts as open
      if (field.parent !== undefined && text(raw).trim() === '') value = '';
      else {
        const checked = checkCell(data.defs!, data.headers, values, c, text(raw));
        if (!checked.ok) throw Error(checked.error);
        value = checked.value;
      }
    }
    const after = values.map((v, i) => (i === c ? value : v));
    if (data.defs) {
      const broken = dependencyProblems(data.defs, data.headers, after).find((p) => data.defs!.fields.find((f) => f.col === p.col)?.parent === c);
      if (broken && value !== values[c]) throw Error(`${broken.error}. Bitte „${data.headers[broken.col]}“ zuerst leeren oder ändern.`);
    }
    if (!canChange(data, values, c, value)) {
      const reasons = data.steps.flatMap((t) => missingReasons(data, after, t).map((x) => data.headers[t.col] + ': ' + x));
      throw Error('Änderung nicht zulässig. ' + (reasons.slice(0, 5).join(' · ') || 'Wert oder Pflichtregel prüfen.'));
    }
    return { value, after, computed: recomputeRow(data.defs, after) };
  }

  /** Preview of several values: each is checked like an entry by hand, one after the other. Nothing is stored. */
  planChanges(uuid: unknown, changes: unknown) {
    const id = text(uuid, 36), info = this.repo.info(id), data = this.repo.data(id);
    if (!Array.isArray(changes) || !changes.length || changes.length > 50) throw Error('Ein Plan enthält 1 bis 50 Änderungen.');
    const rows = data.rows.map((r) => r.slice());
    const lines = changes.map((change: { object?: unknown; field?: unknown; value?: unknown }) => {
      const object = text(change?.object, 200).trim(), field = text(change?.field, 200);
      const line = { object, field, before: '', after: String(change?.value ?? ''), ok: false, reason: '' };
      const r = rows.findIndex((x) => x[data.id]!.trim() === object), c = data.headers.indexOf(field);
      if (r < 0) return { ...line, reason: 'Dieses Objekt gibt es nicht.' };
      if (c < 0 || c === data.id) return { ...line, reason: 'Dieses Feld kann nicht geändert werden.' };
      line.before = rows[r]![c]!;
      try {
        const checked = this.checkedValue(data, rows[r]!, c, change.value);
        rows[r] = checked.computed;
        return { ...line, after: checked.value, ok: true };
      } catch (e) {
        return { ...line, reason: (e as Error).message };
      }
    });
    return { project: id, name: info.name, revision: info.revision, lines, rows };
  }

  /** Applies a previewed plan completely or not at all. Only the user can trigger this: no model has a tool for it. */
  async applyChanges(uuid: unknown, revision: unknown, changes: unknown) {
    const id = text(uuid, 36), expected = index(revision);
    await this.backup(id, 'pre-import');
    const plan = this.planChanges(id, changes), data = this.repo.data(id);
    if (plan.revision !== expected) throw Error('Das Projekt wurde inzwischen geändert. Bitte den Vorschlag neu erstellen lassen.');
    if (plan.lines.some((l) => !l.ok)) throw Error('Der Vorschlag enthält unzulässige Änderungen und wird nicht übernommen.');
    this.repo.replace(id, plan.name, { ...data, rows: plan.rows }, expected, (next) => {
      this.log(id, plan.lines.filter((l) => l.before !== l.after).map((l) => entry(next.revision, 'Assistent bestätigt', l.object, l.field, l.before, l.after)));
    }, 'Assistent');
    this.changed(id);
    return { applied: plan.lines.length, revision: this.repo.info(id).revision };
  }

  /** Preview of additions to a project (work packages, resources); writes nothing. */
  planExtension(uuid: unknown, input: unknown) {
    const id = text(uuid, 36), info = this.repo.info(id);
    const former = this.repo.data(id), today = todayKey();
    const { data, lines } = extendProject(former, input, today);
    // existing values are checked against the new rules before anything is applied
    const broken = (d: ProjectData) => d.rows.filter((r) => violations(d, r, today).length).length;
    const was = broken(former), will = broken(data);
    if (was !== will) lines.push({ kind: 'Hinweis', object: '', text: `Objekte mit Regelverletzungen: bisher ${was}, danach ${will}` });
    return { project: id, name: info.name, revision: info.revision, lines, data };
  }

  /** Applies previewed additions completely or not at all. Only the user can trigger this. */
  async applyExtension(uuid: unknown, revision: unknown, input: unknown) {
    const id = text(uuid, 36), expected = index(revision);
    await this.backup(id, 'pre-import');
    const plan = this.planExtension(id, input);
    if (plan.revision !== expected) throw Error('Das Projekt wurde inzwischen geändert. Bitte den Vorschlag neu erstellen lassen.');
    this.repo.replace(id, plan.name, plan.data, expected, (next) => {
      this.log(id, plan.lines.filter((l) => l.kind !== 'Hinweis').map((l) => entry(next.revision, 'Assistent bestätigt', l.object, l.kind, '', l.text)));
    }, 'Assistent');
    this.changed(id);
    return { revision: this.repo.info(id).revision };
  }

  /** Change history of a project, newest last, as stored. */
  history(uuid: unknown): HistoryEntry[] {
    try { return parseHistory(JSON.parse(this.repo.meta('hist:' + text(uuid, 36)) || '[]')); } catch { return []; }
  }

  /** Every entry gets an id and, where object and field exist, their identities. The configured limit applies here only. */
  private log(id: string, add: HistoryEntry[]) {
    if (!add.length) return;
    const ids = this.repo.identities(id), objects = new Map(ids.objects), fields = new Map(ids.fields);
    const marked = add.map((e) => ({ ...e, id: randomUUID(), ...(objects.has(e.object) && fields.has(e.field) ? { objectId: objects.get(e.object)!, fieldId: fields.get(e.field)! } : {}) }));
    this.storeHistory(id, [...this.history(id), ...marked]);
  }

  private historyCut(id: string): number { return Number(this.repo.meta('hist_cut:' + id) ?? 0); }

  private storeHistory(id: string, list: HistoryEntry[]) {
    const kept = append(list, [], this.policy().historyLimit);
    if (kept.length < list.length) this.repo.setMeta('hist_cut:' + id, String(this.historyCut(id) + list.length - kept.length));
    this.repo.setMeta('hist:' + id, JSON.stringify(kept));
  }

  /** One page of the history of the open project, each entry with what can be done with it. */
  listHistory(uuid: unknown, filter?: unknown) {
    const id = text(uuid, 36), data = this.repo.data(id), list = this.history(id), ids = this.repo.identities(id);
    const page = pageHistory(list, (filter ?? {}) as HistoryFilter, (iso) => todayKey(new Date(iso)));
    const entries = page.entries.map((e) => {
      const check = this.rollbackCheck(data, ids, list, list.indexOf(e));
      return { ...e, current: check.current, rollback: !check.reason, reason: check.reason ?? '', status: !e.full ? 'ältere Version' : !e.local ? 'nur dokumentiert' : check.reason ? 'nicht zurücksetzbar' : 'zurücksetzbar' };
    });
    return { ...page, entries, oldest: list[0]?.at ?? null, removed: this.historyCut(id) };
  }

  /** The history inside a stored version, read-only; the live database is not touched. */
  backupHistory(path: string, filter?: unknown) {
    const { info } = readPtdb(path), list = storedHistory(readMeta(path), info.uuid);
    const page = pageHistory(list, (filter ?? {}) as HistoryFilter, (iso) => todayKey(new Date(iso)));
    return { ...page, entries: page.entries.map((e) => ({ ...e, current: null, rollback: false, reason: 'Eintrag aus einer Sicherung, nur lesen.', status: e.full ? 'in der Sicherung' : 'ältere Version' })), oldest: list[0]?.at ?? null, removed: 0 };
  }

  private rollbackCheck(data: ProjectData, ids: { fields: [string, string][]; objects: [string, string][] }, list: HistoryEntry[], at: number): { reason: string | null; row: number; col: number; current: string | null } {
    const e = list[at];
    // identities are listed in the order of columns and rows
    const col = e?.fieldId ? ids.fields.findIndex(([, id]) => id === e.fieldId) : -1;
    const row = e?.objectId ? ids.objects.findIndex(([, id]) => id === e.objectId) : -1;
    const current = row >= 0 && col >= 0 ? data.rows[row]![col] ?? '' : null;
    const no = (reason: string) => ({ reason, row, col, current });
    const blocked = rollbackBlock(list, at);
    if (blocked) return no(blocked);
    if (current === null) return no('Objekt oder Feld gibt es nicht mehr.');
    const def = data.defs?.fields.find((f) => f.col === col);
    if (col === data.id || def?.type === 'Auto-ID' || def?.counter) return no('Kennungen und Nummern werden nicht zurückgesetzt.');
    if (data.defs?.formulas.some((f) => f.col === col)) return no('Berechnete Felder ergeben sich aus ihrer Formel.');
    if (current !== e!.after) return no('Der aktuelle Wert entspricht nicht mehr dem Ergebnis dieser Änderung.');
    try {
      if (this.checkedValue(data, data.rows[row]!, col, e!.before).value !== e!.before) return no('Der alte Wert passt nicht mehr zum Feld.');
    } catch (err) { return no((err as Error).message); }
    return { reason: null, row, col, current };
  }

  private rollbackTarget(uuid: unknown, historyId: unknown) {
    const id = text(uuid, 36), hid = text(historyId, 64), data = this.repo.data(id), list = this.history(id);
    const at = list.findIndex((e) => e.id === hid);
    const check = this.rollbackCheck(data, this.repo.identities(id), list, at);
    if (check.reason) throw Error('Zurücksetzen nicht möglich. ' + check.reason);
    return { id, data, entry: list[at]!, ...check };
  }

  /** What taking one entered value back would do. Nothing is written. */
  previewRollback(uuid: unknown, historyId: unknown) {
    const { id, data, entry: e, row, col, current } = this.rollbackTarget(uuid, historyId), info = this.repo.info(id);
    const { after, computed } = this.checkedValue(data, data.rows[row]!, col, e.before);
    const open = data.issued?.some((i) => (i.status ?? 'open') === 'open' && i.objects.includes(e.object) && i.columns.includes(data.headers[col]!));
    const before = violations(data, data.rows[row]!).length, then = violations(data, after).length;
    return {
      id: e.id!, project: info.name, projectRevision: info.revision, revision: e.revision, at: e.at, object: e.object, field: data.headers[col]!, current: current!, target: e.before,
      computed: computed.map((v, i) => (i !== col && v !== data.rows[row]![i] ? data.headers[i]! : '')).filter(Boolean),
      warnings: [...(then > before ? [`Danach gibt es bei diesem Objekt ${then} Regelkonflikte (jetzt ${before}).`] : []), ...(open ? ['Dieser Wert ist in einer offenen Delegation; beim Zurücklesen kann ein Konflikt entstehen.'] : [])],
    };
  }

  /** Takes the value back as a new change: safety copy first, then the same checks again, then one transaction. */
  async rollbackValue(uuid: unknown, historyId: unknown, revision: unknown) {
    const expected = index(revision);
    const unchanged = () => {
      const target = this.rollbackTarget(uuid, historyId);
      if (this.repo.info(target.id).revision !== expected) throw Error('Das Projekt wurde inzwischen geändert. Bitte die Vorschau neu öffnen.');
      return target;
    };
    await this.backup(unchanged().id, 'pre-rollback');
    const { id, data, entry: e, row, col } = unchanged();
    this.writeValue(id, data, row, col, e.before, 'Zurückgesetzt', { rollbackOf: e.id! });
    return { revision: this.repo.info(id).revision };
  }

  private update(uuid: unknown, revision: unknown, change: (data: ProjectData) => ProjectData) {
    const id = text(uuid, 36);
    const info = this.repo.info(id);
    const before = this.repo.data(id);
    const next = this.repo.replace(id, info.name, change(before), index(revision));
    const ids = new Set(before.rows.map((r) => r[before.id]));
    const now = this.repo.data(id);
    const old = new Map(before.rows.map((r) => [r[before.id], r]));
    if (now.rows.some((r) => old.get(r[now.id])?.some((v, c) => v !== r[c]))) this.log(id, [{ ...entry(next.revision, 'Werte umgestellt', info.name), barrier: true }]);
    this.log(id, now.rows.filter((r) => !ids.has(r[now.id])).map((r) => entry(next.revision, 'Objekt angelegt', r[now.id] ?? '')));
    this.changed(id);
    return { revision: next.revision };
  }

  addObject(uuid: unknown, revision: unknown, id: unknown, label: unknown) {
    return this.update(uuid, revision, (d) => {
      let key = typeof id === 'string' ? id : '';
      let defs = d.defs;
      // Empty ID and a number range on the ID field: the next free number is issued (numbers already in use are skipped, never reused).
      const counter = defs?.counters.find((c) => c.id === defs!.fields.find((f) => f.col === d.id)?.counter);
      if (!key.trim() && defs && counter) {
        const used = new Set(d.rows.map((r) => r[d.id]!.trim()));
        let state = counter;
        for (let tries = 0; tries < 10000; tries++) {
          const n = nextNumber(state, new Date().getFullYear());
          state = { ...n.counter, id: counter.id, name: counter.name };
          if (!used.has(n.id)) { key = n.id; break; }
        }
        defs = { ...defs, counters: defs.counters.map((c) => (c.id === counter.id ? state : c)) };
      }
      if (d.trash?.some((t) => t.values && t.id === key.trim())) throw Error('Ein Objekt mit dieser ID liegt im Papierkorb. Bitte dort wiederherstellen oder endgültig löschen.');
      const next = addObject({ ...d, ...(defs ? { defs } : {}) }, text(key, 200), text(label, 500));
      // Default values and formula fields of the new object.
      const last = next.rows.length - 1;
      const rows = next.rows.slice();
      rows[last] = recomputeRow(defs, withDefaults(defs, rows[last]!));
      return { ...next, rows };
    });
  }
  private objectIds(input: unknown): string[] {
    if (!Array.isArray(input) || !input.length || input.length > TRASH_LIMIT) throw Error('Bitte mindestens ein Objekt auswählen.');
    return input.map((x) => text(x, 200));
  }

  /** What deleting these objects would touch. Nothing is written. */
  previewDelete(uuid: unknown, objects: unknown) {
    const id = text(uuid, 36);
    return { ...impact(this.repo.data(id), this.objectIds(objects)), revision: this.repo.info(id).revision };
  }

  /** Safety copy, then everything in one transaction: the revision must still be the one the user confirmed. */
  private async trashChange(uuid: unknown, revision: unknown, reason: BackupReason, change: (data: ProjectData, ids: { fields: [string, string][]; objects: [string, string][] }) => { data: ProjectData; event: string; objects: [string, string | undefined][]; restored?: Map<string, string> }) {
    const id = text(uuid, 36), expected = index(revision);
    const unchanged = () => { if (this.repo.info(id).revision !== expected) throw Error('Das Projekt wurde inzwischen geändert. Bitte die Ansicht neu laden und erneut prüfen.'); };
    unchanged();
    await this.backup(id, reason);
    unchanged();
    const made = change(this.repo.data(id), this.repo.identities(id));
    this.repo.replace(id, this.repo.info(id).name, made.data, expected, (next) => {
      // a mass action is one entry with all ids, so that it does not push the older history over its limit
      this.log(id, made.objects.length > 100 ? [entry(next.revision, made.event, `${made.objects.length} Objekte`, '', '', made.objects.map(([o]) => o).join(', '))]
        : made.objects.map(([object, objectId]) => ({ ...entry(next.revision, made.event, object), ...(objectId ? { objectId } : {}) })));
      this.fault?.('trash-inside');
    }, 'Papierkorb', made.restored);
    this.changed(id);
    return { revision: this.repo.info(id).revision };
  }

  /** Moves objects into the trash of the project. Objects depending on them stay. */
  async deleteObjects(uuid: unknown, revision: unknown, objects: unknown) {
    const wanted = this.objectIds(objects);
    let count = 0;
    const done = await this.trashChange(uuid, revision, 'pre-delete', (data, ids) => {
      const identity = new Map(ids.objects);
      const next = removeObjects(data, wanted, identity, ids.fields.map(([, f]) => f), new Date().toISOString());
      count = data.rows.length - next.rows.length;
      return { data: next, event: 'Objekt gelöscht', objects: [...new Set(wanted.map((o) => o.trim()))].map((o): [string, string | undefined] => [o, identity.get(o)]) };
    });
    return { ...done, deleted: count };
  }

  /** The trash of the project, newest first. */
  listTrash(uuid: unknown) {
    return (this.repo.data(text(uuid, 36)).trash ?? []).filter((t) => t.values).map((t) => ({ uuid: t.uuid, id: t.id, label: t.label ?? '', at: t.at })).reverse();
  }

  async restoreObjects(uuid: unknown, revision: unknown, entries: unknown) {
    const wanted = this.objectIds(entries);
    let restored: string[] = [], notes: string[] = [];
    const done = await this.trashChange(uuid, revision, 'pre-replace', (data, ids) => {
      const made = restoreObjects(data, wanted, ids.fields.map(([, f]) => f));
      ({ restored, notes } = made);
      return { data: made.data, event: 'Objekt wiederhergestellt', objects: made.restored.map((o): [string, string | undefined] => [o, made.uuids.get(o)]), restored: made.uuids };
    });
    return { ...done, restored: restored.length, notes };
  }

  /** Removes trash entries for good. Safety copies made before still contain them until they are thinned out. */
  async purgeObjects(uuid: unknown, revision: unknown, entries: unknown) {
    const wanted = this.objectIds(entries);
    let count = 0;
    const done = await this.trashChange(uuid, revision, 'pre-delete', (data) => {
      const made = purgeObjects(data, wanted);
      count = made.purged.length;
      return { data: made.data, event: 'Objekt endgültig gelöscht', objects: made.purged.map((o): [string, string | undefined] => [o, undefined]) };
    });
    return { ...done, purged: count };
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
  setHelp(uuid: unknown, revision: unknown, help: unknown) {
    return this.update(uuid, revision, (d) => {
      const next = { ...d };
      const h = help as NonNullable<ProjectData['help']>;
      const fields = Array.isArray(h?.fields) ? h.fields.filter((f) => f.text?.trim() || f.values?.trim()) : [];
      if (h?.intro?.trim() || fields.length) next.help = { intro: String(h.intro ?? '').trim(), fields };
      else delete next.help;
      return next;
    });
  }

  setEntry(uuid: unknown, revision: unknown, entry: unknown) {
    return this.update(uuid, revision, (d) => {
      const next = { ...d };
      const e = entry as EntryLayout | null;
      if (e) next.entry = { mode: e.mode, columns: e.columns, ...(e.card ? { card: e.card } : {}), ...(e.narrowCards === false ? { narrowCards: false } : {}), ...(e.detail ? { detail: e.detail } : {}) };
      else delete next.entry;
      return next;
    });
  }

  /** V2: replaces the field definitions of a project (types, lists, regex, formulas, number ranges). Validated; the revision guards against concurrent edits. */
  setDefinitions(uuid: unknown, revision: unknown, defs: unknown) {
    return this.update(uuid, revision, (d) => {
      const next = { ...d };
      if (defs === null) delete next.defs;
      else {
        // values follow a renamed list entry in the same transaction; the defaults are renamed before they are checked
        const moved = renameEntries(d.defs, defs as Definitions, d.rows);
        next.defs = validateDefinitions(moved.defs, d.headers);
        const typed = convertValues(d.defs, next.defs, moved.rows, d.id);
        next.rows = typed.converted ? typed.rows.map((r) => recomputeRow(next.defs, r)) : typed.rows;
      }
      return next;
    });
  }

  /** V2: one line per active project (not archived). Read-only; computed from the stored data. */
  portfolio() {
    const today = todayKey();
    return this.repo.list().filter((i) => !i.archivedAt).map((i) => ({ uuid: i.uuid, ...portfolioRow(this.repo.data(i.uuid), i.name, today) }));
  }

  private writeSheets(path: string, sheets: { name: string; rows: string[][] }[]) {
    const tmp = path + '.' + randomUUID().slice(0, 8) + '.tmp';
    try {
      writeFileSync(tmp, workbook(sheets));
      renameSync(tmp, path);
    } catch (e) {
      throw Error('Export fehlgeschlagen: ' + explain(e));
    } finally {
      rmSync(tmp, { force: true });
    }
  }

  /** V2: writes the Excel report of one audience. Only the chosen sections, fields and objects are in the file. */
  exportReport(uuid: unknown, audienceId: unknown, path: string) {
    const id = text(uuid, 36), data = this.repo.data(id), info = this.repo.info(id);
    const audience = data.rel?.audiences?.find((a) => a.id === audienceId);
    if (!audience) throw Error('Dieses Profil gibt es nicht.');
    this.writeSheets(path, reportOf(data, audience, info.name, todayKey()));
  }

  /** A report as a printable page; without a profile with all sections and fields. The main process prints it to PDF. */
  reportHtml(uuid: unknown, audienceId: unknown) {
    const id = text(uuid, 36), data = this.repo.data(id), info = this.repo.info(id);
    const audience = data.rel?.audiences?.find((a) => a.id === audienceId)
      ?? (audienceId ? undefined : { id: 'all', name: 'Gesamt', sections: [...SECTIONS], fields: data.headers.map((_, i) => i) });
    if (!audience) throw Error('Dieses Profil gibt es nicht.');
    const sheets = reportOf(data, audience, info.name, todayKey());
    return '<!doctype html><meta charset="utf-8"><style>body{font:10px Segoe UI,sans-serif}table{border-collapse:collapse;width:100%}td,th{border:1px solid #999;padding:2px 4px;text-align:left;vertical-align:top}h2{margin-top:14px}</style>'
      + `<h1>${escape(info.name)}</h1><p>Stand ${todayKey().split('-').reverse().join('.')}, Revision ${info.revision}, Profil ${escape(audience.name)}</p>`
      + sheets.map((s) => `<h2>${escape(s.name)}</h2><table>${s.rows.map((r, i) => '<tr>' + r.map((c) => (i ? `<td>${escape(c)}</td>` : `<th>${escape(c)}</th>`)).join('') + '</tr>').join('')}</table>`).join('');
  }

  /** V2: the portfolio overview as one Excel sheet. */
  exportPortfolio(path: string) {
    this.writeSheets(path, [{ name: 'Portfolio', rows: [PORTFOLIO_HEAD, ...this.portfolio().map(({ uuid: _u, ...row }) => portfolioCells(row))] }]);
  }

  /** V2: moves a Kanban card to another column. The WIP limit is enforced here, not only in the view. */
  moveCard(uuid: unknown, objectId: unknown, column: unknown) {
    const id = text(uuid, 36), data = this.repo.data(id), key = text(objectId, 200), to = text(column, 200);
    const row = data.rows.findIndex((r) => r[data.id]!.trim() === key);
    if (row < 0) throw Error('Objekt nicht gefunden.');
    const problem = moveProblem(data, key, to);
    if (problem) throw Error(problem);
    return this.setValue(id, row, data.rel!.agile!.board!.statusCol, to);
  }

  /** V2: stores the hierarchy of topic blocks and the dependencies between objects (null removes them). */
  setRelations(uuid: unknown, revision: unknown, rel: unknown) {
    return this.update(uuid, revision, (d) => {
      const next = { ...d };
      if (rel === null) delete next.rel; else next.rel = validateRelations(rel, d.rows.map((r) => r[d.id]!.trim()), d.headers.length);
      if (d.rel?.tracking && next.rel?.tracking) next.rel = { ...next.rel, tracking: keepBaselines(d.rel.tracking, next.rel.tracking, todayKey()) };
      return next;
    });
  }

  /** V2: issues the next number of a number range. The counter and the revision change in the same transaction, so a number is never issued twice. */
  issueNumber(uuid: unknown, revision: unknown, counterId: unknown, year?: unknown) {
    let issued = '';
    const y = year === undefined ? new Date().getFullYear() : index(year);
    const result = this.update(uuid, revision, (d) => {
      const defs = d.defs;
      const counter = defs?.counters.find((c) => c.id === counterId);
      if (!defs || !counter) throw Error('Nummernkreis nicht gefunden.');
      const next = nextNumber(counter, y);
      issued = next.id;
      return { ...d, defs: { ...defs, counters: defs.counters.map((c) => (c.id === counter.id ? { ...next.counter, id: c.id, name: c.name } : c)) } };
    });
    return { ...result, id: issued };
  }

  /** Writes the delegation workbook for selected objects. The project itself is not changed. */
  exportDelegation(uuid: unknown, path: string, rows: unknown, modes: unknown, reserve?: unknown, meta?: unknown) {
    const id = text(uuid, 36);
    if (!Array.isArray(rows) || !Array.isArray(modes)) throw Error('Ungültige Eingabe.');
    const data = this.repo.data(id), info = this.repo.info(id);
    // Reserving numbers changes the project (the counter skips the block from now on), so it is stored together with the file.
    let reserved: Reserved | undefined, next: ProjectData | undefined;
    const r = reserve as { count?: unknown; delegation?: unknown; blank?: unknown; open?: unknown } | undefined;
    const openEnd = r?.open === true;
    const blank = Number(r?.blank ?? 0);
    if ((blank > 0 || openEnd) && data.defs?.fields.find((f) => f.col === data.id)?.counter) throw Error('Die Objekt-ID hat einen Nummernkreis: Bitte für neue Objekte Nummern reservieren.');
    if (r && Number(r.count) > 0) {
      const count = Number(r.count), who = text(r.delegation, 80).trim();
      const counterId = data.defs?.fields.find((f) => f.col === data.id)?.counter, counter = data.defs?.counters.find((c) => c.id === counterId);
      if (!data.defs || !counter) throw Error('Die Objekt-ID hat keinen Nummernkreis. Bitte unter „Felddefinitionen“ einen Nummernkreis zuordnen.');
      if (!who) throw Error('Bitte einen Namen für die Delegation angeben.');
      if (!Number.isInteger(count) || count > 500) throw Error('Reservierung: 1 bis 500 Nummern.');
      const year = new Date().getFullYear();
      const made = reserveNumbers(counter, who, count, year);
      const ids: string[] = [];
      for (let s = made.reservation.from; s <= made.reservation.to; s += counter.step) ids.push(formatNumber(counter.schema, s, year));
      reserved = { delegation: who, counter: counter.id, ids };
      next = { ...data, defs: { ...data.defs, counters: data.defs.counters.map((c) => (c.id === counter.id ? { ...made.counter, id: c.id, name: c.name } : c)) } };
    }
    const m = (meta ?? {}) as { recipient?: unknown; description?: unknown; due?: unknown; profile?: unknown };
    const field = (v: unknown, n: number) => (typeof v === 'string' ? v.trim().slice(0, n) : '');
    const mgmt = { recipient: field(m.recipient, 200), description: field(m.description, 500), due: field(m.due, 10), profile: field(m.profile, 200) };
    if (mgmt.due && !/^\d{4}-\d{2}-\d{2}$/.test(mgmt.due)) throw Error('Die Frist muss ein Datum im Format JJJJ-MM-TT sein.');
    const issuedId = randomUUID();
    const handout = delegationWorkbook(data, info, rows as number[], modes as Mode[], todayKey(), issuedId, reserved, mgmt, blank, openEnd);
    const file = handout.file;
    const tmp = path + '.' + randomUUID().slice(0, 8) + '.tmp';
    // Recovery strategy (file system and SQLite cannot share one transaction):
    //   1. temporary file written   2. baseline (state "prepared") and reservation stored   3. file published by rename   4. baseline set to "issued".
    // A crash after 2 leaves "prepared": the file may exist, so a return is still checked against the baseline, and the numbers stay burnt.
    // A failure after 2 is caught here: the baseline becomes "failed" and the reservation is closed. Numbers are never given out twice.
    let prepared = false;
    try {
      writeFileSync(tmp, file);
      this.fault?.('after-file');
      const baseline: Issued = { id: issuedId, project: id, at: new Date().toISOString(), revision: info.revision + (next ? 1 : 0), objects: handout.objects, columns: handout.columns, values: handout.values, uuids: handout.objects.map((o) => new Map(this.repo.identities(id).objects).get(o.trim()) ?? ''), ...(handout.fresh.length ? { fresh: handout.fresh } : {}), ...(openEnd ? { open: true } : {}), ...(mgmt.recipient ? { recipient: mgmt.recipient } : {}), ...(mgmt.description ? { description: mgmt.description } : {}), ...(mgmt.due ? { due: mgmt.due } : {}), ...(mgmt.profile ? { profile: mgmt.profile } : {}), status: 'open' as const, ...(reserved ? { reservation: { delegation: reserved.delegation, counter: reserved.counter } } : {}), state: 'prepared' };
      const issuedList = [...(data.issued ?? []), baseline];
      this.repo.saveIssued(id, issuedList);
      prepared = true;
      if (next) { this.repo.replace(id, info.name, { ...next, issued: issuedList }, info.revision, undefined, 'Excel-Import'); this.changed(id); }
      this.fault?.('after-prepare');
      renameSync(tmp, path);
      this.fault?.('after-publish');
      this.repo.saveIssued(id, issuedList.map((i) => (i.id === issuedId ? { ...i, state: 'issued' as const } : i)));
      return { id: issuedId };
    } catch (e) {
      if (prepared && !existsSync(path)) this.failIssue(id, issuedId, reserved?.delegation);
      throw Error('Export fehlgeschlagen: ' + explain(e));
    } finally {
      rmSync(tmp, { force: true });
    }
  }

  /** Cockpit rows of all delegations of the project. */
  delegations(uuid: unknown) { return overview(this.repo.data(text(uuid, 36)), todayKey()); }

  /** Object rows chosen by theme block, sprint or field value. */
  selectForDelegation(uuid: unknown, sel: unknown) {
    if (!sel || typeof sel !== 'object') throw Error('Ungültige Eingabe.');
    return selectObjects(this.repo.data(text(uuid, 36)), sel as Selection);
  }

  /** Closes (done) or revokes a delegation. A revoked delegation refuses returns; its reservation is closed, the numbers stay burnt. */
  setDelegationStatus(uuid: unknown, delegation: unknown, status: unknown) {
    const id = text(uuid, 36), did = text(delegation, 64);
    if (status !== 'closed' && status !== 'revoked' && status !== 'open') throw Error('Ungültiger Status.');
    const data = this.repo.data(id), info = this.repo.info(id);
    const hit = data.issued?.find((i) => i.id === did);
    if (!hit) throw Error('Delegation nicht gefunden.');
    const issued = (data.issued ?? []).map((i) => (i.id === did ? { ...i, status: status as DelegationStatus } : i));
    let defs = data.defs;
    if (status === 'revoked' && hit.reservation && defs) defs = { ...defs, counters: defs.counters.map((c) => ({ ...c, reservations: c.reservations.map((r) => (r.delegation === hit.reservation!.delegation ? { ...r, closed: true } : r)) })) };
    const next = this.repo.replace(id, info.name, { ...data, ...(defs ? { defs } : {}), issued }, info.revision);
    this.log(id, [entry(next.revision, status === 'revoked' ? 'Delegation widerrufen' : status === 'closed' ? 'Delegation abgeschlossen' : 'Delegation wieder geöffnet', did, 'Status', hit.status ?? 'open', status)]);
    this.changed(id);
  }

  /** Closes a reservation: no further returned numbers are accepted. The numbers stay used up and are never issued again. */
  closeReservation(uuid: unknown, revision: unknown, counter: unknown, delegation: unknown) {
    return this.update(uuid, revision, (d) => {
      if (!d.defs?.counters.some((c) => c.id === counter && c.reservations.some((r) => r.delegation === delegation))) throw Error('Reservierung nicht gefunden.');
      return { ...d, defs: { ...d.defs, counters: d.defs.counters.map((c) => (c.id === counter ? { ...c, reservations: c.reservations.map((r) => (r.delegation === delegation ? { ...r, closed: true } : r)) } : c)) } };
    });
  }

  /** The file was not published: the baseline is marked failed and the reserved block is closed (its numbers stay burnt). Best effort, never throws. */
  private failIssue(uuid: string, issuedId: string, delegation?: string) {
    try {
      const data = this.repo.data(uuid), info = this.repo.info(uuid);
      const issued = (data.issued ?? []).map((i) => (i.id === issuedId ? { ...i, state: 'failed' as const } : i));
      this.repo.saveIssued(uuid, issued);
      if (delegation && data.defs) {
        const defs = { ...data.defs, counters: data.defs.counters.map((c) => ({ ...c, reservations: c.reservations.map((r) => (r.delegation === delegation ? { ...r, closed: true } : r)) })) };
        this.repo.replace(uuid, info.name, { ...data, defs, issued }, info.revision);
        this.changed(uuid);
      }
    } catch { /* the original error is reported; a "prepared" baseline is still safe */ }
  }

  private returned(uuid: string, input: unknown): Returned {
    const r = input as Returned;
    const table = (t: unknown) => Array.isArray(t) && t.length <= 10_000 && t.every((l) => Array.isArray(l) && l.length === r.columns.length + 1 && l.every((v) => typeof v === 'string' && v.length <= 10_000));
    if (!r || typeof r.project !== 'string' || typeof r.delegation !== 'string' || r.delegation.length > 64 || !Array.isArray(r.columns) || r.columns.length > 250 || r.columns.some((c) => typeof c !== 'string') || !table(r.original) || !table(r.entry)) {
      throw Error('Die Delegationsdatei ist unvollständig oder beschädigt.');
    }
    if (r.keys !== undefined && (!Array.isArray(r.keys) || r.keys.length !== r.entry.length || r.keys.some((k) => typeof k !== 'string' || k.length > 64))) throw Error('Die Delegationsdatei ist unvollständig oder beschädigt.');
    if (r.reservation !== undefined && (typeof r.reservation?.delegation !== 'string' || typeof r.reservation.counter !== 'string' || r.reservation.delegation.length > 80)) throw Error('Die Delegationsdatei ist unvollständig oder beschädigt.');
    const origin = this.repo.data(uuid).issued?.some((i) => i.id === r.delegation && i.project === r.project);
    if (r.project !== uuid && !origin) throw Error('Diese Datei wurde aus einem anderen Projekt delegiert. Bitte zuerst das passende Projekt öffnen.');
    const known = this.repo.data(uuid).issued?.find((i) => i.id === r.delegation);
    const refusal = known && acceptsReturn(known);
    if (refusal) throw Error(refusal);
    return r;
  }

  /** Fingerprint of the entered values, independent of row order. */
  private fingerprint(r: Returned): string {
    return createHash('sha256').update(JSON.stringify([r.columns, r.entry.map((l) => JSON.stringify(l)).sort()])).digest('hex').slice(0, 32);
  }

  private compare(data: ProjectData, given: Returned, accept: string[] | null) {
    const returned = trusted(data, given);
    const handedOut = data.issued!.find((i) => i.id === returned.delegation)!;
    // the handed-out object is in the trash while its id exists again: another object now carries that id
    const deleted = new Set((data.trash ?? []).map((t) => t.uuid));
    returned.stale = handedOut.objects.filter((o, i) => deleted.has(handedOut.uuids?.[i] ?? '') && data.rows.some((r) => r[data.id]!.trim() === o));
    const result = merge(data, returned, accept);
    const handout = data.issued!.find((i) => i.id === returned.delegation)!;
    const hash = this.fingerprint(returned);
    const stamp = (given as { modified?: unknown }).modified;
    const modified = typeof stamp === 'string' && /^\d{4}-\d{2}-\d{2}T[\d:.]+Z$/.test(stamp) ? stamp : undefined;
    const older = olderReturn(handout, hash, modified);
    // An older file is never preselected: every change of it has to be chosen on purpose.
    if (older) for (const c of result.changes) if (c.state !== 'rejected') { c.state = 'conflict'; c.reason = older; }
    // Content, not only the time stamp, decides what is preselected.
    for (const c of result.changes) if (c.state !== 'rejected' && c.state !== 'conflict') {
      const doubt = doubtfulValue(handout, { object: c.objectId, field: c.column, after: c.after });
      if (doubt) { c.state = 'conflict'; c.reason = doubt; }
    }
    return { returned, result, handout, hash, modified };
  }

  /** What a returned workbook would change. Nothing is written. */
  previewDelegation(uuid: unknown, input: unknown) {
    const id = text(uuid, 36);
    return this.compare(this.repo.data(id), this.returned(id, input), null).result.changes;
  }

  /** Applies the chosen changes after backing up the current state. Values, comparison state and history are stored in one transaction. */
  async applyDelegation(uuid: unknown, input: unknown, accept: unknown) {
    const id = text(uuid, 36);
    if (!Array.isArray(accept) || accept.some((k) => typeof k !== 'string')) throw Error('Ungültige Eingabe.');
    const given = this.returned(id, input);
    await this.backup(id, 'pre-import');
    const info = this.repo.info(id), data = this.repo.data(id);
    const { returned, result, handout, hash, modified } = this.compare(data, given, accept as string[]);
    const taken = result.changes.filter((c) => accept.includes(c.key) && c.state !== 'rejected');
    const rejected = result.changes.filter((c) => accept.includes(c.key) && c.state === 'rejected');

    // The comparison state follows what was read in, and cells in which file and project already agree.
    const read = new Map(taken.map((c) => [c.key, c.after]));
    const current = new Map(data.rows.map((r) => [r[data.id]!.trim(), r]));
    const entered = new Map(returned.entry.map((l) => [l[0]!.trim(), l]));
    const before = handout.base ?? handout.values;
    const base = before.map((line, o) => line.map((v, c) => {
      const object = handout.objects[o]!, taken_ = read.get(object + '\u0000' + handout.columns[c]);
      if (taken_ !== undefined) return taken_;
      const inFile = entered.get(object)?.[c + 1], inProject = current.get(object)?.[data.headers.indexOf(handout.columns[c]!)];
      return inFile !== undefined && inFile === inProject ? inFile : v;
    }));
    const moved = JSON.stringify(base) !== JSON.stringify(before);
    if (!result.changes.length && !moved) return { applied: 0, rejected };

    const rounds = history(handout);
    const lines: ReturnLine[] = result.changes.map((c) => ({ object: c.objectId, field: c.column, before: c.before, after: c.after,
      result: taken.includes(c) ? 'übernommen' : 'nicht übernommen', reason: taken.includes(c) ? '' : c.reason || 'nicht angehakt' }));
    const round = { no: (rounds[rounds.length - 1]?.no ?? 0) + 1, at: new Date().toISOString(), hash, ...(modified ? { modified } : {}), lines };
    const touched = new Set(taken.map((c) => c.objectId));
    const issued = data.issued!.map((i) => {
      if (i.id !== handout.id) return i;
      const { interims: _old, ...rest } = i;
      // a created object becomes part of the delegation, compared with what the file said: the next return updates it instead of adding it again
      const made = result.created;
      const entered_ = made.map((c) => returned.entry.find((l) => l[0]!.trim() === c.id)!.slice(1));
      const objects = [...i.objects, ...made.map((c) => c.id)];
      return {
        ...rest, objects, values: [...i.values, ...entered_], base: [...base, ...entered_],
        ...(made.length ? { created: [...(i.created ?? []), ...made] } : {}),
        ...(lines.length ? { returns: [...rounds, round] } : {}), returned: [...new Set([...(i.returned ?? []), ...objects.filter((o) => touched.has(o))])],
      };
    });
    this.repo.replace(id, info.name, { ...data, rows: result.rows, ...(result.defs ? { defs: result.defs } : {}), issued }, info.revision, (next) => {
      // the identities of the new objects exist only now
      const identity = new Map(this.repo.identities(id).objects);
      if (result.created.length) this.repo.saveIssued(id, issued.map((i) => (i.id === handout.id && i.uuids ? { ...i, uuids: i.objects.map((o, n) => i.uuids![n] ?? identity.get(o) ?? '') } : i)));
      this.log(id, taken.map((c) => entry(next.revision, 'Delegation übernommen', c.objectId, c.column, c.before, c.after)));
      this.fault?.('apply-inside');
    }, 'Delegation');
    this.changed(id);
    return { applied: result.applied, rejected };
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

  /** Creates a project from a master workbook (sheet name to rows). The workbook must satisfy the Excel contract; nothing is created otherwise. */
  importMaster(name: unknown, sheets: unknown) {
    const ok = sheets && typeof sheets === 'object' && !Array.isArray(sheets) && Object.keys(sheets).length <= importLimits.sheets
      && Object.values(sheets).every((rows) => Array.isArray(rows) && rows.length <= importLimits.rows && rows.every((r) => Array.isArray(r) && r.length <= importLimits.columns && r.every((c) => typeof c === 'string' && c.length <= importLimits.cell)));
    if (!ok) throw Error('Ungültige Mastervorlage.');
    const problems = checkMaster(sheets as Sheets).filter((f) => f.severity === 'error');
    if (problems.length) throw Error(`Die Mastervorlage verletzt den Vertrag (${problems.length} Fehler): ` + problems.slice(0, 5).map((f) => `${f.sheet}${f.row ? ` Zeile ${f.row}, Spalte ${f.column}` : ''}: ${f.message}`).join('; '));
    const made = projectFromMaster(sheets as Sheets);
    const given = typeof name === 'string' && name.trim() ? name : made.name;
    const listed = joinLong(sheets as Sheets)['Identitäten']?.slice(1) ?? [];
    const idOf = (kind: string) => new Map(listed.filter((r) => r[0] === kind).map((r) => [r[1] ?? '', r[2] ?? '']));
    const fields = idOf('Feld'), objects = idOf('Objekt');
    const keep = { fields: made.data.headers.map((h) => fields.get(h)), objects: made.data.rows.map((r) => objects.get(r[made.data.id]!.trim())) };
    const fresh = this.created(this.repo.create(text(given), made.data, null, keep).uuid);
    const origin = (sheets as Sheets)['Projekt']?.[1]?.[0];
    if (origin) this.repo.setMeta('master_origin:' + fresh, origin);
    if (made.history.length) this.repo.setMeta('hist:' + fresh, JSON.stringify(made.history));
    return fresh;
  }

  // --- backups -------------------------------------------------------------

  private cancel(key: string) { clearTimeout(this.timers.get(key)); this.timers.delete(key); }

  /**
   * A changed project is backed up shortly after, debounced from the first unsaved change, so continuous typing cannot
   * postpone it. The full backup follows the configured interval, program start and end.
   */
  private changed(uuid?: string) {
    if (!uuid) return;
    if (this.masterRoot) this.scheduleMaster(uuid);
    if (this.timers.has(uuid)) return;
    const timer = setTimeout(() => { this.timers.delete(uuid); void this.backup(uuid).catch(() => {}); }, this.debounceMs);
    timer.unref();
    this.timers.set(uuid, timer);
  }

  // --- automatic master workbook ---------------------------------------------

  /** Test hook: interruption points of publishing a master workbook. */
  masterFault?: (point: string) => void;
  /** Wait between attempts while Excel (or the sync client) holds the file. Overridable for tests. */
  masterRetryMs = 400;
  private masterQueue: Promise<unknown> = Promise.resolve();

  private scheduleMaster(uuid: string) {
    const key = 'master:' + uuid;
    if (this.timers.has(key)) return; // debounced from the first unsaved change, like the backup
    const timer = setTimeout(() => { this.timers.delete(key); void this.exportMaster(uuid).catch(() => {}); }, this.debounceMs);
    timer.unref();
    this.timers.set(key, timer);
  }

  /**
   * Writes the master workbook of one project now. The data and the revision are read in one step, so the file always belongs to exactly one
   * revision. On any failure the last valid file stays untouched, the error is stored and shown ("Excel-Stand nicht aktuell"), and flush() retries.
   */
  exportMaster(uuid: unknown): Promise<void> {
    const id = text(uuid, 36);
    const run = this.masterQueue.then(async () => {
      const root = this.masterRoot;
      if (!root) return;
      clearTimeout(this.timers.get('master:' + id)); this.timers.delete('master:' + id);
      const info = this.repo.info(id), data = this.repo.data(id);
      try {
        const sheets = masterSheets(data, { id: info.uuid, name: info.name, revision: info.revision, identities: this.repo.identities(info.uuid) }, this.history(info.uuid));
        const problems = checkMaster(sheets).filter((f) => f.severity === 'error' && f.code !== 'counter-behind');
        if (problems.length) throw Error('Die Daten verletzen den Excel-Vertrag: ' + problems.slice(0, 2).map((f) => f.message).join('; '));
        const file = masterBook(data, sheets, this.excelProfile());
        // The name is fixed with the first export: a renamed project keeps its file (and its version history in a synced folder).
        const former = this.repo.meta('master_file:' + id);
        const name = former && basename(former) === former ? former : masterFileName(info.name, info.uuid);
        const target = join(root, name), written = hashOf(file);
        const known = [this.repo.meta('master_hash:' + id), this.repo.meta('master_next:' + id)].filter(Boolean);
        const guard = () => {
          if (!existsSync(target)) return;
          const found = hashOf(readFileSync(target));
          if (found !== written && !known.includes(found)) throw Error(`Die Master-Datei „${name}“ wurde außerhalb der App geändert und wird nicht überschrieben. Übernehmen Sie die Änderungen per Merge oder legen Sie die Datei zur Seite.`);
        };
        // A file of which the app has no fingerprint (new folder, restored database) counts as changed outside: the user decides.
        this.repo.setMeta('master_next:' + id, written);
        await publishMaster(file, root, name, { delayMs: this.masterRetryMs, guard, ...(this.masterFault ? { fault: this.masterFault } : {}) });
        this.repo.setMeta('master_hash:' + id, written);
        this.storeBase(id, info.revision, data);
        this.repo.setMeta('master_file:' + id, name);
        this.repo.setMeta('master_rev:' + id, String(info.revision));
        this.repo.setMeta('master_at:' + id, new Date().toISOString());
        this.setError('master:' + id, null);
      } catch (e) {
        this.setError('master:' + id, explain(e, root) + ' Neuer Versuch folgt.');
        throw e;
      }
    });
    this.masterQueue = run.catch(() => {});
    return run;
  }

  private targetHash(uuid: string): string {
    const root = this.masterRoot, name = this.repo.meta('master_file:' + uuid);
    const path = root && name && basename(name) === name ? join(root, name) : '';
    return path && existsSync(path) ? hashOf(readFileSync(path)) : '';
  }

  /** Decision for an externally changed file: it is kept under a second name, then the state of the app is written. */
  async resolveMaster(uuid: unknown) {
    const id = text(uuid, 36), root = this.masterRoot, name = this.repo.meta('master_file:' + id);
    if (root && name && basename(name) === name && existsSync(join(root, name))) renameSync(join(root, name), asideName(root, name));
    await this.exportMaster(id);
  }

  /** Excel compatibility profile of the generated files (setting; default: only functions every Excel knows). */
  excelProfile(): ExcelProfile { return this.repo.meta('excel_profile') === 'excel365' ? 'excel365' : 'kompatibel'; }

  setExcelProfile(profile: unknown) {
    if (!EXCEL_PROFILES.includes(profile as ExcelProfile)) throw Error('Ungültiges Excel-Profil.');
    this.repo.setMeta('excel_profile', profile as string);
  }

  /** The values as written to the file: the common ancestor for a later merge of external edits. Too large to keep reasonably: none (the merge then refuses). */
  private storeBase(uuid: string, revision: number, data: ProjectData) {
    const json = JSON.stringify({ revision, headers: data.headers, rows: data.rows } satisfies MergeBase);
    this.repo.setMeta('master_base:' + uuid, json.length <= 4_000_000 ? json : '');
  }

  private checkSheets(sheets: unknown): Sheets {
    const ok = sheets && typeof sheets === 'object' && !Array.isArray(sheets) && Object.keys(sheets).length <= importLimits.sheets
      && Object.values(sheets).every((rows) => Array.isArray(rows) && rows.length <= importLimits.rows && rows.every((r) => Array.isArray(r) && r.length <= importLimits.columns && r.every((c) => typeof c === 'string' && c.length <= importLimits.cell)));
    if (!ok) throw Error('Ungültige Mastervorlage.');
    return joinLong(sheets as Sheets);
  }

  /** Reads the file's work package rows in the project's column order and checks identity, version and structure. Nothing is changed. */
  private mergeInput(uuid: string, input: unknown) {
    const sheets = this.checkSheets(input), data = this.repo.data(uuid);
    const problems = checkMaster(sheets).filter((f) => f.severity === 'error' && f.code !== 'counter-behind');
    if (problems.length) throw Error(`Die Datei verletzt den Excel-Vertrag (${problems.length} Fehler): ` + problems.slice(0, 5).map((f) => `${f.sheet}: ${f.message}`).join('; '));
    const origin = sheets['Projekt']?.[1]?.[0] ?? '';
    if (origin !== uuid && this.repo.meta('master_origin:' + uuid) !== origin) throw Error('Diese Master-Datei gehört zu einem anderen Projekt.');
    if (Number(sheets['Projekt']?.[1]?.[4]) > FORMAT_VERSION) throw Error('Die Datei hat eine neuere Formatversion als diese Anwendung.');
    const raw = this.repo.meta('master_base:' + uuid);
    if (!raw) throw Error('Für dieses Projekt gibt es keinen gespeicherten Ausgangsstand. Bitte zuerst den automatischen Master-Export einrichten und die Datei von dort bearbeiten.');
    const base = JSON.parse(raw) as MergeBase;
    const head = (sheets['Arbeitspakete']?.[0] ?? []).map((x) => x.trim());
    if (JSON.stringify(head) !== JSON.stringify(data.headers)) throw Error('Die Spalten der Datei weichen vom Projekt ab. Strukturänderungen werden nicht per Merge übernommen; importieren Sie die Datei als neues Projekt.');
    const rows = (sheets['Arbeitspakete'] ?? []).slice(1).filter((r) => r.some((c) => c.trim() !== '')).map((r) => data.headers.map((_, c) => {
      const t = data.defs?.fields.find((f) => f.col === c)?.type;
      const v = r[c] ?? '';
      if (t && /^-?\d+(\.\d+)?$/.test(v.trim()) && ['Zahl', 'Währung', 'Prozent'].includes(t)) return t === 'Währung' ? Number(v).toFixed(2) : v.trim();
      return v;
    }));
    // configuration sheets that differ are reported, not merged
    const now = masterSheets(data, { id: uuid, name: this.repo.info(uuid).name, revision: this.repo.info(uuid).revision });
    const notes = Object.keys({ ...now, ...sheets }).filter((n) => !['Projekt', 'Arbeitspakete', 'Delegation-Baseline', 'Auswahllisten', 'Historie'].includes(n) && !n.startsWith('Ergebnis ') && JSON.stringify(now[n] ?? null) !== JSON.stringify(sheets[n] ?? null))
      .map((n) => `Blatt „${n}“ weicht vom Projekt ab; Konfigurationsänderungen werden nicht per Merge übernommen.`);
    return { data, base, rows, notes };
  }

  /** What an externally edited master workbook would change. Nothing is written. */
  previewMasterMerge(uuid: unknown, sheets: unknown, fileHash?: unknown) {
    const id = text(uuid, 36), { data, base, rows, notes } = this.mergeInput(id, sheets);
    const plan = planMerge(data, base, rows, null);
    return { changes: plan.changes, notes: [...notes, ...plan.notes], baseRevision: base.revision, revision: this.repo.info(id).revision,
      token: { revision: this.repo.info(id).revision, target: this.targetHash(id), content: hashOf(Buffer.from(JSON.stringify(sheets))), file: typeof fileHash === 'string' ? fileHash : '' } };
  }

  /** Applies the chosen changes after a backup. The same revision check as every other write; the master file is updated afterwards. */
  async applyMasterMerge(uuid: unknown, sheets: unknown, accept: unknown, token?: unknown) {
    const id = text(uuid, 36);
    if (!Array.isArray(accept) || accept.some((k) => typeof k !== 'string')) throw Error('Ungültige Eingabe.');
    const input = this.mergeInput(id, sheets);
    const seen = token as { revision?: number; target?: string; content?: string; file?: string } | undefined;
    const current = () => {
      if (!seen || seen.content !== hashOf(Buffer.from(JSON.stringify(sheets))) || seen.revision !== this.repo.info(id).revision || seen.target !== this.targetHash(id)) throw Error('Projekt oder Datei wurden seit der Vorschau geändert. Bitte die Vorschau neu öffnen.');
    };
    current();
    await this.backup(id, 'pre-import');
    current(); // the backup takes time; nothing may have moved meanwhile
    const info = this.repo.info(id), data = this.repo.data(id);
    const plan = planMerge(data, input.base, input.rows, accept as string[]);
    if (plan.applied) {
      const next = this.repo.replace(id, info.name, { ...data, rows: plan.rows, ...(plan.defs ? { defs: plan.defs } : {}) }, info.revision, undefined, 'Master-Merge');
      this.log(id, plan.changes.filter((c) => (accept as string[]).includes(c.key) && c.state !== 'rejected').map((c) => entry(next.revision, 'Master-Excel übernommen', c.objectId, c.column, c.before, c.after)));
      this.changed(id);
    }
    // The merged file is the one in the master folder: it is kept under a second name (with the values not taken), then publishing is free again.
    if (seen?.file && seen.file === this.targetHash(id)) await this.resolveMaster(id).catch(() => {});
    return { applied: plan.applied, rejected: plan.changes.filter((c) => (accept as string[]).includes(c.key) && c.state === 'rejected') };
  }

  /** Chooses (or switches off) the folder. The live database must never be inside it. */
  async setMasterRoot(path: string | null) {
    if (path) {
      const folded = (p: string) => (process.platform === 'win32' ? resolve(p).toLowerCase() : resolve(p));
      if ((folded(path) + sep).startsWith(folded(this.dataDir) + sep) || folded(this.dataDir).startsWith(folded(path) + sep) || folded(path) === folded(this.dataDir)) {
        throw Error('Das Datenverzeichnis der App (mit der aktiven Datenbank) und sein Umfeld sind als Ziel nicht zulässig.');
      }
    }
    this.repo.setMeta('master_root', path ? resolve(path) : '');
    for (const p of this.repo.list()) { for (const k of ['master_rev:', 'master_at:']) /* file name and fingerprint stay: an own unchanged file is recognised, any other is protected */ this.repo.setMeta(k + p.uuid, ''); this.setError('master:' + p.uuid, null); }
    if (path) for (const p of this.repo.list()) await this.exportMaster(p.uuid).catch(() => {});
  }

  /** Manual immediate update of one project (or all projects). Reports the failure instead of hiding it. */
  async exportMasterNow(uuid?: unknown) {
    if (!this.masterRoot) throw Error('Bitte zuerst einen Zielordner für den automatischen Excel-Export wählen.');
    for (const p of uuid ? [this.repo.info(text(uuid, 36))] : this.repo.list()) await this.exportMaster(p.uuid);
  }

  /** Runs backups one after another and records failures so they stay visible. */
  backup(key: unknown, reason: BackupReason = 'change'): Promise<void> {
    const id = text(key, 36);
    if (!Object.hasOwn(REASON_TEXT, reason)) throw Error('Ungültige Eingabe.');
    const run = this.queue.then(async () => {
      this.cancel(id);
      try {
        if (id === 'full') await backupAll(this.repo, this.backupRoot, new Date(), reason, this.policy());
        else await backupProject(this.repo, this.backupRoot, id, new Date(), reason, this.policy());
        this.setError(id, null);
        if (id !== 'full') this.mirror(id);
      } catch (e) {
        const message = 'Sicherung fehlgeschlagen: ' + explain(e, this.backupRoot);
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
      this.setError('mirror:' + uuid, 'Zielordner: ' + explain(e, this.mirrorRoot ?? undefined) + ' Neuer Versuch folgt.');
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

  private policy() { return parsePolicy(this.repo.meta('backup_policy')); }
  backupSettings() { return this.policy(); }

  /**
   * A shorter retention or a smaller history limit is only stored after the user confirmed what gets lost.
   * Histories are trimmed only after a protected copy of them exists.
   */
  async setBackupSettings(input: unknown, confirmed?: unknown): Promise<{ saved: boolean; affected: number; entries: number }> {
    const next = validatePolicy(input), now = new Date(), former = this.policy();
    const dirs = [join(this.backupRoot, 'full'), ...this.repo.list().filter((p) => !p.archivedAt).map((p) => projectDir(this.backupRoot, p.uuid))];
    const affected = dirs.reduce((n, dir) => n + Math.max(0, expiring(dir, now, next.retention).length - expiring(dir, now, former.retention).length), 0);
    const long = next.historyLimit < former.historyLimit ? this.repo.list().map((p) => ({ id: p.uuid, over: this.history(p.uuid).length - next.historyLimit })).filter((p) => p.over > 0) : [];
    const entries = long.reduce((n, p) => n + p.over, 0);
    if ((affected || entries) && confirmed !== true) return { saved: false, affected, entries };
    if (long.length) for (const key of [...long.map((p) => p.id), 'full']) await this.backup(key, 'pre-trim');
    this.repo.setMeta('backup_policy', JSON.stringify(next));
    for (const p of long) this.storeHistory(p.id, this.history(p.id));
    return { saved: true, affected, entries };
  }

  /** What is saved, what is not, and how much room it takes. The history size is an estimate of its text, not of the database file. */
  backupStatus(uuid?: unknown) {
    const policy = this.policy(), projects = this.repo.list();
    const unsaved = projects.filter((p) => p.backupRevision !== p.revision).length;
    const errors = [this.error('full'), ...projects.map((p) => this.error(p.uuid))].filter(Boolean) as string[];
    const newest = [this.newest('full')?.createdAt ?? '', ...projects.map((p) => p.lastBackupAt ?? '')].sort().at(-1) || null;
    // the default folder does not exist before the first backup
    const reachable = existsSync(this.backupRoot) || !this.repo.meta('backup_root');
    const mirrorPending = this.mirrorRoot ? projects.filter((p) => this.repo.meta('mirror:' + p.uuid) !== String(p.revision)).length : 0;
    let bytes = 0, sets = 0, kept = 0;
    const projectsRoot = join(this.backupRoot, 'projects');
    const dirs = [join(this.backupRoot, 'full'), ...(existsSync(projectsRoot) ? readdirSync(projectsRoot).filter((n) => UUID.test(n)).map((n) => join(projectsRoot, n)) : [])];
    for (const dir of dirs) for (const set of listSets(dir)) {
      sets++;
      if (set.manifest.protected) kept++;
      for (const f of set.manifest.files) bytes += size(join(dir, f.name));
    }
    let free: number | null = null;
    try { const s = statfsSync(this.backupRoot); free = s.bavail * s.bsize; } catch { /* unknown */ }
    const history = typeof uuid === 'string' && projects.some((p) => p.uuid === uuid) ? this.history(uuid) : null;
    const db = join(this.dataDir, 'prozesstracking.db');
    const warnings = [
      ...(policy.storageWarningMB && bytes > policy.storageWarningMB * 1_000_000 ? [`Die Sicherungen belegen mehr als ${policy.storageWarningMB / 1000} GB. Es wird deshalb nichts gelöscht.`] : []),
      ...(free !== null && free < Math.max(500_000_000, 3 * size(db)) ? ['Am Sicherungsziel ist wenig Speicher frei.'] : []),
    ];
    return {
      state: !reachable ? 'Sicherungsordner nicht erreichbar' : errors.length ? 'Sicherung fehlgeschlagen' : unsaved ? 'Änderungen noch nicht gesichert' : newest ? 'Sicherung erfolgreich' : 'Noch keine Sicherung',
      lastOk: newest, next: policy.intervalMinutes ? new Date(this.periodicAt + policy.intervalMinutes * 60_000).toISOString() : null,
      target: this.backupRoot, mirror: this.mirrorRoot, mirrorPending, lastError: errors[0] ?? null, unsaved,
      databaseBytes: size(db), walBytes: size(db + '-wal'), backupBytes: bytes, sets, protectedSets: kept, freeBytes: free, warnings,
      history: history ? { entries: history.length, bytesEstimate: Buffer.byteLength(JSON.stringify(history)), oldest: history[0]?.at ?? null, newest: history.at(-1)?.at ?? null } : null,
    };
  }

  /** Protection and note of a set in the current folder; former folders are only read. */
  protectBackup(key: unknown, createdAt: unknown, on: unknown, description: unknown) {
    const id = text(key, 36);
    if (id !== 'full' && !UUID.test(id)) throw Error('Ungültige Eingabe.');
    protectSet(id === 'full' ? join(this.backupRoot, 'full') : projectDir(this.backupRoot, id), text(createdAt, 40), on === true, text(description, 200).trim());
  }

  private newest(key: string) {
    return listSets(key === 'full' ? join(this.backupRoot, 'full') : projectDir(this.backupRoot, key)).find((s) => s.valid)?.manifest;
  }
  private fullDirty() { return this.repo.meta('full_fingerprint') !== this.repo.fingerprint(); }

  private async run(keys: string[], reason: BackupReason): Promise<string[]> {
    const failed: string[] = [];
    for (const key of keys) await this.backup(key, reason).catch((e) => failed.push((e as Error).message));
    return failed;
  }

  /** Mirror and master workbook retries and the rotation of idle projects. Independent of the backup settings. */
  private async upkeep() {
    this.retryMirror();
    if (this.masterRoot) for (const p of this.repo.list()) if (this.repo.meta('master_rev:' + p.uuid) !== String(p.revision)) await this.exportMaster(p.uuid).catch(() => {});
    this.applyRetention();
  }

  /** Projects with changes that are not backed up and what has no restore point of today yet. */
  private pending(): string[] {
    const today = todayKey();
    const stale = (at: string | null) => !at || todayKey(new Date(at)) !== today;
    const keys = this.repo.list()
      .filter((p) => p.backupRevision !== p.revision || (!p.archivedAt && stale(p.lastBackupAt)))
      .map((p) => p.uuid);
    if (stale(this.newest('full')?.createdAt ?? null)) keys.push('full');
    return keys;
  }

  /** On quit and on project switch (if configured) and on request: backs up what changed and creates the daily restore point. */
  async flush(event?: 'shutdown' | 'project-switch'): Promise<string[]> {
    await this.upkeep();
    const policy = this.policy();
    if ((event === 'shutdown' && !policy.onExit) || (event === 'project-switch' && !policy.onProjectSwitch)) return [];
    const keys = this.pending();
    if (!keys.includes('full') && this.fullDirty()) keys.push('full');
    return this.run(keys, event ?? 'change');
  }

  /** After the start of the app. With the setting off, only what is overdue anyway is made up for. */
  async startup(now = Date.now()): Promise<string[]> {
    this.periodicAt = this.upkeepAt = now;
    await this.upkeep();
    if (!this.policy().onStart) return this.run(this.pending(), 'daily');
    // Several starts in a row: a start copy of exactly this state, younger than ten minutes, is enough.
    const recent = (key: string) => { const m = this.newest(key); return m?.reason === 'startup' && now - Date.parse(m.createdAt) < 600_000 ? m : null; };
    const keys = this.repo.list().filter((p) => !p.archivedAt || p.backupRevision !== p.revision).filter((p) => recent(p.uuid)?.revision !== p.revision).map((p) => p.uuid);
    if (!recent('full') || this.fullDirty()) keys.push('full');
    return this.run(keys, 'startup');
  }

  /** The one clock of the automatic backups, called every minute. After standby it makes up for missed runs once. */
  async tick(now = Date.now()): Promise<string[]> {
    const failed: string[] = [];
    if (now - this.upkeepAt >= 600_000) {
      this.upkeepAt = now;
      await this.upkeep();
      failed.push(...await this.run(this.pending(), 'daily'));
    }
    const { intervalMinutes, onlyIfChanged } = this.policy();
    if (intervalMinutes && now - this.periodicAt >= intervalMinutes * 60_000) {
      this.periodicAt = now;
      const keys = this.repo.list().filter((p) => (onlyIfChanged ? p.backupRevision !== p.revision : !p.archivedAt)).map((p) => p.uuid);
      if (!onlyIfChanged || this.fullDirty()) keys.push('full');
      failed.push(...await this.run(keys, 'periodic'));
    }
    return failed;
  }

  /** Folders used before. They are only read, never written or cleaned up. */
  formerRoots(): string[] {
    try {
      const list = JSON.parse(this.repo.meta('backup_roots') || '[]');
      return Array.isArray(list) ? list.filter((p) => typeof p === 'string' && !samePath(p, this.backupRoot)) : [];
    } catch {
      return [];
    }
  }

  private saveFormerRoots(roots: string[], current = this.backupRoot) {
    const unique = roots.filter((p, i) => !samePath(p, current) && roots.findIndex((q) => samePath(p, q)) === i);
    this.repo.setMeta('backup_roots', JSON.stringify(unique));
  }

  private useRoot(path: string) {
    const next = resolve(path), former = [this.backupRoot, ...this.formerRoots()];
    this.repo.setMeta('backup_root', next);
    this.saveFormerRoots(former, next);
  }

  async setBackupRoot(path: string) {
    this.useRoot(path);
    for (const p of this.repo.list()) await this.backup(p.uuid).catch(() => {});
    await this.backup('full').catch(() => {});
  }

  /** Makes an existing backup folder, e.g. from another installation, visible for restoring. */
  addBackupRoot(path: string) {
    const root = resolve(path);
    if (!existsSync(join(root, 'projects')) && !existsSync(join(root, 'full'))) {
      throw Error('In diesem Ordner liegen keine ProzessTracking-Sicherungen (Unterordner "projects" oder "full").');
    }
    this.saveFormerRoots([...this.formerRoots(), root]);
    this.changed();
  }

  /** Forgets the folder. No file is deleted. */
  removeBackupRoot(path: unknown) {
    const root = text(path, 4000);
    this.saveFormerRoots(this.formerRoots().filter((p) => !samePath(p, root)));
    this.changed();
  }

  private knownRoot(root: unknown): string {
    if (root === undefined || root === null) return this.backupRoot;
    const found = [this.backupRoot, ...this.formerRoots()].find((p) => samePath(p, text(root, 4000)));
    if (!found) throw Error('Unbekannter Sicherungsordner.');
    return found;
  }

  /** Restore points of all projects and all known folders, including deleted projects. */
  restorePoints() {
    const known = new Map(this.repo.list().map((p) => [p.uuid, p]));
    const roots: { path: string; current: boolean; state: 'erreichbar' | 'nicht erreichbar' | 'beschädigt' }[] = [];
    const points = new Map<string, any>(), full: any[] = [];
    for (const [i, root] of [this.backupRoot, ...this.formerRoots()].entries()) {
      const current = i === 0;
      let damaged = false;
      try {
        // The current default folder does not exist before the first backup.
        if (!current && !existsSync(root)) throw Error('missing');
        const dir = join(root, 'projects');
        for (const uuid of existsSync(dir) ? readdirSync(dir).filter((n) => UUID.test(n)) : []) {
          const sets = listSets(join(dir, uuid));
          const newest = sets.find((x) => x.valid);
          const project = known.get(uuid);
          for (const set of sets) {
            damaged ||= !set.valid;
            const m = set.manifest;
            // The same set copied to several folders is shown once, with all its locations.
            const key = [uuid, m.createdAt, m.revision, set.valid, m.files.map((f) => f.sha256).join()].join('|');
            const seen = points.get(key);
            if (seen) { seen.locations.push(root); continue; }
            const idle = project ? !!project.archivedAt : !!this.repo.meta('deleted:' + uuid);
            points.set(key, {
              uuid, deleted: !project, archived: !!project?.archivedAt, createdAt: m.createdAt, revision: m.revision, projectName: m.projectName,
              valid: set.valid, root, current, locations: [root], bytes: m.files.reduce((n, f) => n + size(join(dir, uuid, f.name)), 0), reason: m.reason ? REASON_TEXT[m.reason] ?? m.reason : 'ältere Version', protected: !!m.protected, description: m.description ?? '',
              reserve: current && idle && set === newest && m.day < cutoffDay(new Date()),
            });
          }
        }
        for (const set of listSets(join(root, 'full'))) {
          damaged ||= !set.valid;
          const m = set.manifest;
          full.push({ createdAt: m.createdAt, valid: set.valid, root, current, reason: m.reason ? REASON_TEXT[m.reason] ?? m.reason : 'ältere Version', protected: !!m.protected, description: m.description ?? '' });
        }
        roots.push({ path: root, current, state: damaged ? 'beschädigt' : 'erreichbar' });
      } catch {
        roots.push({ path: root, current, state: 'nicht erreichbar' });
      }
    }
    const newestFirst = (a: any, b: any) => b.createdAt.localeCompare(a.createdAt);
    return { roots, points: [...points.values()].sort(newestFirst), full: full.sort(newestFirst) };
  }

  private setFile(dir: string, createdAt: unknown, ext: string): string {
    const set = listSets(dir).find((s) => s.manifest.createdAt === createdAt);
    const file = set?.valid ? set.manifest.files.find((f) => f.name.endsWith(ext)) : undefined;
    if (!file) throw Error('Sicherung fehlt oder ist beschädigt.');
    return join(dir, file.name);
  }

  backupFile(uuid: unknown, createdAt: unknown, root?: unknown): string {
    const id = text(uuid, 36);
    if (!UUID.test(id)) throw Error('Ungültige Eingabe.');
    const dir = projectDir(this.knownRoot(root), id);
    const path = this.setFile(dir, createdAt, '.ptdb');
    const manifest = listSets(dir).find((s) => s.manifest.createdAt === createdAt)!.manifest;
    const { info } = readPtdb(path);
    if (info.uuid !== id || info.revision !== manifest.revision) throw Error('Sicherung passt nicht zu ihrem Manifest (Projekt oder Revision).');
    return path;
  }

  /** Adds projects from a full backup that no longer exist. Existing projects are never touched. */
  restoreMissing(createdAt: unknown, root?: unknown) {
    const known = new Set(this.repo.list().map((p) => p.uuid));
    const file = this.setFile(join(this.knownRoot(root), 'full'), createdAt, '.db');
    const missing = readUntrusted(file).filter((p) => !known.has(p.info.uuid));
    const meta = missing.length ? readMeta(file) : new Map<string, string>();
    for (const p of missing) {
      this.repo.restore(p.info, p.data);
      this.keepHistory(p.info.uuid, storedHistory(meta, p.info.uuid));
      this.repo.setMeta('deleted:' + p.info.uuid, '');
      this.changed(p.info.uuid);
    }
    return missing.length;
  }

  /** The history of a restored project, as stored: nothing is cut here. */
  private keepHistory(uuid: string, list: HistoryEntry[]) {
    if (list.length) this.repo.setMeta('hist:' + uuid, JSON.stringify(list));
  }

  /**
   * Archived and deleted projects get no daily backups, so their old generations are removed here: the newest valid
   * set always stays. Active projects are rotated after each successful backup. Former folders are never touched.
   */
  applyRetention(now = new Date()) {
    const dir = join(this.backupRoot, 'projects');
    if (!existsSync(dir)) return;
    const known = new Map(this.repo.list().map((p) => [p.uuid, p]));
    for (const uuid of readdirSync(dir).filter((n) => UUID.test(n))) {
      const project = known.get(uuid);
      if (project ? !project.archivedAt : !this.repo.meta('deleted:' + uuid)) continue;
      try { rotate(join(dir, uuid), now); } catch { /* unreachable: retried by the next run */ }
    }
  }

  /**
   * Irreversibly removes the backups of a deleted project, after explicit confirmation in the interface.
   * Full backups, manual exports and anything changed by hand are not touched.
   */
  purgeDeleted(uuid: unknown, includeFormer: unknown) {
    const id = text(uuid, 36);
    if (!UUID.test(id)) throw Error('Ungültige Eingabe.');
    if (this.repo.list().some((p) => p.uuid === id)) throw Error('Nur Sicherungen gelöschter Projekte können endgültig gelöscht werden.');
    const roots = includeFormer === true ? [this.backupRoot, ...this.formerRoots()] : [this.backupRoot];
    let left = 0;
    for (const root of roots) if (existsSync(root)) left += purgeSets(projectDir(root, id));
    if (this.mirrorRoot && existsSync(this.mirrorRoot)) left += purgeMirror(this.mirrorRoot, id);
    // purged for good: the requirements of this project go too
    this.storeDialogs(this.storedDialogs().filter((d) => d.project !== id));
    return { left, formerKept: includeFormer === true ? 0 : this.formerRoots().filter((r) => existsSync(projectDir(r, id))).length };
  }

  private historySpan(list: HistoryEntry[]) { return { entries: list.length, oldest: list[0]?.at ?? null, newest: list.at(-1)?.at ?? null }; }

  preview(path: string) {
    const { info, data } = readPtdb(path);
    // Comparison with the live project of the same ID: lets people check a version before restoring it.
    let compare: { revision: number; objects: number; added: string[]; removed: string[]; addedCount: number; removedCount: number; changedCells: number; changedCount: number; changedObjects: { id: string; fields: string[] }[]; values: string[][]; newFields: string[]; goneFields: string[] } | null = null;
    try {
      if (this.repo.list().some((p) => p.uuid === info.uuid)) {
        const now = this.repo.data(info.uuid), live = new Map(now.rows.map((r) => [r[now.id] ?? '', r])), old = new Map(data.rows.map((r) => [r[data.id] ?? '', r]));
        const changedObjects: { id: string; fields: string[] }[] = [], values: string[][] = [];
        let changedCells = 0;
        for (const [id, r] of old) {
          const l = live.get(id);
          if (!l) continue;
          const fields = data.headers.filter((h, c) => { const lc = now.headers.indexOf(h); return lc >= 0 && (r[c] ?? '') !== (l[lc] ?? ''); });
          if (fields.length) { changedCells += fields.length; changedObjects.push({ id, fields }); }
          for (const f of fields) if (values.length < 100) values.push([id, f, r[data.headers.indexOf(f)] ?? '', l[now.headers.indexOf(f)] ?? '']);
        }
        compare = {
          revision: this.repo.info(info.uuid).revision, objects: now.rows.length,
          added: [...live.keys()].filter((id) => !old.has(id)).slice(0, 50), removed: [...old.keys()].filter((id) => !live.has(id)).slice(0, 50),
          addedCount: [...live.keys()].filter((id) => !old.has(id)).length, removedCount: [...old.keys()].filter((id) => !live.has(id)).length,
          changedCells, changedCount: changedObjects.length, changedObjects: changedObjects.slice(0, 50), values,
          newFields: now.headers.filter((h) => !data.headers.includes(h)), goneFields: data.headers.filter((h) => !now.headers.includes(h)),
        };
      }
    } catch { compare = null; }
    return { name: info.name, uuid: info.uuid, revision: info.revision, updatedAt: info.updatedAt, objects: data.rows.length, steps: data.steps.length, compare, path, bytes: size(path), history: this.historySpan(storedHistory(readMeta(path), info.uuid)) };
  }

  /** The objects of a stored version for the overlay: at most 200 rows. */
  previewRows(path: string) {
    const { data } = readPtdb(path);
    return { headers: data.headers, rows: data.rows.slice(0, 200), total: data.rows.length };
  }

  /** A stored version as a ZIP: project file, Excel table, read-me and checksums. Nothing of the live project is touched. */
  versionZip(path: string, dest: string) {
    const { info, data } = readPtdb(path);
    const tmp = dest + '.' + randomUUID().slice(0, 8) + '.tmp';
    try {
      const files: Record<string, string | Buffer> = {
        'LIESMICH.txt': [`Projekt: ${info.name}`, `Revision: ${info.revision}`, `Stand: ${info.updatedAt}`, `Objekte: ${data.rows.length}`, '',
          'projekt.ptdb  Projektdatei zum Öffnen in ProzessTracking', 'objekte.xlsx  Objekttabelle dieser Version', 'Die Datei ist nicht verschlüsselt und kann personenbezogene Daten enthalten.'].join('\r\n'),
        'projekt.ptdb': readFileSync(path), 'objekte.xlsx': xlsx(excelRows(data)),
      };
      files['SHA256SUMS.txt'] = Object.entries(files).map(([n, c]) => `${hashOf(Buffer.from(c))}  ${n}`).join('\n') + '\n';
      writeFileSync(tmp, zip(files));
      renameSync(tmp, dest);
    } catch (e) {
      throw Error('ZIP fehlgeschlagen: ' + explain(e));
    } finally {
      rmSync(tmp, { force: true });
    }
  }

  importCopy(path: string) {
    const { info, data } = readPtdb(path);
    const uuid = this.repo.create((info.name + ' (Import)').slice(0, 120), data, info.uuid).uuid;
    this.importRequirements(path, uuid);
    this.keepHistory(uuid, untrusted(storedHistory(readMeta(path), info.uuid)));
    return this.created(uuid);
  }

  /** Explicitly confirmed replacement of the project with the same ID, after backing it up. */
  async restoreReplace(path: string) {
    const { info, data } = readPtdb(path);
    if (this.repo.list().some((p) => p.uuid === info.uuid)) {
      // Read before the safety copy: its rotation may remove the chosen set.
      const stored = storedHistory(readMeta(path), info.uuid);
      await this.backup(info.uuid, 'pre-replace');
      // Nothing recorded since that version is lost: both histories are kept, and the replacement is noted.
      const here = this.history(info.uuid), have = new Set(here.map((e) => JSON.stringify(e)));
      const merged = [...untrusted(stored.filter((e) => !have.has(JSON.stringify(e)))), ...here].sort((a, b) => a.at.localeCompare(b.at));
      this.repo.replace(info.uuid, info.name, data, undefined, (next) => {
        this.storeHistory(info.uuid, [...merged, { ...entry(next.revision, 'Sicherung wiederhergestellt', info.name, 'Revision', '', String(info.revision)), id: randomUUID(), barrier: true }]);
      });
    } else throw Error('Kein Projekt mit dieser ID vorhanden. Bitte als Kopie importieren.');
    this.changed(info.uuid);
    return info.uuid;
  }

  /** Manual export of exactly one project; never part of rotation. */
  /** Past exports with their checksum, newest first. */
  exports(uuid: unknown): { at: string; format: string; revision: number; sha256: string; checked: string }[] {
    try { const list = JSON.parse(this.repo.meta('exports:' + text(uuid, 36)) || '[]'); return Array.isArray(list) ? list : []; } catch { return []; }
  }
  exportProject(uuid: unknown, path: string, format: 'xlsx' | 'ptdb' | 'master') {
    const id = text(uuid, 36);
    const info = this.repo.info(id), data = this.repo.data(id);
    const tmp = path + '.' + randomUUID().slice(0, 8) + '.tmp'; // never an existing file of the user
    try {
      if (format === 'ptdb') {
        const dialogs = this.storedDialogs().filter((d) => d.project === id);
        writePtdb(tmp, info, data, dialogs.length ? JSON.stringify(dialogs.map((d) => ({ ...d, drafts: [] }))) : undefined, this.repo.meta('hist:' + id) || undefined);
      }
      else if (format === 'master') {
        const sheets = masterSheets(data, { id: info.uuid, name: info.name, revision: info.revision, identities: this.repo.identities(info.uuid) }, this.history(info.uuid));
        const problems = checkMaster(sheets).filter((f) => f.severity === 'error' && f.code !== 'counter-behind');
        if (problems.length) throw Error('Die Daten verletzen den Excel-Vertrag: ' + problems.slice(0, 3).map((f) => f.message).join('; '));
        writeFileSync(tmp, masterBook(data, sheets, this.excelProfile()));
      } else writeFileSync(tmp, xlsx(excelRows(data)));
      renameSync(tmp, path);
      // what was written is read again where the format allows it, and noted with its checksum
      let checked = 'nicht geprüft';
      if (format === 'ptdb') checked = JSON.stringify(readPtdb(path).data.rows) === JSON.stringify(data.rows) ? 'zurückgelesen' : 'weicht ab';
      if (format === 'master') { try { verifyMasterFile(readFileSync(path), data); checked = 'zurückgelesen'; } catch { checked = 'weicht ab'; } }
      this.repo.setMeta('exports:' + id, JSON.stringify([{ at: new Date().toISOString(), format, revision: info.revision, sha256: hashOf(readFileSync(path)), checked }, ...this.exports(id)].slice(0, 30)));
    } catch (e) {
      throw Error('Export fehlgeschlagen: ' + explain(e));
    } finally {
      rmSync(tmp, { force: true });
    }
  }

  /** One ZIP with the master workbook, the project file and a short note. Both files are checked before they are packed. */
  exportPackage(uuid: unknown, path: string, pdf?: Uint8Array) {
    const id = text(uuid, 36), info = this.repo.info(id), data = this.repo.data(id);
    const dir = mkdtempSync(join(tmpdir(), 'pt-package-')), tmp = path + '.' + randomUUID().slice(0, 8) + '.tmp';
    try {
      const book = join(dir, 'master.xlsx'), file = join(dir, 'projekt.ptdb');
      this.exportProject(id, book, 'master');
      this.exportProject(id, file, 'ptdb');
      const core = (d: ProjectData) => JSON.stringify([d.headers, d.rows]);
      if (core(readPtdb(file).data) !== core(data)) throw Error('Die Rücklese-Prüfung der Projektdatei ist fehlgeschlagen.');
      verifyMasterFile(readFileSync(book), data);
      const note = [`Projekt: ${info.name}`, `Revision: ${info.revision}`, `Objekte: ${data.rows.length}`, '',
        'master.xlsx   Master-Arbeitsmappe', 'projekt.ptdb  Projektdatei zum Öffnen in ProzessTracking', '',
        'Geprüft beim Erstellen: Die Projektdatei und die Master-Mappe wurden zurückgelesen und mit dem Projekt verglichen.'].join('\r\n');
      const files: Record<string, string | Buffer> = { 'LIESMICH.txt': note, 'master.xlsx': readFileSync(book), 'projekt.ptdb': readFileSync(file) };
      if (pdf) files['projektbericht.pdf'] = Buffer.from(pdf);
      files['prozessdokumentation.html'] = this.documentationHtml(id);
      const matrix = this.requirementMatrix(id);
      // a leading =, +, - or @ would be read as a formula by spreadsheet programs
      const cell = (v: string) => '"' + (/^[=+\-@\t\r]/.test(v) ? "'" : '') + v.replace(/"/g, '""') + '"';
      if (matrix.length) files['anforderungen.csv'] = '\ufeff' + [['ID', 'Frage', 'Antwort', 'Herkunft', 'Status', 'Umgesetzt durch'], ...matrix].map((r) => r.map(cell).join(';')).join('\r\n');
      const today = todayKey(), broken = data.rows.filter((r) => violations(data, r, today).length).length;
      files['pruefbericht.txt'] = [`Projekt: ${info.name} (Revision ${info.revision})`, `Geprüft am ${today}`, `Felder: ${data.headers.length}, Prozessschritte: ${data.steps.length}, Objekte: ${data.rows.length}`,
        `Objekte mit Regelverletzungen: ${broken}`, 'Master-Arbeitsmappe und Projektdatei zurückgelesen und verglichen: ja'].join('\r\n');
      // goal, open questions and assumptions of the project, if it has them
      if (data.help?.intro) files['projektbeschreibung.txt'] = data.help.intro;
      const sums = Object.entries(files).map(([name, content]) => ({ name, sha256: hashOf(Buffer.from(content)) }));
      files['manifest.json'] = JSON.stringify({ project: info.name, revision: info.revision, created: new Date().toISOString(), verified: ['master.xlsx', 'projekt.ptdb'], files: sums }, null, 2);
      files['SHA256SUMS.txt'] = sums.map((f) => `${f.sha256}  ${f.name}`).join('\n') + '\n';
      writeFileSync(tmp, zip(files));
      renameSync(tmp, path);
    } catch (e) {
      throw Error('Paket fehlgeschlagen: ' + explain(e));
    } finally {
      rmSync(tmp, { force: true }); rmSync(dir, { recursive: true, force: true });
    }
  }

  // --- conversations with the assistant: kept in the database, so they are part of the full backup ---

  private storedChats(raw = this.repo.meta('ai:chats')): Chat[] {
    try {
      const list = JSON.parse(raw || '[]');
      return Array.isArray(list) ? list.filter((c): c is Chat => !!c && typeof c.id === 'string' && typeof c.title === 'string' && typeof c.updatedAt === 'string' && Array.isArray(c.messages)) : [];
    } catch { return []; }
  }
  chats() { return this.storedChats().map(({ id, title, updatedAt, unfinished }) => ({ id, title, updatedAt, unfinished: !!unfinished })); }
  chat(id: unknown) { return this.storedChats().find((c) => c.id === id) ?? null; }
  /** Newest first; the oldest conversations drop out above the limit. */
  saveChat(chat: Chat) {
    // a long conversation is shortened, never silently left unsaved: first old tool results, then the oldest questions
    const big = () => JSON.stringify(chat).length > 600_000;
    if (big()) chat = { ...chat, messages: (chat.messages as { role: string; content: string }[]).map((m) => (m.role === 'tool' && m.content.length > 500 ? { ...m, content: '{"note":"gekürzt"}' } : m)) as Chat['messages'] };
    while (big()) {
      const next = (chat.messages as { role: string }[]).findIndex((m, i) => i > 0 && m.role === 'user');
      if (next < 0) return;
      chat = { ...chat, messages: chat.messages.slice(next) };
    }
    this.repo.setMeta('ai:chats', JSON.stringify([chat, ...this.storedChats().filter((c) => c.id !== chat.id)].slice(0, CHAT_LIMIT)));
    this.changed();
  }
  deleteChat(id: unknown) {
    // an open requirements dialog goes with its conversation; the one of a created project stays as its traceability
    const dialog = this.storedChats().find((c) => c.id === id)?.dialog;
    if (dialog) this.repo.setMeta('ai:dialogs', JSON.stringify(this.storedDialogs().filter((d) => d.id !== dialog || !!d.project)));
    this.repo.setMeta('ai:chats', JSON.stringify(this.storedChats().filter((c) => c.id !== id)));
    this.changed();
  }

  /** Restores settings only. Folders are taken over only if they exist on this computer. */
  restoreSettings(createdAt: unknown, root?: unknown): string[] {
    const meta = readMeta(this.setFile(join(this.knownRoot(root), 'full'), createdAt, '.db'));
    const skipped: string[] = [];
    const theme = meta.get('theme'), scale = Number(meta.get('font_scale') ?? 100);
    if (theme) this.setAppearance(theme, scale);
    const policy = meta.get('backup_policy');
    if (policy) this.repo.setMeta('backup_policy', JSON.stringify(parsePolicy(policy)));
    for (const [key, label] of [['backup_root', 'Sicherungsordner'], ['mirror_root', 'Zielordner']] as const) {
      const path = meta.get(key);
      if (!path) continue;
      if (existsSync(path) && statSync(path).isDirectory()) {
        if (key === 'backup_root') this.useRoot(path);
        else this.repo.setMeta(key, path);
      }
      else skipped.push(label + ' nicht vorhanden: ' + path);
    }
    // conversations that are missing here come back; existing ones are not overwritten
    const here = this.storedChats(), known = new Set(here.map((c) => c.id));
    const back = this.storedChats(meta.get('ai:chats') ?? null).filter((c) => !known.has(c.id));
    if (back.length) this.repo.setMeta('ai:chats', JSON.stringify([...here, ...back].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).slice(0, CHAT_LIMIT)));
    const dialogs = this.storedDialogs(), mine = new Set(dialogs.map((d) => d.id));
    const lost = this.storedDialogs(meta.get('ai:dialogs') ?? null).filter((d) => !mine.has(d.id));
    if (lost.length) this.storeDialogs([...dialogs, ...lost]);
    this.changed();
    return skipped;
  }

  close() {
    for (const key of [...this.timers.keys()]) this.cancel(key);
    this.repo.close();
  }
}
