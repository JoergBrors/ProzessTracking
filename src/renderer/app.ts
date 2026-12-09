import { openProject, pt, run, showError, state } from './context.js';
import { button, h } from './dom.js';
import { NAV_GROUPS, VIEW_DEFS, viewIndex, type ViewId } from '../domain/views.js';
import { closeTip, HELP_VIEW, helpView, openHelp, startTour } from './help.js';
import { VIEW_CHAPTER } from './help-content.js';
import { dashboardView, objectsView } from './view-objects.js';
import { projectsView } from './view-projects.js';
import { applyAppearance, backupsView, settingsView } from './view-system.js';
import { portfolioView } from './view-portfolio.js';
import { reportsView } from './view-reports.js';
import { isSimple, setSimple, viewVisible } from './simple.js';
import { samplesView } from './view-samples.js';
import { delegationsView } from './view-delegations.js';
import { resourcesView } from './view-mgmt.js';
import { agileView } from './view-agile.js';
import { scheduleView } from './view-schedule.js';
import { structureView } from './view-structure.js';
import { fieldsView } from './view-fields.js';
import { layoutView, templateView } from './view-template.js';
import { assistantView, followProject, handOver } from './view-assistant.js';

const RENDER: Record<ViewId, (root: HTMLElement) => unknown> = {
  projects: projectsView, samples: samplesView, dashboard: dashboardView, objects: objectsView, template: templateView, layout: layoutView, fields: fieldsView, structure: structureView,
  schedule: scheduleView, agile: agileView, reports: reportsView, delegations: delegationsView, resources: resourcesView, portfolio: portfolioView, assistant: assistantView, backups: backupsView, settings: settingsView, help: helpView,
};
const VIEWS: [string, (root: HTMLElement) => unknown, boolean][] = VIEW_DEFS.map((v) => [v.label, RENDER[v.id], v.needsProject]);

