import { openProject, pt, reload, run, state } from './context.js';
import { atField, button, field, h } from './dom.js';
import { startTour, tip } from './help.js';
import { TOUR_PROJECT } from './help-content.js';
import { importPanel } from './view-import.js';

const date = (iso: string | null) => (iso ? new Date(iso).toLocaleString('de-DE') : 'noch nie');

async function switchTo(uuid: string) {
  await run(async () => {
    if (state.open && state.open.uuid !== uuid) {
      const failed: string[] = await pt['flush']!();
      if (failed.length) throw Error(failed.join('\n'));
    }
  });
  await run(async () => {
    await openProject(uuid);
    state.view = 2;
    await state.render();
  }, 'Projekt geöffnet');
}

export async function projectsView(root: HTMLElement) {
  const { projects } = await pt['overview']!();
  const name = h('input', { type: 'text', maxLength: 120, value: '' });
  const named = () => name.value.trim() || 'Neues Projekt';
  const created = async (uuid: string | null) => { if (uuid) await switchTo(uuid); };
  const importArea = h('div');
  root.append(h('section', {}, h('h2', {}, 'Neues Projekt'),
    h('div', { className: 'toolbar' }, field('Projektname', name),
      button('Excel importieren …', () => importPanel(importArea, named, created), { className: 'primary' }),
      button('Browser-Backup (JSON) übernehmen …', () => run(async () => created(await pt['importJson']!(named())))),
      button('NE4-Demo anlegen', () => run(async () => created(await pt['createDemo']!(name.value.trim() || 'NE4-Demo'))))),
    h('h3', {}, 'Üben mit erfundenen Daten'),
    h('div', { className: 'toolbar', id: 'demos' },
      button('Einführung starten', () => startTour()),
      button('Demo A anlegen', () => run(async () => created(await pt['createExample']!('a')))),
      button('Demo B anlegen', () => run(async () => created(await pt['createExample']!('b')))),
      button('Demo D anlegen', () => run(async () => created(await pt['createExample']!('d')))),
      button('Übungsimport (Demo C)', () => run(async () => {
        const bytes = await pt['practiceWorkbook']!();
        importPanel(importArea, () => name.value.trim() || 'Demo C – Übungsimport', created, new File([bytes], 'Musterarbeitsmappe.xlsx'));
      })),
      button('Musterarbeitsmappe speichern …', () => run(async () => { await pt['savePracticeWorkbook']!(); })))), importArea);

  const showArchived = h('input', { type: 'checkbox' });
  const list = h('div');
  const draw = () => {
    list.replaceChildren(...projects.filter((p: any) => showArchived.checked || !p.archivedAt).map((p: any) => {
      const newName = h('input', { type: 'text', value: p.name, maxLength: 120, 'aria-label': 'Neuer Name für ' + p.name });
      const act = (action: () => Promise<unknown>, done: string) => run(async () => { await action(); await reload(); }, done);
      const renameIt = () => atField(newName, async () => { await pt['rename']!(p.uuid, newName.value); await reload(); });
      return h('section', { 'data-project': p.name }, h('h3', {}, p.name + (p.archivedAt ? ' (archiviert)' : '')),
        h('p', {}, `${p.objects} Objekte · ${p.progress} % Fortschritt · ${p.openSteps} offene, ${p.blockedSteps} blockierte, ${p.overdue} überfällige Schritte`),
        h('p', { className: 'muted' }, 'Letzte Sicherung: ' + date(p.lastBackupAt) + (p.backupRevision === p.revision ? '' : ' · Änderungen noch nicht gesichert') + (p.mirrorState ? ' · ' + p.mirrorState : '')),
        p.backupError ? h('p', { className: 'error' }, p.backupError) : null,
        h('div', { className: 'toolbar' },
          button('Öffnen', () => switchTo(p.uuid), { className: 'primary', 'aria-label': p.name + ' öffnen' }),
          newName, button('Umbenennen', renameIt),
          p.demo && p.name !== TOUR_PROJECT ? button('Demo zurücksetzen …', () => {
            if (!confirm(`„${p.name}“ auf den Ausgangszustand zurücksetzen? Der jetzige Stand wird vorher gesichert.`)) return;
            return act(async () => { await pt['resetExample']!(p.uuid); if (state.open?.uuid === p.uuid) await openProject(p.uuid); }, 'Zurückgesetzt');
          }) : null,
          button('Duplizieren', () => act(() => pt['duplicate']!(p.uuid), 'Dupliziert')),
          button(p.archivedAt ? 'Reaktivieren' : 'Archivieren', () => act(() => pt['archive']!(p.uuid, !p.archivedAt), 'Gespeichert')),
          button('Löschen …', () => {
            if (!confirm(`Projekt „${p.name}“ löschen? Vorher wird eine Sicherung erstellt. Vorhandene Sicherungen bleiben erhalten.`)) return;
            return act(async () => { await pt['remove']!(p.uuid); if (state.open?.uuid === p.uuid) state.open = null; }, 'Gelöscht');
          })));
    }));
    if (!list.children.length) list.append(h('p', {}, 'Noch keine Projekte.'));
  };
  showArchived.onchange = draw;
  root.append(h('label', { className: 'check' }, showArchived, 'Archivierte anzeigen'), list);
  draw();
}
