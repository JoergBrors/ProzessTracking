import { openProject, pt, reload, run, state, status } from './context.js';
import { viewIndex } from '../domain/views.js';
import { atField, button, field, h, select, table } from './dom.js';
import { startTour, tip } from './help.js';
import { TOUR_PROJECT } from './help-content.js';
import { importPanel } from './view-import.js';
import { openWorkbook } from './xlsx-read.js';
import { skippedProfiles } from '../domain/v2/master.js';

/** Reads every sheet of a master workbook as text rows and lets the service check it against the Excel contract. */
function masterPanel(root: HTMLElement, name: () => string, done: (uuid: string) => Promise<void>) {
  const file = h('input', { type: 'file', accept: '.xlsx' });
  file.onchange = () => run(async () => {
    const book = await openWorkbook(file.files![0]!, { typed: true });
    const sheets: Record<string, string[][]> = {};
    book.sheets.forEach((sheet, i) => { sheets[sheet] = book.read(i).records.map((r) => Array.from(r.values, (v) => String(v ?? ''))); });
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
    book.sheets.forEach((sheet, i) => { sheets[sheet] = book.read(i).records.map((r) => Array.from(r.values, (v) => String(v ?? ''))); });
    const plan = await pt['previewMasterMerge']!(uuid, sheets);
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
        const result = await pt['applyMasterMerge']!(uuid, sheets, accept);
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

/** Catalog of twelve fictitious IT-management demos: filter, create as a demo project (resettable), guide, sample files for Excel. */
async function catalogSection(created: (uuid: string | null) => Promise<void>) {
  const demos: { id: string; name: string; industry: string; method: string; summary: string; objects: number; guide: string[] }[] = await pt['catalog']!();
  const all = (label: string) => [['', label] as [string, string]];
  const industry = select([...all('Alle Branchen'), ...[...new Set(demos.map((d) => d.industry))].sort().map((x): [string, string] => [x, x])], '', { 'aria-label': 'Branche filtern' });
  const method = select([...all('Alle Methoden'), ...[...new Set(demos.map((d) => d.method))].sort().map((x): [string, string] => [x, x])], '', { 'aria-label': 'Methode filtern' });
  const list = h('div', { id: 'catalog-list' });
  const draw = () => {
    const shown = demos.filter((d) => (!industry.value || d.industry === industry.value) && (!method.value || d.method === method.value));
    list.replaceChildren(...(shown.length ? shown.map((d) => {
      const guide = h('ol', { hidden: true }, ...d.guide.map((g) => h('li', {}, g)));
      return h('section', { 'data-demo': d.id, 'aria-label': d.name }, h('h4', {}, d.name),
        h('p', { className: 'muted' }, `${d.industry} · ${d.method} · ${d.objects} Objekte · erfundene Daten`), h('p', {}, d.summary),
        h('div', { className: 'toolbar' },
          button('Als Demo anlegen', () => run(async () => created(await pt['createExample']!(d.id))), { 'aria-label': 'Als Demo anlegen: ' + d.name }),
          button('Anleitung ein-/ausblenden', () => { guide.hidden = !guide.hidden; }, { 'aria-label': 'Anleitung ein- oder ausblenden: ' + d.name }),
          button('Beispieldateien speichern …', () => run(async () => {
            const files: string[] = await pt['saveDemoFiles']!(d.id);
            if (files.length) status('✓ ' + files.length + ' Dateien gespeichert: ' + files.join(', '));
          }), { 'aria-label': 'Beispieldateien speichern: ' + d.name })), guide);
    }) : [h('p', { className: 'muted' }, 'Kein Demo passt zu diesem Filter.')]));
  };
  industry.onchange = draw; method.onchange = draw;
  draw();
  return h('section', { id: 'catalog' }, h('h2', {}, 'Demo-Katalog IT-Management ', tip('catalog')),
    h('p', { className: 'muted' }, 'Zwölf realistische, aber erfundene Projekte. Jede Demo wird als eigenes Projekt angelegt, kann zurückgesetzt werden und berührt Ihre Projekte nicht.'),
    h('div', { className: 'toolbar' }, field('Branche', industry), field('Methode', method)), list);
}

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
      button('Excel importieren …', () => importPanel(importArea, named, created), { className: 'primary' }),
      button('Mastervorlage importieren …', () => masterPanel(importArea, named, created)),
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
      const mergeArea = h('div');
      return h('section', { 'data-project': p.name }, h('h3', {}, p.name + (p.archivedAt ? ' (archiviert)' : '')),
        h('p', {}, `${p.objects} Objekte · ${p.progress} % Fortschritt · ${p.openSteps} offene, ${p.blockedSteps} blockierte, ${p.overdue} überfällige Schritte`),
        h('p', { className: 'muted' }, 'Letzte Sicherung: ' + date(p.lastBackupAt) + (p.backupRevision === p.revision ? '' : ' · Änderungen noch nicht gesichert') + (p.mirrorState ? ' · ' + p.mirrorState : '')),
        p.backupError ? h('p', { className: 'error' }, p.backupError) : null,
        p.master?.enabled ? h('p', { className: p.master.error ? 'error' : 'muted', role: p.master.error ? 'alert' : 'status' }, 'Master-Excel: ' + p.master.text + (p.master.lastOkAt ? ' · zuletzt ' + date(p.master.lastOkAt) : '') + (p.master.file ? ' · ' + p.master.file : ''),
          ' ', button('Excel jetzt aktualisieren', () => act(() => pt['exportMasterNow']!(p.uuid), '✓ Master-Excel geschrieben'), { 'aria-label': 'Master-Excel jetzt aktualisieren: ' + p.name })) : null,
        mergeArea,
        h('div', { className: 'toolbar' },
          button('Öffnen', () => switchTo(p.uuid), { className: 'primary', 'aria-label': p.name + ' öffnen' }),
          state.open?.uuid === p.uuid ? button('Externe Änderungen aus Master-Excel prüfen …', () => mergePanel(mergeArea, p.uuid), { 'aria-label': 'Externe Änderungen prüfen: ' + p.name }) : null,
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
  root.append(await catalogSection(created)); // below the projects: the user's own projects come first
}
