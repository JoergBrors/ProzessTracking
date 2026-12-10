// Every public operation of AppService and what the AI assistant may do with it (epic #19, section 3).
// tests/unit/ai-mcp.test.mjs fails when an operation is added without an entry here.

export type Availability =
  /** Offered as an MCP tool. */
  | { status: 'supported'; tool: string }
  /** Wanted, not built. `write` operations additionally need the change plan with user approval. */
  | { status: 'planned'; kind: 'read' | 'write' | 'artifact' }
  /** Never offered to a model. */
  | { status: 'excluded'; reason: string };

const tool = (name: string): Availability => ({ status: 'supported', tool: name });
const planned = (kind: 'read' | 'write' | 'artifact'): Availability => ({ status: 'planned', kind });
const excluded = (reason: string): Availability => ({ status: 'excluded', reason });

const FOLDER = 'Wählt oder ändert Ordner auf dem Rechner; nur über den Dialog der Anwendung.';
const DESTRUCTIVE = 'Löscht oder ersetzt Daten endgültig; bleibt eine Handlung des Benutzers.';
const INTERNAL = 'Interner Ablauf der Anwendung, keine fachliche Operation.';

export const INVENTORY: Record<string, Availability> = {
  // read
  overview: tool('project_list'),
  open: tool('project_get'),
  history: tool('history_list'),
  delegations: tool('delegation_list'),
  portfolio: tool('portfolio_overview'),
  catalog: tool('template_catalog'),
  health: tool('project_health'),
  masterState: tool('project_health'),
  selectForDelegation: planned('read'),
  previewDelegation: planned('read'),
  previewMasterMerge: planned('read'),
  restorePoints: planned('read'),
  excelProfile: planned('read'),
  preview: excluded('Liest eine Datei von einem beliebigen Pfad; Dateien kommen nur über den Dialog.'),
  settings: excluded('Enthält Pfade des Rechners.'),
  formerRoots: excluded('Enthält Pfade des Rechners.'),
  previewRows: excluded('Liest eine Datei von einem beliebigen Pfad.'),
  versionZip: excluded('Schreibt eine Datei an einen beliebigen Pfad.'),
  backupFile: excluded('Liefert einen Pfad des Rechners.'),
  // writes, only through a change plan with approval
  planChanges: tool('change_propose'),
  planDraft: tool('project_draft'),
  createDraft: excluded('Legt ein Projekt an; das tut nur der Benutzer.'),
  planExtension: tool('project_extend'),
  applyExtension: excluded('Übernimmt eine Vorschau; das tut nur der Benutzer.'),
  applyChanges: excluded('Übernimmt eine Vorschau; das tut nur der Benutzer.'),
  createDemo: planned('write'),
  createExample: tool('project_manage'),
  createFromImport: planned('write'),
  createTemplate: tool('project_manage'),
  importMaster: planned('write'),
  rename: tool('project_manage'),
  archive: tool('project_manage'),
  duplicate: tool('project_manage'),
  setValue: planned('write'),
  addObject: planned('write'),
  addColumn: planned('write'),
  renameFields: planned('write'),
  setLayout: planned('write'),
  setHelp: planned('write'),
  setEntry: planned('write'),
  setDefinitions: planned('write'),
  setRelations: planned('write'),
  saveRules: planned('write'),
  issueNumber: planned('write'),
  closeReservation: planned('write'),
  moveCard: planned('write'),
  setDelegationStatus: tool('project_manage'),
  applyDelegation: planned('write'),
  applyMasterMerge: planned('write'),
  // files the user saves through a dialog
  exportReport: tool('file_offer'),
  exportPortfolio: tool('file_offer'),
  reportHtml: tool('file_offer'),
  documentationHtml: tool('file_offer'),
  exports: tool('export_list'),
  patchDraft: tool('draft_update'),
  linkDialog: { status: 'excluded', reason: 'nur nach Bestätigung durch den Benutzer' },
  requirementMatrix: tool('file_offer'),
  planDesign: tool('project_design'),
  designRevision: tool('project_design'),
  createDesign: { status: 'excluded', reason: 'nur nach Bestätigung durch den Benutzer' },
  dialog: tool('requirements_get'),
  saveDialog: tool('requirements_ask'),
  exportPackage: tool('file_offer'),
  exportDelegation: tool('file_offer'),
  exportProject: tool('file_offer'),
  exportMaster: planned('artifact'),
  exportMasterNow: planned('artifact'),
  backup: tool('project_manage'),
  practiceWorkbook: planned('artifact'),
  savePracticeWorkbook: planned('artifact'),
  saveDemoFiles: planned('artifact'),
  chats: excluded('Gespräche des Benutzers; ein Modell sieht nur das laufende.'),
  chat: excluded('Gespräche des Benutzers; ein Modell sieht nur das laufende.'),
  saveChat: excluded(INTERNAL),
  deleteChat: excluded(DESTRUCTIVE),
  // never
  remove: excluded(DESTRUCTIVE),
  resetExample: excluded(DESTRUCTIVE),
  restoreReplace: excluded(DESTRUCTIVE),
  restoreMissing: excluded(DESTRUCTIVE),
  restoreSettings: excluded(DESTRUCTIVE),
  purgeDeleted: excluded(DESTRUCTIVE),
  applyRetention: excluded(DESTRUCTIVE),
  resolveMaster: excluded('Entscheidet über eine fremde Datei im Zielordner.'),
  masterRoot: excluded(FOLDER),
  backupRoot: excluded(FOLDER),
  mirrorRoot: excluded(FOLDER),
  setMasterRoot: excluded(FOLDER),
  setMirrorRoot: excluded(FOLDER),
  setBackupRoot: excluded(FOLDER),
  addBackupRoot: excluded(FOLDER),
  removeBackupRoot: excluded(FOLDER),
  importCopy: excluded('Liest eine Datei von einem beliebigen Pfad.'),
  importJson: excluded('Liest eine Datei von einem beliebigen Pfad.'),
  setAppearance: excluded('Darstellung der Anwendung.'),
  setExcelProfile: excluded('Einstellung der Anwendung.'),
  retryMirror: excluded(INTERNAL),
  flush: excluded(INTERNAL),
  startup: excluded(INTERNAL),
  tick: excluded(INTERNAL),
  backupSettings: excluded('Einstellung der Anwendung.'),
  setBackupSettings: excluded('Einstellung der Anwendung.'),
  protectBackup: excluded('Entscheidet, was die Rotation löschen darf.'),
  close: excluded(INTERNAL),
};
