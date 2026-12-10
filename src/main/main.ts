import { app, BrowserWindow, dialog, ipcMain, Menu, net, protocol, session, utilityProcess, type IpcMainInvokeEvent, type MenuItemConstructorOptions } from 'electron';
import { VIEW_DEFS, viewIndex } from '../domain/views.js';
import * as ai from './ai.js';
import * as consent from './consent.js';
import * as mcpServers from './mcp-servers.js';
import { writeFileSync, mkdirSync } from 'node:fs';
import { join, normalize, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const dist = fileURLToPath(new URL('..', import.meta.url));
const ORIGIN = 'app://bundle';
const CSP = "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'";

// Development and debug builds use their own name and data directory. The override exists for tests only.
const debugBuild = !app.isPackaged || app.getName().endsWith('Debug');
const appName = debugBuild ? 'ProzessTracking Debug' : 'ProzessTracking';
app.setName(appName);
// The live database stays on this computer: %LOCALAPPDATA% on Windows, never the roaming profile.
let formerDataDir = '';
const testDataDir = !app.isPackaged ? process.env['PT_DATA_DIR'] : undefined;
if (testDataDir) app.setPath('userData', testDataDir);
else if (!app.commandLine.hasSwitch('user-data-dir')) {
  const base = process.platform === 'win32' ? process.env['LOCALAPPDATA'] || join(app.getPath('home'), 'AppData', 'Local') : app.getPath('appData');
  app.setPath('userData', join(base, appName));
  formerDataDir = join(app.getPath('appData'), debugBuild ? appName : 'prozesstracking');
}
mkdirSync(app.getPath('userData'), { recursive: true });
const testDialogs = !app.isPackaged && process.env['PT_TEST_PATHS'] ? (JSON.parse(process.env['PT_TEST_PATHS']) as Record<string, string>) : null;

protocol.registerSchemesAsPrivileged([{ scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true } }]);

// Microsoft Store (MSIX) build: the data folder is private to the package and removed on uninstall.
const storeBuild = process.windowsStore === true || (!app.isPackaged && process.env['PT_STORE'] === '1');
let window: BrowserWindow | null = null;
let quitting = false;
/** The assistant in its own window, and the window whose question is running. */
let chatWindow: BrowserWindow | null = null;
let asking: Electron.WebContents | null = null;

function startService() {
  // Debugging only (VS Code: "Datendienst anhängen"): the data service listens on port 9230.
  const execArgv = !app.isPackaged && process.env['PT_DEBUG_SERVICE'] ? ['--inspect=9230'] : [];
  const child = utilityProcess.fork(join(dist, 'service/process.js'), [app.getPath('userData'), formerDataDir, storeBuild ? 'store' : '', app.getVersion(), !app.isPackaged && process.env['PT_AI_FAKE'] === '1' ? 'fake' : ''], { execArgv });
  const pending = new Map<number, { resolve: (v: any) => void; reject: (e: Error) => void }>();
  let next = 0, dead = false;
  child.on('message', ({ id, result, error, event, text }) => {
    if (event === 'ai-step') { (asking ?? window?.webContents)?.send('pt:ai-step', text); return; }
    if (event === 'ai-text') { (asking ?? window?.webContents)?.send('pt:ai-text', text); return; }
    const call = pending.get(id);
    pending.delete(id);
    if (error !== undefined) call?.reject(new Error(error));
    else call?.resolve(result);
  });
  child.on('exit', () => {
    dead = true;
    for (const call of pending.values()) call.reject(new Error('Datendienst wurde beendet. Bitte die App neu starten.'));
    pending.clear();
  });
  return (method: string, ...args: unknown[]) => new Promise<any>((resolve, reject) => {
    if (dead) return reject(new Error('Datendienst wurde beendet. Bitte die App neu starten.'));
    pending.set(++next, { resolve, reject });
    child.postMessage({ id: next, method, args });
  });
}

