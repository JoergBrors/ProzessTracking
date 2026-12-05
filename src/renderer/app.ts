import { pt, run, showError, state } from './context.js';
import { button, h } from './dom.js';
import { dashboardView, objectsView } from './view-objects.js';
import { projectsView } from './view-projects.js';
import { applyAppearance, backupsView, settingsView } from './view-system.js';
import { layoutView, templateView } from './view-template.js';

const VIEWS: [string, (root: HTMLElement) => unknown, boolean][] = [
  ['Projekte', projectsView, false], ['Dashboard', dashboardView, true], ['Objekte', objectsView, true], ['Prozessvorlage', templateView, true],
  ['Eingabelayout', layoutView, true], ['Sicherungen', backupsView, false], ['Einstellungen', settingsView, false],
];

let generation = 0;
state.render = async () => {
  const mine = ++generation;
  const [title, view, needsProject] = VIEWS[state.view]!;
  const nav = document.getElementById('nav')!;
  nav.replaceChildren(...VIEWS.map(([label, , needs], i) => h('li', {}, button(label, () => go(i), { disabled: needs && !state.open, 'aria-current': i === state.view ? 'page' : 'false' }))));
  document.getElementById('title')!.textContent = title;
  document.getElementById('current')!.textContent = state.open ? 'Projekt: ' + state.open.name : 'Kein Projekt geöffnet';
  const root = h('div');
  try {
    await view(needsProject && !state.open ? h('div') : root);
  } catch (e) {
    showError(e);
  }
  if (mine === generation) document.getElementById('main')!.replaceChildren(root);
};

async function go(view: number) {
  if (VIEWS[view]![2] && !state.open) return;
  showError(null);
  state.view = view;
  await state.render();
  document.getElementById('title')!.focus();
}

pt.onCommand((command) => {
  if (command.startsWith('view:')) void go(Number(command.slice(5)));
  else if (command === 'search') void go(2).then(() => document.getElementById('search')?.focus());
  else if (command === 'backup' && state.open) void run(() => pt['backupNow']!(state.open!.uuid), '✓ Sicherung erstellt');
});

// Deadlines depend on the calendar day: refresh a window that stays open overnight.
let day = new Date().toDateString();
setInterval(() => {
  if (new Date().toDateString() !== day) { day = new Date().toDateString(); void state.render(); }
}, 60_000);

await run(async () => applyAppearance(await pt['settings']!()));
await state.render();
