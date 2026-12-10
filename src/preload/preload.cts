// One function per use case; the renderer gets no generic IPC, file or SQL access.
const { contextBridge, ipcRenderer } = require('electron') as typeof import('electron');

const names = [
  'settings', 'setAppearance', 'overview', 'health', 'open', 'createDemo', 'createFromImport', 'importJson', 'rename', 'duplicate', 'archive', 'remove',
  'setValue', 'addObject', 'addColumn', 'renameFields', 'setLayout', 'saveRules', 'backupNow', 'flush', 'backupSettings', 'setBackupSettings', 'protectBackup', 'backupStatus', 'listHistory', 'previewRollback', 'rollbackValue', 'previewedHistory', 'restorePoints', 'previewBackup',
  'chooseMasterRoot', 'clearMasterRoot', 'exportMasterNow', 'previewMasterMerge', 'setExcelProfile', 'catalog', 'saveDemoFiles', 'history', 'applyMasterMerge', 'previewFile', 'previewedRows', 'exportPreviewedZip', 'importPreviewed', 'replacePreviewed', 'restoreMissing', 'restoreSettings', 'exportProject', 'exportReport', 'exportPortfolio', 'chooseBackupRoot', 'chooseMirrorRoot', 'clearMirrorRoot',
  'createExample', 'resetExample', 'practiceWorkbook', 'savePracticeWorkbook', 'addBackupRoot', 'removeBackupRoot', 'purgeDeleted', 'setHelp', 'setEntry', 'setDefinitions', 'setRelations', 'requirementMatrix', 'createTemplate', 'delegations', 'selectForDelegation', 'setDelegationStatus', 'moveCard', 'portfolio', 'importMaster', 'resolveMaster', 'closeReservation', 'exportDelegation', 'previewDelegation', 'applyDelegation', 'previewDelete', 'deleteObjects', 'listTrash', 'restoreObjects', 'purgeObjects',
  'aiStatus', 'aiSave', 'aiForget', 'aiModels', 'aiTest', 'aiAsk', 'aiCancel', 'aiApply', 'aiDiscard', 'aiSaveFile', 'aiChats', 'aiChat', 'aiChatDelete', 'aiWindow', 'aiDock', 'aiConsentOpen', 'aiConsentGive', 'aiConsents', 'aiConsentRevoke', 'aiProviderPolicy', 'aiReport', 'aiServers', 'aiServerAdd', 'aiServerRemove', 'aiServerLogin', 'aiServerCheck', 'aiExternalApply', 'aiExternalDiscard', 'aiAnswer', 'aiEval', 'aiEditDraft',
] as const;

contextBridge.exposeInMainWorld('pt', {
  ...Object.fromEntries(names.map((name) => [name, async (...args: unknown[]) => {
    const reply = await ipcRenderer.invoke('pt:' + name, ...args);
    if (!reply.ok) throw new Error(reply.error);
    return reply.value;
  }])),
  onAiStep: (handler: (step: unknown) => void) => { ipcRenderer.removeAllListeners('pt:ai-step'); ipcRenderer.on('pt:ai-step', (_e, step: unknown) => handler(step)); },
  onAiText: (handler: (text: string) => void) => { ipcRenderer.removeAllListeners('pt:ai-text'); ipcRenderer.on('pt:ai-text', (_e, text: string) => handler(text)); },
  onCommand: (handler: (command: string) => void) => ipcRenderer.on('pt:command', (_e, command: string) => handler(command)),
});