// 24x24 stroke icons, identical on both systems.
const ICONS: Record<ViewId, string> = {
  projects: 'M3 6h6l2 2h10v11H3z',
  samples: 'M5 3h10l4 4v14H5zM14 3v5h5M9 13h6M9 17h6',
  dashboard: 'M4 20V10m8 10V4m8 16v-7',
  objects: 'M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01',
  template: 'M6 4v6m0 0h12v6m0 0v4M6 10v10',
  layout: 'M4 4h7v16H4zm9 0h7v7h-7zm0 9h7v7h-7z',
  fields: 'M4 5h16M4 12h16M4 19h10M17 17l2 2 3-4',
  structure: 'M12 3v5m0 0H6v4m6-4h6v4M6 12v3m12-3v3M3 15h6v5H3zm12 0h6v5h-6z',
  schedule: 'M4 5h16v15H4zM4 10h16M8 3v4m8-4v4M8 14h2m4 0h2',
  agile: 'M4 4h5v16H4zm7 0h5v10h-5zm7 0h2v6h-2z',
  reports: 'M6 3h9l4 4v14H6zM14 3v5h5M9 12h7M9 16h7',
  resources: 'M12 4a4 4 0 1 1 0 8 4 4 0 0 1 0-8zM4 21c0-4 4-6 8-6s8 2 8 6',
  delegations: 'M4 12h12m-4-4 4 4-4 4M20 5v14',
  portfolio: 'M3 21h18M5 21V10m5 11V4m5 17v-7m5 7V8',
  assistant: 'M4 5h16v11H9l-5 4zM9 10h.01M12 10h.01M15 10h.01',
  backups: 'M12 3v11m-5-5 5 5 5-5M4 20h16',
  settings: 'M4 7h10m4 0h2M4 17h2m4 0h10M16 5v4M8 15v4',
  help: 'M9 9a3 3 0 1 1 4 3c-1 .5-1 1-1 2m0 4h.01M12 22a10 10 0 1 1 0-20 10 10 0 0 1 0 20',
};
function icon(path: string) {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg'), line = document.createElementNS(ns, 'path');
  for (const [k, v] of Object.entries({ viewBox: '0 0 24 24', width: '18', height: '18', 'aria-hidden': 'true', focusable: 'false' })) svg.setAttribute(k, v);
  for (const [k, v] of Object.entries({ d: path, fill: 'none', stroke: 'currentColor', 'stroke-width': '2', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' })) line.setAttribute(k, v);
  svg.append(line);
  return svg;
}

async function showHealth() {
  const line = document.getElementById('health')!, uuid = state.open?.uuid;
  if (!uuid) return line.replaceChildren();
  try {
    const x = await pt['health']!(uuid);
    if (state.open?.uuid !== uuid) return;
    const key = JSON.stringify(x);
    if (line.dataset['shown'] === key && line.childElementCount) return;
    line.dataset['shown'] = key;
    line.replaceChildren(h('span', { className: x.backupFailed ? 'error' : 'muted' }, x.backup), x.master ? h('span', { className: x.masterFailed ? 'error' : 'muted' }, ' · ' + x.master) : '');
  } catch { line.replaceChildren(); /* the project was just removed */ }
}
setInterval(() => void showHealth(), 3000);

// The assistant beside the other views. It is rendered when opened and keeps its input while you move through the application.
const dock = h('aside', { id: 'dock', hidden: true, 'aria-label': 'Assistent im Seitenfeld' });
const dockToggle = button('💬', () => run(async () => { if (dock.hidden) await openDock(); else closeDock(); }), { id: 'dock-toggle', title: 'Assistent im Seitenfeld' });
dockToggle.setAttribute('aria-label', 'Assistent im Seitenfeld');
dockToggle.setAttribute('aria-expanded', 'false');
// The edge of the side panel is dragged, or moved with the arrow keys; the width is remembered.
const grip = h('div', { id: 'dock-grip', role: 'separator', tabIndex: 0, title: 'Breite ändern: ziehen oder Pfeiltasten' });
grip.setAttribute('aria-label', 'Breite des Seitenfelds');
grip.setAttribute('aria-orientation', 'vertical');
function setDockWidth(wanted: number) {
  const width = Math.round(Math.max(300, Math.min(wanted || 420, Math.max(300, innerWidth * 0.7))));
  document.body.style.setProperty('--dock', width + 'px');
  grip.setAttribute('aria-valuenow', String(width));
  localStorage.setItem('pt.dockWidth', String(width));
}
grip.onpointerdown = (e) => { e.preventDefault(); grip.setPointerCapture(e.pointerId); };
grip.onpointermove = (e) => { if (grip.hasPointerCapture(e.pointerId)) setDockWidth(innerWidth - e.clientX); };
grip.onkeydown = (e) => {
  if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
  e.preventDefault();
  setDockWidth(dock.getBoundingClientRect().width + (e.key === 'ArrowLeft' ? 40 : -40));
};
function closeDock() {
  dock.hidden = true;
  dock.replaceChildren();
  document.body.classList.remove('docked');
  dockToggle.setAttribute('aria-expanded', 'false');
}
async function openDock() {
  const root = h('div');
  await assistantView(root, openDock, true);
  dock.replaceChildren(h('div', { className: 'toolbar' }, h('h2', {}, 'Assistent'), h('span', { className: 'spacer' }),
    button('Abdocken', () => run(async () => { if (!handOver()) return; await pt['aiWindow']!(); closeDock(); })), button('Schließen', closeDock)), root);
  setDockWidth(Number(localStorage.getItem('pt.dockWidth')));
  dock.hidden = false;
  document.body.classList.add('docked');
  dockToggle.setAttribute('aria-expanded', 'true');
}

// Other views (version check in "Sicherungen") use the same panel with their own content.
state.side = (title, content) => {
  dock.setAttribute('aria-label', title);
  dock.replaceChildren(h('div', { className: 'toolbar' }, h('h2', {}, title), h('span', { className: 'spacer' }), button('Schließen', closeDock)), content);
  setDockWidth(Number(localStorage.getItem('pt.dockWidth')));
  dock.hidden = false;
  document.body.classList.add('docked');
  dockToggle.setAttribute('aria-expanded', 'true');
};
state.closeSide = closeDock;

let generation = 0;
state.render = async () => {
  const mine = ++generation;
  closeTip();
  const [title, view, needsProject] = VIEWS[state.view]!;
  const nav = document.getElementById('nav')!;
  if (!viewVisible(VIEW_DEFS[state.view]!.id)) { state.view = viewIndex('projects'); return state.render(); }
  nav.replaceChildren(...NAV_GROUPS.filter((group) => VIEW_DEFS.some((v) => v.group === group && viewVisible(v.id))).map((group) => h('li', { className: 'nav-group' }, h('span', { id: 'nav-' + group, className: 'nav-title' }, group),
    h('ul', { 'aria-labelledby': 'nav-' + group }, ...VIEW_DEFS.flatMap((v, i) => {
      if (v.group !== group || !viewVisible(v.id)) return [];
      const [label, , needs] = VIEWS[i]!;
      const item = button(label, () => go(i), { disabled: needs && !state.open, 'aria-current': i === state.view ? 'page' : 'false' });
      item.prepend(icon(ICONS[v.id]));
      return [h('li', {}, item)];
    })))));
  const simple = isSimple();
  document.getElementById('mode')!.replaceChildren(h('button', { type: 'button', id: 'simple-toggle', role: 'switch', 'aria-checked': String(simple), className: 'mode-switch',
    onclick: () => { setSimple(!simple); void state.render(); } }, 'Einfache Ansicht: ' + (simple ? 'an' : 'aus')), h('p', { className: 'mode-hint' }, simple ? 'Zeigt nur Projekte, Objekte, Dashboard, Delegationen, Sicherungen und Hilfe.' : 'Schaltet auf das Nötigste um.'));
  document.getElementById('title')!.textContent = title;
  document.getElementById('current')!.textContent = state.open ? 'Projekt: ' + state.open.name : 'Kein Projekt geöffnet';
  const id = VIEW_DEFS[state.view]!.id;
  if (id === 'assistant') closeDock();
  dockToggle.hidden = id === 'assistant' || !viewVisible('assistant');
  if (!dock.hidden) followProject();
  const root = h('div');
  void showHealth();
  try {
    // Store build: a backup folder outside the app package is needed, otherwise uninstalling deletes the data.
    const settings = await pt['settings']!();
    if (settings.dataLoss) {
      root.append(h('section', { id: 'store-notice', className: 'notice', role: 'region', 'aria-label': 'Hinweis zur Datensicherung' },
        h('strong', {}, 'Wichtig: Beim Deinstallieren werden Ihre Daten gelöscht.'),
        h('p', {}, 'In der Store-Fassung liegen die Programmdaten im App-Paket. Wählen Sie einen Sicherungsordner außerhalb, zum Beispiel in Ihren Dokumenten oder in OneDrive.'),
        button('Sicherungsordner wählen …', () => run(async () => { if (await pt['chooseBackupRoot']!()) await state.render(); }), { className: 'primary' })));
    }
    await view(needsProject && !state.open ? h('div') : root);
  } catch (e) {
    showError(e);
  }
  if (mine === generation) document.getElementById('main')!.replaceChildren(root);
};

let navigation = 0;
async function go(view: number) {
  if ((VIEWS[view]![2] && !state.open) || !viewVisible(VIEW_DEFS[view]!.id)) return;
  const mine = ++navigation;
  showError(null);
  state.view = view;
  await state.render();
  // A newer navigation owns the focus: a slow earlier one must not take it back.
  if (mine === navigation) document.getElementById('title')!.focus();
}

pt.onCommand((command) => {
  if (command.startsWith('view:')) void go(Number(command.slice(5)));
  else if (command === 'help') void openHelp(VIEW_CHAPTER[state.view]!);
  else if (command === 'changed' && state.open) void run(() => openProject(state.open!.uuid));
  else if (command === 'dock') void run(async () => { if (state.view === viewIndex('assistant')) await go(viewIndex('projects')); await openDock(); });
  else if (command === 'tour') void startTour();
  else if (command === 'search') void go(viewIndex('objects')).then(() => document.getElementById('search')?.focus());
  else if (command === 'backup' && state.open) void run(() => pt['backupNow']!(state.open!.uuid), '✓ Sicherung erstellt');
});

// Deadlines depend on the calendar day: refresh a window that stays open overnight.
let day = new Date().toDateString();
setInterval(() => {
  if (new Date().toDateString() !== day) { day = new Date().toDateString(); void state.render(); }
}, 60_000);

await run(async () => applyAppearance(await pt['settings']!()));
// the assistant's own window shows only the assistant
const solo = location.hash === '#assistant';
if (!solo) {
  document.body.append(dockToggle);
  document.getElementById('shell')!.append(dock);
  document.body.append(grip);
}
if (solo) { document.body.classList.add('solo'); state.view = viewIndex('assistant'); }
await state.render();
if (solo) document.getElementById('current')!.after(button('Andocken', () => run(async () => { if (handOver()) await pt['aiDock']!(); })));
// Store build, first start: ask where the backups should go, because uninstalling deletes the program data.
// The window is shown first; the question follows a moment later.
// Not through run(): it clears the message area, which may already hold the error of a user action.
if (!solo) setTimeout(() => void (async () => {
  const first = await pt['settings']!();
  let asked = false;
  try { asked = localStorage.getItem('pt.storeAsked') === '1'; localStorage.setItem('pt.storeAsked', '1'); } catch { /* ask again next time */ }
  if (first.dataLoss && !asked && confirm('Willkommen bei ProzessTracking! Bei der Installation aus dem Microsoft Store werden die Programmdaten beim Deinstallieren gelöscht. Wählen Sie jetzt einen Ordner für Ihre Sicherungen, zum Beispiel in Ihren Dokumenten oder in OneDrive.\n\nJetzt einen Ordner wählen?')) await pt['chooseBackupRoot']!();
})().catch(showError), 400);

