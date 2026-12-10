import { openProject, pt, reload, run, state, status } from './context.js';
import { viewIndex } from '../domain/views.js';
import { atField, button, field, h, select, table } from './dom.js';
import { startTour, tip } from './help.js';
import { TOUR_PROJECT } from './help-content.js';
import { importPanel } from './view-import.js';
import { wizardPanel } from './view-wizard.js';
import { isSimple } from './simple.js';
import { openWorkbook } from './xlsx-read.js';
import { skippedProfiles } from '../domain/v2/master.js';

/** Reads every sheet of a master workbook as text rows and lets the service check it against the Excel contract. */
function masterPanel(root: HTMLElement, name: () => string, done: (uuid: string) => Promise<void>) {
  const file = h('input', { type: 'file', accept: '.xlsx' });
  file.onchange = () => run(async () => {
    const book = await openWorkbook(file.files![0]!, { typed: true });
    const sheets: Record<string, string[][]> = {};
    book.sheets.forEach((sheet, i) => { const records = book.read(i, true).records; if (records.length) sheets[sheet] = records.map((r) => Array.from(r.values, (v) => String(v ?? ''))); });
    const skipped = skippedProfiles(sheets);
    await done(await pt['importMaster']!(name() === 'Neues Projekt' ? '' : name(), sheets));
    return skipped;
  }, '✓ Mastervorlage importiert').then((skipped) => { if (skipped?.length) status(`✓ Mastervorlage importiert – nicht übernommen (Geltungsbereich unbekannt): ${skipped.join(', ')}`); });
  root.replaceChildren(h('section', {}, h('h2', {}, 'Mastervorlage importieren'), field('Mastervorlage (.xlsx)', file), button('Import abbrechen', () => root.replaceChildren())));
  file.focus();
}

/** Merge of a master workbook edited outside the app into the open project: preview first, nothing is written before the explicit confirmation. */
export function mergePanel(root: HTMLElement, uuid: string) {
  const file = h('input', { type: 'file', accept: '.xlsx' });
  const body = h('div');
  file.onchange = () => run(async () => {
    body.replaceChildren();
    const book = await openWorkbook(file.files![0]!, { typed: true });
    const sheets: Record<string, string[][]> = {};
    book.sheets.forEach((sheet, i) => { const records = book.read(i, true).records; if (records.length) sheets[sheet] = records.map((r) => Array.from(r.values, (v) => String(v ?? ''))); });
    const digest = await crypto.subtle.digest('SHA-256', await file.files![0]!.arrayBuffer());
    const plan = await pt['previewMasterMerge']!(uuid, sheets, [...new Uint8Array(digest)].map((x) => x.toString(16).padStart(2, '0')).join(''));
    const changes: any[] = plan.changes;
    const notes = plan.notes.length ? h('ul', {}, ...plan.notes.map((n: string) => h('li', {}, n))) : null;
    if (!changes.length) { body.replaceChildren(h('p', { role: 'status' }, 'Die Datei enthält keine Änderungen gegenüber dem letzten Export.'), ...(notes ? [notes] : [])); return; }
    const boxes = changes.map((c) => h('input', { type: 'checkbox', checked: c.state === 'apply', disabled: c.state === 'rejected', 'aria-label': c.objectId + ' ' + c.column + ' übernehmen' }));
    const count = (s: string) => changes.filter((c) => c.state === s).length;
    const label: Record<string, string> = { apply: 'übernehmbar', conflict: 'Konflikt', rejected: 'abgewiesen' };
    body.replaceChildren(
      h('p', { role: 'status' }, `${count('apply')} übernehmbar, ${count('conflict')} Konflikte, ${count('rejected')} abgewiesen. Konflikte sind nicht angehakt.`),
      ...(notes ? [notes] : []),
      table(['Übernehmen', 'Objekt', 'Feld', 'Jetzt im Projekt', 'Aus der Datei', 'Prüfung'], changes.map((c, i) => [boxes[i], c.objectId, c.column, c.before || '–', c.after || '–', label[c.state] + (c.reason ? ': ' + c.reason : '')]), 'Änderungen aus der Master-Datei'),
      button('Angehakte Änderungen übernehmen …', () => run(async () => {
        const accept = changes.filter((_, i) => boxes[i].checked).map((c) => c.key);
        if (!accept.length) throw Error('Keine Änderung angehakt.');
        if (!confirm(accept.length + ' Änderung(en) übernehmen? Der jetzige Stand wird vorher gesichert.')) return;
        const result = await pt['applyMasterMerge']!(uuid, sheets, accept, plan.token);
        root.replaceChildren();
        await reload();
        status('✓ ' + result.applied + ' Änderung(en) übernommen');
        if (result.rejected.length) throw Error('Nicht übernommen: ' + result.rejected.map((c: any) => c.objectId + ' ' + c.column + ' (' + c.reason + ')').join(', '));
      }), { className: 'primary' }));
  });
  root.replaceChildren(h('section', { 'aria-label': 'Externe Änderungen prüfen' }, h('h2', {}, 'Externe Änderungen aus Master-Excel prüfen ', tip('mastermerge')),
    field('Master-Datei (.xlsx)', file), body, button('Schließen', () => root.replaceChildren())));
  file.focus();
}