async function pickOpen(key: string, title: string, extensions: string[]): Promise<string | null> {
  if (testDialogs) return testDialogs[key] ?? null;
  const r = await dialog.showOpenDialog(window!, { title, properties: ['openFile'], filters: [{ name: extensions.join(', '), extensions }] });
  return r.canceled ? null : r.filePaths[0] ?? null;
}
async function pickFolder(key: string, title: string, defaultPath?: string): Promise<string | null> {
  if (testDialogs) return testDialogs[key] ?? null;
  const r = await dialog.showOpenDialog(window!, { title, defaultPath, properties: ['openDirectory', 'createDirectory'] });
  return r.canceled ? null : r.filePaths[0] ?? null;
}
async function pickSave(key: string, name: string): Promise<string | null> {
  if (testDialogs) return testDialogs[key] ?? null;
  const r = await dialog.showSaveDialog(window!, { defaultPath: join(app.getPath('documents'), name) });
  return r.canceled ? null : r.filePath || null;
}

function registerIpc(service: ReturnType<typeof startService>) {
  // what the calls that wait for confirmation were asked with
  let outward: consent.Request = { mode: 'mcp' };
  // File paths never cross into the renderer's control: previewed files are remembered here.
  let previewed: string | null = null;
  const preview = async (path: string) => {
    const result = await service('preview', path);
    previewed = path;
    return result;
  };
  const chosen = () => {
    if (!previewed) throw new Error('Bitte zuerst eine Sicherung auswählen.');
    return previewed;
  };
  const forward = ['settings', 'setAppearance', 'overview', 'health', 'open', 'createDemo', 'createFromImport', 'rename', 'duplicate', 'archive', 'remove',
    'setValue', 'addObject', 'addColumn', 'renameFields', 'setLayout', 'saveRules', 'flush', 'backupSettings', 'setBackupSettings', 'protectBackup', 'backupStatus', 'listHistory', 'previewRollback', 'rollbackValue', 'restorePoints', 'restoreMissing', 'restoreSettings',
    'createExample', 'resetExample', 'practiceWorkbook', 'removeBackupRoot', 'purgeDeleted', 'setHelp', 'setEntry', 'setDefinitions', 'setRelations', 'requirementMatrix', 'moveCard', 'portfolio', 'importMaster', 'resolveMaster', 'closeReservation', 'createTemplate', 'delegations', 'selectForDelegation', 'setDelegationStatus', 'previewDelegation', 'applyDelegation',
    'previewDelete', 'deleteObjects', 'listTrash', 'restoreObjects', 'purgeObjects'];
  const handlers: Record<string, (...a: any[]) => unknown> = Object.fromEntries(forward.map((m) => [m, (...a: unknown[]) => service(m, ...a)]));
  Object.assign(handlers, {
    aiStatus: () => ai.status(),
    aiSave: (input: unknown) => ai.save(input),
    aiForget: async () => { consent.revoke(); await service('ai:cancel'); await service('ai:externalDiscard'); return ai.forget(); },
    aiConsentOpen: (request: consent.Request) => consent.open(request),
    aiConsentGive: (request: consent.Request, declared: unknown) => consent.give(request, declared),
    aiConsents: () => consent.records(),
    aiConsentRevoke: async () => { consent.revoke(); await service('ai:cancel'); await service('ai:externalDiscard'); },
    aiProviderPolicy: (key: unknown) => consent.openPolicy(key),
    aiReport: (answer: unknown) => consent.report(answer, !app.isPackaged && process.env['PT_AI_FAKE'] === '1'),
    aiExternalApply: (id: string, destructive?: boolean) => { consent.demand(outward); return service('ai:externalApply', id, destructive); },
    aiAnswer: (dialog: string, id: string, value: unknown, how: string) => service('ai:answer', dialog, id, value, how),
    aiEditDraft: (dialog: string, patch: unknown) => service('ai:editDraft', dialog, patch),
    aiExternalDiscard: () => service('ai:externalDiscard'),
    aiServers: () => mcpServers.list(),
    aiServerAdd: (input: unknown) => mcpServers.add(input),
    aiServerRemove: (id: string) => mcpServers.remove(id),
    aiServerLogin: (id: string) => { consent.demand({ server: id }); return mcpServers.login(id); },
    aiServerCheck: (id: string) => { consent.demand({ server: id }); return service('ai:serverCheck', mcpServers.one(id)); },
    aiModels: () => { consent.demand({}); return service('ai:models', ai.connection()); },
    aiTest: () => { consent.demand({}); return service('ai:test', ai.connection()); },
    aiAsk: (history: unknown, question: string, about?: string, chat?: string, attachment?: unknown, mode?: string, named?: string[]) => {
      consent.demand({ mode, named });
      if (mode === 'mcp') outward = { mode, named };
      return service('ai:ask', { ...ai.connection(), ...(mode === 'mcp' ? mcpServers.select(named) : {}) }, history, question, about, chat, attachment, mode);
    },
    aiEval: (model: string, index: number) => { consent.demand({}); return service('ai:evaluate', ai.connection(), model, index); },
    aiWindow: () => openChatWindow(),
    aiDock: () => { window?.webContents.send('pt:command', 'dock'); window?.focus(); chatWindow?.close(); },
    aiChats: () => service('ai:chats'),
    aiChat: (id: string) => service('ai:chat', id),
    aiChatDelete: (id: string) => service('ai:chatDelete', id),
    aiCancel: () => service('ai:cancel'),
    aiApply: async (id: string) => {
      const done = await service('ai:apply', id);
      if (chatWindow) window?.webContents.send('pt:command', 'changed');
      return done;
    },
    aiDiscard: (forget?: boolean) => service('ai:discard', forget === true),
    aiSaveFile: async (id: string) => {
      const offered = await service('ai:file', id) as { name: string; kind: string };
      const path = await pickSave('save_ai_' + offered.kind, offered.name);
      if (!path) return false;
      const pdf = offered.kind === 'pdf' || offered.kind === 'package' || offered.kind === 'documentation' ? await printPdf(await service('ai:html', id) as string) : undefined;
      if (offered.kind === 'pdf' || offered.kind === 'documentation') writeFileSync(path, pdf!);
      else await service('ai:write', id, path, pdf);
      return true;
    },
    backupNow: (key: string) => service('backup', key, 'manual'),
    importJson: async (name: string) => {
      const path = await pickOpen('json', 'JSON-Backup aus der Browser-Version', ['json']);
      return path ? service('importJson', path, name) : null;
    },
    previewBackup: async (uuid: string, createdAt: string, root?: string) => preview(await service('backupFile', uuid, createdAt, root)),
    previewFile: async () => {
      const path = await pickOpen('ptdb', 'ProzessTracking-Datei öffnen', ['ptdb']);
      return path ? preview(path) : null;
    },
    previewedRows: () => service('previewRows', chosen()),
    previewedHistory: (filter: unknown) => service('backupHistory', chosen(), filter),
    exportPreviewedZip: async () => {
      const path = await pickSave('save_zip', 'ProzessTracking-Version.zip');
      if (!path) return false;
      await service('versionZip', chosen(), path);
      return true;
    },
    importPreviewed: () => service('importCopy', chosen()),
    replacePreviewed: () => service('restoreReplace', chosen()),
    exportProject: async (uuid: string, format: string) => {
      if (format !== 'xlsx' && format !== 'ptdb' && format !== 'master') throw new Error('Ungültiges Format.');
      const path = await pickSave('save_' + format, format === 'master' ? 'ProzessTracking-Master.xlsx' : 'ProzessTracking-Export.' + format);
      if (!path) return false;
      await service('exportProject', uuid, path, format);
      return true;
    },
    exportReport: async (uuid: string, audienceId: string) => {
      const path = await pickSave('save_report', 'ProzessTracking-Bericht.xlsx');
      if (!path) return false;
      await service('exportReport', uuid, audienceId, path);
      return true;
    },
    exportPortfolio: async () => {
      const path = await pickSave('save_portfolio', 'ProzessTracking-Portfolio.xlsx');
      if (!path) return false;
      await service('exportPortfolio', path);
      return true;
    },
    chooseBackupRoot: async () => {
      const path = await pickFolder('backupRoot', 'Ordner für Sicherungen', storeBuild ? app.getPath('documents') : undefined);
      if (path) await service('setBackupRoot', path);
      return path;
    },
    chooseMirrorRoot: async () => {
      const path = await pickFolder('mirrorRoot', 'Synchronisierten Ordner wählen (z. B. OneDrive)');
      if (!path) return null;
      // The live database must never end up in a synchronised folder.
      const folded = (p: string) => (process.platform === 'win32' ? normalize(p).toLowerCase() : normalize(p));
      if ((folded(path) + sep).startsWith(folded(app.getPath('userData')) + sep)) throw new Error('Das Datenverzeichnis der App ist als Ziel nicht zulässig.');
      await service('setMirrorRoot', path);
      return path;
    },
    clearMirrorRoot: () => service('setMirrorRoot', null),
    chooseMasterRoot: async () => {
      const path = await pickFolder('masterRoot', 'Ordner für die automatische Master-Excel-Datei wählen');
      if (!path) return null;
      await service('setMasterRoot', path); // the service refuses the data folder of the app
      return path;
    },
    clearMasterRoot: () => service('setMasterRoot', null),
    exportMasterNow: (uuid?: string) => service('exportMasterNow', uuid),
    history: (uuid: string) => service('history', uuid),
    catalog: () => service('catalog'),
    saveDemoFiles: async (key: string) => {
      const dir = await pickFolder('demoFiles', 'Ordner für die Beispieldateien wählen');
      return dir ? service('saveDemoFiles', key, dir) : [];
    },
    setExcelProfile: (profile: string) => service('setExcelProfile', profile),
    previewMasterMerge: (uuid: string, sheets: unknown, fileHash?: string) => service('previewMasterMerge', uuid, sheets, fileHash),
    applyMasterMerge: (uuid: string, sheets: unknown, accept: string[], token?: unknown) => service('applyMasterMerge', uuid, sheets, accept, token),
    addBackupRoot: async () => {
      const path = await pickFolder('addRoot', 'Vorhandenen Sicherungsordner hinzufügen');
      if (path) await service('addBackupRoot', path);
      return path;
    },
    exportDelegation: async (uuid: string, rows: number[], modes: string[], reserve?: { count: number; delegation: string }, meta?: unknown) => {
      const path = await pickSave('save_delegation', 'ProzessTracking-Erfassung.xlsx');
      if (!path) return false;
      await service('exportDelegation', uuid, path, rows, modes, reserve, meta);
      return true;
    },
    savePracticeWorkbook: async () => {
      const path = await pickSave('practice', 'ProzessTracking-Musterarbeitsmappe.xlsx');
      if (!path) return false;
      await service('savePracticeWorkbook', path);
      return true;
    },
  });
  for (const [name, handler] of Object.entries(handlers)) {
    ipcMain.handle('pt:' + name, async (event: IpcMainInvokeEvent, ...args: unknown[]) => {
      const own = event.sender === window?.webContents || (!!chatWindow && event.sender === chatWindow.webContents);
      if (event.senderFrame?.url.startsWith(ORIGIN + '/') !== true || !own) return { ok: false, error: 'Zugriff verweigert.' };
      if (name === 'aiAsk') asking = event.sender;
      try {
        return { ok: true, value: await handler(...args) };
      } catch (e) {
        return { ok: false, error: (e as Error).message };
      }
    });
  }
}