const date = (iso: string | null) => (iso ? new Date(iso).toLocaleString('de-DE') : 'noch nie');

type ProjectView = 'table' | 'small' | 'large';
const VIEW_CHOICES: [ProjectView, string][] = [['table', 'Tabelle'], ['small', 'Kleine Kacheln'], ['large', 'Große Kacheln']];
let chosen: ProjectView | undefined;
/** A display setting of this computer; the table is the default. */
function loadView(): ProjectView {
  if (!chosen) try { const v = localStorage.getItem('pt.projectView'); if (v === 'small' || v === 'large') chosen = v; } catch { /* default */ }
  return chosen ?? 'table';
}
function saveView(view: ProjectView) {
  chosen = view;
  try { localStorage.setItem('pt.projectView', view); } catch { /* applies until the window closes */ }
}

export async function switchTo(uuid: string) {
  await run(async () => {
    if (state.open && state.open.uuid !== uuid) {
      const failed: string[] = await pt['flush']!('project-switch');
      if (failed.length) throw Error(failed.join('\n'));
    }
  });
  await run(async () => {
    await openProject(uuid);
    state.view = viewIndex('objects');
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
      ...(isSimple() ? [] : [button('Excel importieren …', () => importPanel(importArea, named, created), { className: 'primary' }),
        button('Mastervorlage importieren …', () => masterPanel(importArea, named, created)),
        button('Browser-Backup (JSON) übernehmen …', () => run(async () => created(await pt['importJson']!(named()))))]),
      button('Import-Assistent …', () => wizardPanel(importArea, named, created), isSimple() ? { className: 'primary' } : {})),
    h('p', { className: 'muted' }, isSimple() ? 'Der Import-Assistent führt Sie Schritt für Schritt zu einem neuen Projekt.' : 'Demos, Übungsdaten und Vorlagen finden Sie unter „Beispiele & Vorlagen“.')), importArea);

  const showArchived = h('input', { type: 'checkbox' });
  const list = h('div'), shared = h('div'), switcher = h('div', { className: 'toolbar', role: 'group', 'aria-label': 'Ansicht der Projekte' });

  /** Everything about one project, independent of how the list is shown. */
  const parts = (p: any, mergeArea: HTMLElement) => {
    const newName = h('input', { type: 'text', value: p.name, maxLength: 120, 'aria-label': 'Neuer Name für ' + p.name });
    const act = (action: () => Promise<unknown>, done: string) => run(async () => { await action(); await reload(); }, done);
    const renameIt = () => atField(newName, async () => { await pt['rename']!(p.uuid, newName.value); await reload(); });
    return {
      title: p.name + (p.archivedAt ? ' (archiviert)' : ''),
      backup: () => [h('p', { className: 'muted' }, 'Letzte Sicherung: ' + date(p.lastBackupAt) + (p.backupRevision === p.revision ? '' : ' · Änderungen noch nicht gesichert') + (p.mirrorState ? ' · ' + p.mirrorState : '')),
        p.backupError ? h('p', { className: 'error' }, p.backupError) : null],
      master: p.master?.enabled ? h('p', { className: p.master.error ? 'error' : 'muted', role: p.master.error ? 'alert' : 'status' }, 'Master-Excel: ' + p.master.text + (p.master.lastOkAt ? ' · zuletzt ' + date(p.master.lastOkAt) : '') + (p.master.file ? ' · ' + p.master.file : ''),
        ' ', button('Excel jetzt aktualisieren', () => act(() => pt['exportMasterNow']!(p.uuid), '✓ Master-Excel geschrieben'), { 'aria-label': 'Master-Excel jetzt aktualisieren: ' + p.name }),
        ' ', button('Externe Datei behalten, neu schreiben', () => act(() => pt['resolveMaster']!(p.uuid), '✓ Externe Datei zur Seite gelegt, Master-Excel geschrieben'), { 'aria-label': 'Externe Master-Datei behalten und neu schreiben: ' + p.name })) : null,
      open: button('Öffnen', () => switchTo(p.uuid), { className: 'primary', 'aria-label': p.name + ' öffnen' }),
      actions: [
        state.open?.uuid === p.uuid && !isSimple() ? button('Externe Änderungen aus Master-Excel prüfen …', () => mergePanel(mergeArea, p.uuid), { 'aria-label': 'Externe Änderungen prüfen: ' + p.name }) : null,
        newName, button('Umbenennen', renameIt),
        p.demo && p.name !== TOUR_PROJECT && !isSimple() ? button('Demo zurücksetzen …', () => {
          if (!confirm(`„${p.name}“ auf den Ausgangszustand zurücksetzen? Der jetzige Stand wird vorher gesichert.`)) return;
          return act(async () => { await pt['resetExample']!(p.uuid); if (state.open?.uuid === p.uuid) await openProject(p.uuid); }, 'Zurückgesetzt');
        }) : null,
        isSimple() ? null : button('Duplizieren', () => act(() => pt['duplicate']!(p.uuid), 'Dupliziert')),
        button(p.archivedAt ? 'Reaktivieren' : 'Archivieren', () => act(() => pt['archive']!(p.uuid, !p.archivedAt), 'Gespeichert')),
        button('Löschen …', () => {
          if (!confirm(`Projekt „${p.name}“ löschen? Vorher wird eine Sicherung erstellt. Vorhandene Sicherungen bleiben erhalten.`)) return;
          return act(async () => { await pt['remove']!(p.uuid); if (state.open?.uuid === p.uuid) state.open = null; }, 'Gelöscht');
        }),
      ].filter(Boolean) as HTMLElement[],
    };
  };
  const more = (name: string, ...content: (Node | null)[]) => h('details', {}, h('summary', { 'aria-label': 'Aktionen für ' + name }, 'Aktionen'), ...content.filter(Boolean) as Node[]);

  const draw = () => {
    const view = loadView();
    switcher.replaceChildren(...VIEW_CHOICES.map(([id, label]) => button(label, () => { saveView(id); draw(); switcher.querySelector<HTMLElement>('[aria-pressed="true"]')?.focus(); }, { 'aria-pressed': String(id === view) })));
    shared.replaceChildren();
    const shown = projects.filter((p: any) => showArchived.checked || !p.archivedAt);
    if (!shown.length) return list.replaceChildren(h('p', {}, 'Noch keine Projekte.'));
    if (view === 'table') {
      const rows = shown.map((p: any) => {
        const x = parts(p, shared);
        return [h('strong', {}, x.title), String(p.objects), p.progress + ' %', String(p.openSteps), String(p.blockedSteps), String(p.overdue),
          h('span', {}, date(p.lastBackupAt), p.backupRevision === p.revision ? '' : h('div', { className: 'muted' }, 'Änderungen noch nicht gesichert'), p.backupError ? h('div', { className: 'error' }, p.backupError) : ''),
          h('div', {}, h('div', { className: 'toolbar' }, x.open, more(p.name, h('div', { className: 'toolbar' }, ...x.actions))), p.mirrorState ? h('div', { className: 'muted' }, p.mirrorState) : '', x.master ?? '')];
      });
      list.replaceChildren(table(['Projekt', 'Objekte', 'Fortschritt', 'Offen', 'Blockiert', 'Überfällig', 'Letzte Sicherung', 'Aktionen'], rows, 'Projektliste'));
      list.querySelectorAll('tbody tr').forEach((tr, n) => tr.setAttribute('data-project', shown[n].name));
      return;
    }
    const cards = shown.map((p: any) => {
      const small = view === 'small', mergeArea = small ? shared : h('div'), x = parts(p, mergeArea);
      const body = small
        ? [h('p', {}, `${p.objects} Objekte · ${p.progress} %`), p.overdue ? h('p', { className: 'error' }, p.overdue + ' überfällig') : null, p.backupError ? h('p', { className: 'error' }, p.backupError) : null,
          ...x.backup(), x.master, h('div', { className: 'toolbar' }, x.open), more(p.name, h('div', { className: 'toolbar' }, ...x.actions))]
        : [h('p', {}, `${p.objects} Objekte · ${p.progress} % Fortschritt · ${p.openSteps} offene, ${p.blockedSteps} blockierte, ${p.overdue} überfällige Schritte`), ...x.backup(), x.master, mergeArea,
          h('div', { className: 'toolbar' }, x.open, ...x.actions)];
      return h('section', { 'data-project': p.name }, h('h3', {}, x.title), ...body.filter(Boolean) as Node[]);
    });
    list.replaceChildren(view === 'small' ? h('div', { className: 'tiles' }, ...cards) : h('div', {}, ...cards));
  };
  showArchived.onchange = draw;
  root.append(h('div', { className: 'toolbar' }, switcher, h('label', { className: 'check' }, showArchived, 'Archivierte anzeigen')), shared, list);
  draw();
}