const SOURCE_URL = 'https://github.com/JoergBrors/ProzessTracking';
const AUTHOR = 'JoergBrors';
const aboutText = () => `Version ${app.getVersion()}
von ${AUTHOR}
Quelle: ${SOURCE_URL}`;
app.setAboutPanelOptions({ applicationName: 'ProzessTracking', applicationVersion: app.getVersion(), version: '', copyright: 'von ' + AUTHOR, website: SOURCE_URL, iconPath: join(dist, 'icon.png') });
if (process.platform === 'win32') app.setAppUserModelId('app.prozesstracking.ProzessTracking');

function buildMenu() {
  const send = (command: string) => () => window?.webContents.send('pt:command', command);
  const views = VIEW_DEFS.filter((v) => v.id !== 'help').map((v) => v.label);
  const about: MenuItemConstructorOptions = process.platform === 'darwin'
    ? { label: 'Über ProzessTracking', role: 'about' }
    : { label: 'Über ProzessTracking', click: () => { void dialog.showMessageBox(window!, { type: 'info', title: 'Über ProzessTracking', message: 'ProzessTracking', detail: aboutText(), buttons: ['OK'], noLink: true }); } };
  const template: MenuItemConstructorOptions[] = [
    ...(process.platform === 'darwin' ? [{ role: 'appMenu' as const }] : [{ label: 'Datei', submenu: [{ role: 'quit' as const, label: 'Beenden' }] }]),
    { label: 'Bearbeiten', submenu: [
      { role: 'undo', label: 'Rückgängig' }, { role: 'redo', label: 'Wiederholen' }, { type: 'separator' },
      { role: 'cut', label: 'Ausschneiden' }, { role: 'copy', label: 'Kopieren' }, { role: 'paste', label: 'Einfügen' }, { role: 'selectAll', label: 'Alles auswählen' },
    ] },
    { label: 'Ansicht', submenu: [
      ...views.map((label, i) => ({ label, accelerator: 'CmdOrCtrl+' + (i + 1), click: send('view:' + i) })),
      { type: 'separator' as const }, { label: 'Objekt suchen', accelerator: 'CmdOrCtrl+F', click: send('search') },
      { label: 'Jetzt sichern', accelerator: 'CmdOrCtrl+S', click: send('backup') },
      { type: 'separator' as const }, { role: 'zoomIn', label: 'Vergrößern' }, { role: 'zoomOut', label: 'Verkleinern' }, { role: 'resetZoom', label: 'Originalgröße' }, { role: 'togglefullscreen', label: 'Vollbild' },
    ] },
    { label: 'Hilfe', role: 'help', submenu: [
      { label: 'Hilfe zu dieser Ansicht', accelerator: 'F1', click: send('help') },
      { label: 'Hilfe & Anleitung', click: send('view:' + viewIndex('help')) },
      { label: 'Einführung starten', click: send('tour') },
      ...(process.platform === 'darwin' ? [] : [{ type: 'separator' as const }, about]),
    ] },
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

/** Prints a page of our own to PDF in a hidden window without scripts. */
async function printPdf(html: string): Promise<Buffer> {
  const page = new BrowserWindow({ show: false, webPreferences: { javascript: false, sandbox: true, nodeIntegration: false, contextIsolation: true } });
  try {
    await page.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(html));
    return await page.webContents.printToPDF({ landscape: true, printBackground: true });
  } finally { page.destroy(); }
}

function openChatWindow() {
  if (chatWindow) return chatWindow.focus();
  chatWindow = new BrowserWindow({
    width: 760, height: 860, minWidth: 480, minHeight: 400, title: 'ProzessTracking – Assistent', icon: join(dist, 'icon.png'),
    webPreferences: { preload: join(dist, 'preload/preload.cjs'), nodeIntegration: false, contextIsolation: true, sandbox: true, spellcheck: false },
  });
  chatWindow.setMenu(null);
  chatWindow.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  chatWindow.webContents.on('will-navigate', (e) => e.preventDefault());
  chatWindow.on('closed', () => { chatWindow = null; asking = null; });
  void chatWindow.loadURL(ORIGIN + '/renderer/index.html#assistant');
}

function createWindow() {
  window = new BrowserWindow({
    width: 1280, height: 860, minWidth: 640, minHeight: 480, title: 'ProzessTracking', show: false, icon: join(dist, 'icon.png'),
    webPreferences: { preload: join(dist, 'preload/preload.cjs'), nodeIntegration: false, contextIsolation: true, sandbox: true, spellcheck: false },
  });
  window.once('ready-to-show', () => window?.show());
  window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  window.webContents.on('will-navigate', (e) => e.preventDefault());
  window.on('closed', () => { window = null; chatWindow?.close(); });
  void window.loadURL(ORIGIN + '/renderer/index.html');
}

if (!app.requestSingleInstanceLock()) app.quit();
else {
  let started = false;
  const showWindow = () => {
    if (!window) return createWindow();
    if (window.isMinimized()) window.restore();
    window.focus();
  };
  app.on('second-instance', () => {
    if (started) showWindow();
  });
  app.whenReady().then(async () => {
    protocol.handle('app', (request) => {
      const path = normalize(join(dist, decodeURIComponent(new URL(request.url).pathname)));
      if (!path.startsWith(dist.endsWith(sep) ? dist : dist + sep) || !/\.(html|js|css|png)$/.test(path)) return new Response('', { status: 404 });
      return net.fetch(pathToFileURL(path).toString()).then((r) => {
        const headers = new Headers(r.headers);
        headers.set('Content-Security-Policy', CSP);
        headers.set('X-Content-Type-Options', 'nosniff');
        return new Response(r.body, { status: r.status, headers });
      });
    });
    session.defaultSession.setPermissionRequestHandler((_c, _p, done) => done(false));
    // No network access at all.
    session.defaultSession.webRequest.onBeforeRequest({ urls: ['http://*/*', 'https://*/*', 'ws://*/*', 'wss://*/*'] }, (_d, done) => done({ cancel: true }));

    const service = startService();
    try {
      await service('settings');
    } catch (e) {
      // Never recreate or overwrite an unreadable database.
      dialog.showErrorBox('ProzessTracking kann die Daten nicht öffnen',
        (e as Error).message + '\n\nDie Datei wurde nicht verändert:\n' + join(app.getPath('userData'), 'prozesstracking.db'));
      app.exit(1);
      return;
    }
    registerIpc(service);
    buildMenu();
    // Windows ends the session without 'before-quit': back up what is pending, as far as the time allows.
    app.on('browser-window-created', (_e, w) => w.on('session-end', () => void service('flush', 'shutdown').catch(() => {})));
    createWindow();
    started = true;
    // Failures are stored by the service and shown in every view; only a crashed service call is logged here.
    const background = (method: string) => void service(method).catch((e) => console.error('Sicherung:', (e as Error).message));
    setTimeout(() => background('startup'), 5_000);
    setInterval(() => background('tick'), 60_000);

    app.on('before-quit', (event) => {
      if (quitting) return;
      event.preventDefault();
      void (async () => {
        const failed: string[] = await service('flush', 'shutdown').catch((e) => [(e as Error).message]);
        if (failed.length && !testDialogs) {
          const r = await dialog.showMessageBox({ type: 'warning', buttons: ['Trotzdem beenden', 'Abbrechen'], defaultId: 1, cancelId: 1, message: 'Sicherung fehlgeschlagen', detail: failed.join('\n') });
          // Closing the last window triggers quitting: after "Abbrechen" there must be a window again.
          if (r.response === 1) return showWindow();
        }
        await service('close').catch(() => {});
        quitting = true;
        app.quit();
      })();
    });
    app.on('activate', () => { if (!window) createWindow(); });
  });
  app.on('window-all-closed', () => app.quit());
}
