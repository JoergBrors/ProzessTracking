import { pt, run, state } from './context.js';
import { button, field, h, pill, select, table } from './dom.js';
import { tip } from './help.js';
import { showPolicy } from './consent.js';
import { historyPanel } from './view-history.js';

const date = (iso: string) => new Date(iso).toLocaleString('de-DE');
const PRIVACY = 'Die Datei kann personenbezogene Daten enthalten und ist nicht verschlüsselt. Projektdatei (.ptdb) und Mastervorlage enthalten auch die Änderungshistorie mit früheren Werten. Exportieren?';

export function applyAppearance(settings: { theme: string; fontScale: number }) {
  document.documentElement.dataset['theme'] = settings.theme;
  document.documentElement.dataset['scale'] = String(settings.fontScale);
}

/** The objects of a stored version, read-only, in an overlay above everything. */
function dataOverlay(info: any, v: { headers: string[]; rows: string[][]; total: number }) {
  const box: HTMLDialogElement = h('dialog', { className: 'privacy version-data', 'aria-label': 'Daten der Version' },
    h('div', { className: 'toolbar' }, h('h2', {}, `${info.name} · Revision ${info.revision}`), h('span', { className: 'spacer' }), button('Schließen', () => box.close())),
    h('p', { className: 'muted' }, `Nur lesen. ${v.total > v.rows.length ? `Die ersten ${v.rows.length} von ${v.total} Objekten.` : `${v.total} Objekte.`}`),
    table(v.headers, v.rows.map((r) => v.headers.map((_, i) => r[i] ?? '')), 'Objekte der Version'));
  box.addEventListener('close', () => box.remove());
  document.body.append(box);
  box.showModal();
}

const mb = (bytes: number | null) => (bytes === null ? 'unbekannt' : (bytes / 1_000_000).toLocaleString('de-DE', { maximumFractionDigits: 1 }) + ' MB');

/** Whether the data is backed up, when, where, and how much room it takes. */
function statusSection(s: any): HTMLElement {
  return h('section', { id: 'backup-status' }, h('h2', {}, 'Sicherungsstatus'),
    h('p', {}, h('strong', {}, s.state), ' · Ihre Eingaben sind unabhängig davon sofort gespeichert.'),
    s.lastError ? h('p', { className: 'error' }, s.lastError) : '',
    ...s.warnings.map((w: string) => h('p', { className: 'error' }, w)),
    table(['Angabe', 'Wert'], [
      ['Letzte erfolgreiche Sicherung', s.lastOk ? date(s.lastOk) : 'noch keine'],
      ['Nächste geplante Sicherung', s.next ? date(s.next) : 'Intervall ist ausgeschaltet'],
      ['Projekte mit ungesicherten Änderungen', String(s.unsaved)],
      ['Sicherungsziel', s.target],
      ['Zusätzlicher Zielordner', s.mirror ? (s.mirrorPending ? `${s.mirrorPending} Projekte noch nicht kopiert` : 'kopiert (Cloud-Synchronisierung nicht prüfbar)') : 'nicht eingerichtet'],
      ['Datenbank / Zwischendatei (WAL)', `${mb(s.databaseBytes)} / ${mb(s.walBytes)}`],
      ['Gespeicherte Stände', `${s.sets}, davon ${s.protectedSets} geschützt, ${mb(s.backupBytes)}`],
      ['Frei am Sicherungsziel', mb(s.freeBytes)],
      ...(s.history ? [['Historie des geöffneten Projekts', `${s.history.entries} Einträge, etwa ${mb(s.history.bytesEstimate)} (Schätzung)` + (s.history.oldest ? `, ${date(s.history.oldest)} bis ${date(s.history.newest)}` : '')]] : []),
    ], 'Sicherungsstatus'),
    h('div', { className: 'toolbar' }, button('Alle Projekte und Einstellungen sichern', () => run(async () => { await pt['backupNow']!('full'); await state.render(); }, '✓ Vollsicherung erstellt'))));
}

/** Protection and note of one stored set. Releasing the protection deletes nothing by itself. */
function protectDialog(key: string, set: { createdAt: string; protected: boolean; description: string }) {
  const keep = h('input', { type: 'checkbox', checked: set.protected });
  const note = h('input', { type: 'text', maxLength: 200, value: set.description });
  const box: HTMLDialogElement = h('dialog', { className: 'privacy', 'aria-label': 'Schutz und Beschreibung' },
    h('h2', {}, 'Sicherung vom ' + date(set.createdAt)),
    h('label', { className: 'check' }, keep, 'Vor der automatischen Aufbewahrung schützen'),
    field('Beschreibung (z. B. „Projektabnahme“)', note),
    h('p', { className: 'muted' }, 'Ohne Schutz kann eine spätere Aufbewahrungsrunde diesen Stand entfernen.'),
    h('div', { className: 'toolbar' },
      button('Speichern', () => run(async () => { await pt['protectBackup']!(key, set.createdAt, keep.checked, note.value); box.close(); await state.render(); }, '✓ Gespeichert'), { className: 'primary' }),
      button('Abbrechen', () => box.close())));
  box.addEventListener('close', () => box.remove());
  document.body.append(box);
  box.showModal();
}

const protection = (set: { protected: boolean; description: string }) => h('span', {}, set.protected ? pill('geschützt') : '–', set.description ? ' ' + set.description : '');

/** Settings of the automatic backups. */
function policySection(policy: any): HTMLElement {
  const check = (label: string, on: boolean) => {
    const box = h('input', { type: 'checkbox', checked: on });
    return { box, row: h('div', {}, h('label', { className: 'check' }, box, label)) };
  };
  const onStart = check('Beim Programmstart sichern', policy.onStart), onExit = check('Beim Programmende sichern', policy.onExit);
  const onSwitch = check('Beim Projektwechsel sichern', policy.onProjectSwitch), onlyChanged = check('Im Intervall nur bei Änderungen sichern', policy.onlyIfChanged);
  const protect = check('Von Hand erstellte Sicherungen schützen', policy.protectManual);
  const limit = select([[2000, '2000'], [5000, '5000'], [10000, '10000'], [20000, '20000']], policy.historyLimit);
  const warning = select([[0, 'Aus'], [1000, '1 GB'], [2000, '2 GB'], [5000, '5 GB'], [10000, '10 GB']], policy.storageWarningMB);
  const interval = select([[0, 'Aus'], [15, '15 Minuten'], [30, '30 Minuten'], [60, '60 Minuten'], [120, '2 Stunden'], [240, '4 Stunden']], policy.intervalMinutes);
  const number = (value: number, min: number, max: number) => h('input', { type: 'number', min: String(min), max: String(max), value: String(value) });
  const hours = number(policy.retention.hourlyHours, 0, 168), days = number(policy.retention.dailyDays, 5, 90);
  const weeks = number(policy.retention.weeklyWeeks, 0, 104), months = number(policy.retention.monthlyMonths, 0, 120);
  const store = async (next: any) => {
    let result = await pt['setBackupSettings']!(next);
    if (!result.saved) {
      const lost = [result.affected ? `Bei den nächsten Sicherungen werden ${result.affected} vorhandene Stände entfernt; geschützte und die jeweils neueste bleiben.` : '', result.entries ? `${result.entries} ältere Historieneinträge werden entfernt; vorher entsteht eine geschützte Sicherung.` : ''].filter(Boolean).join(' ');
      if (!confirm(lost + ' Das lässt sich nicht rückgängig machen. Fortfahren?')) return;
      result = await pt['setBackupSettings']!(next, true);
    }
    await state.render();
  };
  const read = () => ({ version: 1, onStart: onStart.box.checked, intervalMinutes: Number(interval.value), onlyIfChanged: onlyChanged.box.checked, onExit: onExit.box.checked, onProjectSwitch: onSwitch.box.checked,
    retention: { hourlyHours: Number(hours.value), dailyDays: Number(days.value), weeklyWeeks: Number(weeks.value), monthlyMonths: Number(months.value) }, protectManual: protect.box.checked, historyLimit: Number(limit.value), storageWarningMB: Number(warning.value) });
  return h('section', { id: 'backup-policy' }, h('h2', {}, 'Datensicherung ', tip('retention')),
    h('h3', {}, 'Automatische Sicherungen'),
    onStart.row, field('Sicherungsintervall', interval), onlyChanged.row, onExit.row, onSwitch.row,
    h('p', { className: 'muted' }, 'Unabhängig davon wird ein geändertes Projekt spätestens 60 Sekunden später gesichert. Das Intervall gilt für das Vollbackup und nachzuholende Projektsicherungen. Vor Löschen, Ersetzen und Übernehmen wird immer gesichert. Bei geschlossener App entstehen keine Sicherungen.'),
    h('h3', {}, 'Aufbewahrung'),
    h('div', { className: 'toolbar' }, field('Stündlich (Stunden)', hours), field('Täglich (Tage)', days), field('Wöchentlich (Wochen)', weeks), field('Monatlich (Monate)', months)),
    protect.row,
    h('p', { className: 'muted' }, 'Immer erhalten bleiben die neueste gültige Sicherung, geschützte Sicherungen (auch die vor Löschen, Ersetzen und Übernehmen), Stände älterer Programmversionen und die Kopien vor einer Datenbankumstellung. Archivierte und gelöschte Projekte behalten wie bisher einen Stand je Tag der letzten fünf Tage, mindestens den neuesten.'),
    h('h3', {}, 'Änderungshistorie und Speicher'),
    h('div', { className: 'toolbar' }, field('Historieneinträge je Projekt', limit), field('Warnen ab Größe der Sicherungen', warning)),
    h('p', { className: 'muted' }, 'Neue Werte werden vollständig gespeichert. Einträge früherer Versionen können gekürzt sein und lassen sich nicht zurücksetzen. Bei erreichter Grenze entfallen die ältesten Einträge.'),
    h('div', { className: 'toolbar' }, button('Einstellungen speichern', () => run(() => store(read()), '✓ Gespeichert'), { className: 'primary' }),
      button('Standardwerte', () => run(() => store({ version: 1, onStart: true, intervalMinutes: 60, onlyIfChanged: true, onExit: true, onProjectSwitch: false, retention: { hourlyHours: 24, dailyDays: 7, weeklyWeeks: 4, monthlyMonths: 12 }, protectManual: true, historyLimit: 5000, storageWarningMB: 2000 }), '✓ Standardwerte übernommen'))));
}

/** What differs between a stored version and the project as it is now. */
function compareView(info: any): HTMLElement {
  const c = info.compare;
  if (!c) return h('p', { className: 'muted' }, 'Kein aktuelles Projekt mit dieser ID vorhanden: Die Version kann nur als Kopie importiert werden.');
  const list = (title: string, ids: string[]) => (ids.length ? h('p', {}, h('strong', {}, title + ': '), ids.join(', ')) : '');
  return h('div', {}, h('h3', {}, 'Vergleich mit dem aktuellen Stand (Revision ' + c.revision + ')'),
    h('p', {}, `Jetzt ${c.objects} Objekte, in dieser Version ${info.objects}. ${c.changedCells} Werte in ${c.changedCount} Objekten weichen ab; seit dieser Version neu: ${c.addedCount}, seitdem entfernt: ${c.removedCount}. Beim Ersetzen gehen die Änderungen seit dieser Version verloren (vorher wird gesichert).`),
    list('Seitdem neu', c.added), list('In dieser Version, jetzt entfernt', c.removed), list('Felder seitdem neu', c.newFields), list('Felder nur in dieser Version', c.goneFields),
    c.values.length ? h('details', {}, h('summary', {}, `Alte und aktuelle Werte (${c.values.length} von ${c.changedCells})`), table(['Objekt', 'Feld', 'In dieser Version', 'Aktuell'], c.values, 'Wertvergleich')) : '',
    c.changedObjects.length ? table(['Objekt', 'Abweichende Felder'], c.changedObjects.map((o: any) => [o.id, o.fields.join(', ')]), 'Abweichungen zum aktuellen Stand') : '');
}

export async function backupsView(root: HTMLElement) {
  const { roots, points, full } = await pt['restorePoints']!();
  const finish = (action: () => Promise<string>, done: string) => run(async () => { await action(); state.closeSide(); state.open = null; await state.render(); }, done);
  // A version is checked in the side panel, with its own history of all stored versions of the project.
  const inspect = (info: any, from?: any) => {
    if (!info) return;
    const sameProject = points.filter((q: any) => q.uuid === info.uuid);
    const box = h('div', { 'aria-live': 'polite' });
    const history = h('ol', { className: 'version-history', 'aria-label': 'Verlauf der gesicherten Versionen' });
    for (const q of sameProject) {
      const current = from && q.createdAt === from.createdAt && q.root === from.root;
      history.append(h('li', {}, button(`${date(q.createdAt)} · Rev. ${q.revision}${q.valid ? '' : ' (beschädigt)'}`, () => run(async () => inspect(await pt['previewBackup']!(q.uuid, q.createdAt, q.root), q)), { disabled: !q.valid, 'aria-current': current ? 'true' : 'false' })));
    }
    box.append(h('h3', {}, 'Prüfung'),
      h('p', {}, `${info.name} · Revision ${info.revision} · Stand ${date(info.updatedAt)} · ${info.objects} Objekte, ${info.steps} Schritte · Integrität und Schema geprüft`),
      h('p', {}, from ? `Gesichert ${date(from.createdAt)} · Anlass: ${from.reason} · ${from.protected ? 'geschützt' : 'nicht geschützt'}${from.description ? ' · ' + from.description : ''} · ${mb(from.bytes)} · ${from.locations.join(', ')}` : `Datei: ${info.path} · ${mb(info.bytes)}`),
      h('p', {}, `Historie in dieser Version: ${info.history.entries} Einträge` + (info.history.entries ? `, ${date(info.history.oldest)} bis ${date(info.history.newest)}` : '')),
      compareView(info),
      h('div', { className: 'toolbar' },
        button('Historie ansehen …', () => {
          const box: HTMLDialogElement = h('dialog', { className: 'privacy version-data', 'aria-label': 'Historie der Version' },
            h('div', { className: 'toolbar' }, h('h2', {}, `Historie aus der Sicherung: ${info.name} · Revision ${info.revision}`), h('span', { className: 'spacer' }), button('Schließen', () => box.close())),
            h('p', { className: 'muted' }, 'Nur lesen. Einzelne Einträge ergeben nicht den ganzen Projektstand zu jeder Revision.'),
            historyPanel((filter) => pt['previewedHistory']!(filter), null, 'Sicherung ' + info.name));
          box.addEventListener('close', () => box.remove());
          document.body.append(box);
          box.showModal();
        }),
        button('Daten ansehen …', () => run(async () => dataOverlay(info, await pt['previewedRows']!()))),
        button('Als ZIP speichern …', () => run(async () => {
          if (!confirm(PRIVACY)) return;
          if (!(await pt['exportPreviewedZip']!())) throw Error('Export abgebrochen.');
        }, '✓ ZIP gespeichert')),
        button('Als unabhängige Kopie importieren', () => finish(() => pt['importPreviewed']!(), '✓ Als Kopie importiert'), { className: 'primary' }),
        button('Vorhandenes Projekt ersetzen …', () => {
          if (confirm('Das vorhandene Projekt mit derselben ID wird ersetzt. Vorher wird es gesichert. Fortfahren?')) return finish(() => pt['replacePreviewed']!(), '✓ Projekt ersetzt');
        }), tip('replace')),
      h('h3', {}, 'Verlauf dieses Projekts (' + sameProject.length + ' Stände)'), history);
    state.side('Version ansehen: ' + info.name, box);
  };
  const show = (info: any, from?: any) => inspect(info, from);
  const open = state.open;
  const exportAs = (format: string) => run(async () => {
    if (!confirm(PRIVACY)) return;
    if (!(await pt['exportProject']!(open!.uuid, format))) throw Error('Export abgebrochen.');
  }, '✓ Exportiert');
  if (open) {
    root.append(h('section', {}, h('h2', {}, 'Projekt sichern und teilen: ' + open.name), h('div', { className: 'toolbar' },
      button('Jetzt sichern', () => run(async () => { await pt['backupNow']!(open.uuid); await state.render(); }, '✓ Sicherung erstellt'), { className: 'primary' }),
      button('Teilen als .ptdb …', () => exportAs('ptdb')), tip('ptdb'), button('Excel exportieren …', () => exportAs('xlsx')), button('Mastervorlage exportieren …', () => exportAs('master')))));
  }

  root.append(h('section', { id: 'roots' }, h('h2', {}, 'Sicherungsordner'),
    table(['Ordner', 'Verwendung', 'Zustand', 'Aktion'], roots.map((r: any) => [h('span', {}, r.path), r.current ? 'aktuell' : 'früher, nur lesend', r.state,
      r.current ? '' : button('Aus Liste entfernen', () => {
        if (!confirm('Ordner aus der Liste entfernen? Es werden keine Dateien gelöscht.')) return;
        return run(async () => { await pt['removeBackupRoot']!(r.path); await state.render(); }, '✓ Aus der Liste entfernt');
      })]), 'Sicherungsordner'),
    button('Weiteren Sicherungsordner hinzufügen …', () => run(async () => { if (await pt['addBackupRoot']!()) await state.render(); }))));

  const shortRoot = (path: string) => (path === roots[0].path ? 'aktueller Ordner' : path);
  const names = [...new Map<string, string>(points.map((p: any) => [p.uuid, p.projectName])).entries()];
  const projectFilter = select([['', `Alle Projekte (${points.length} Stände)`], ...names.map(([u, n]): [string, string] => [u, n])], open?.uuid && names.some(([u]) => u === open.uuid) ? open.uuid : '', { 'aria-label': 'Sicherungsstände nach Projekt filtern' });
  const listBox = h('div', {});
  root.append(h('section', {}, h('h2', {}, 'Wiederherstellen ', tip('restore')),
    button('Andere .ptdb-Datei prüfen …', () => run(async () => show(await pt['previewFile']!()))),
    h('p', { className: 'muted' }, 'Aufbewahrung nach den Regeln unter „Einstellungen“ ', tip('retention')),
    projectFilter, listBox));
  const shownPoints = () => points.filter((p: any) => !projectFilter.value || p.uuid === projectFilter.value);
  const drawPoints = () => listBox.replaceChildren(
points.length ? table(['Datum', 'Projekt', 'Revision', 'Anlass', 'Schutz', 'Speicherort', 'Zustand', 'Aktion'], shownPoints().map((p: any) => [
      date(p.createdAt), p.projectName + (p.deleted ? ' (gelöscht)' : p.archived ? ' (archiviert)' : ''), p.revision, p.reason, protection(p), p.locations.map(shortRoot).join(' · '),
      h('span', {}, p.valid ? 'gültig' : 'beschädigt', p.reserve ? ' ' : '', p.reserve ? pill('Sicherheitsreserve, bleibt erhalten') : ''),
      h('div', { className: 'toolbar' },
        button('Version ansehen', () => run(async () => show(await pt['previewBackup']!(p.uuid, p.createdAt, p.root), p)), { disabled: !p.valid, 'aria-label': 'Sicherung ' + p.projectName + ' vom ' + date(p.createdAt) + ' prüfen' }),
        p.current && p.valid ? button('Schutz …', () => protectDialog(p.uuid, p), { 'aria-label': 'Schutz der Sicherung ' + p.projectName + ' vom ' + date(p.createdAt) }) : ''),
    ]), 'Sicherungsstände') : h('p', {}, 'Noch keine Sicherungen.'));
  projectFilter.onchange = drawPoints;
  drawPoints();

  const gone = [...new Map<string, string>(points.filter((p: any) => p.deleted).map((p: any) => [p.uuid, p.projectName])).entries()];
  if (gone.length) {
    const former = h('input', { type: 'checkbox' });
    root.append(h('section', { id: 'deleted' }, h('h2', {}, 'Gelöschte Projekte ', tip('purge')),
      h('label', { className: 'check' }, former, 'Auch in früheren Sicherungsordnern löschen'),
      ...gone.map(([uuid, name]) => h('div', { className: 'toolbar' }, h('span', {}, name),
        button('Endgültig löschen …', () => {
          if (!confirm(`Sicherungen von „${name}“ unwiderruflich löschen?\n\nDatenschutz: geschützte und andere Vollbackups (bis zu ihrer Entfernung), manuelle Exporte, weitergegebene Dateien und Versionen in OneDrive bleiben bestehen und sind gesondert zu löschen.`)) return;
          return run(async () => {
            const result = await pt['purgeDeleted']!(uuid, former.checked);
            await state.render();
            const notes = [result.left ? `${result.left} veränderte oder fremde Dateien wurden nicht gelöscht.` : '', result.formerKept ? 'In früheren Sicherungsordnern liegen noch Stände.' : ''].filter(Boolean);
            if (notes.length) throw Error(notes.join(' '));
          }, '✓ Sicherungen gelöscht');
        }, { 'aria-label': 'Sicherungen von ' + name + ' endgültig löschen' })))));
  }

  const { fullBackupError } = await pt['overview']!();
  root.append(h('section', {}, h('h2', {}, 'Vollbackups'), fullBackupError ? h('p', { className: 'error' }, fullBackupError) : '', full.length ? table(['Datum', 'Anlass', 'Schutz', 'Speicherort', 'Zustand', 'Aktion'], full.map((f: any) => [date(f.createdAt), f.reason, protection(f), shortRoot(f.root), f.valid ? 'gültig' : 'beschädigt',
    h('div', { className: 'toolbar' },
      f.current && f.valid ? button('Schutz …', () => protectDialog('full', f), { 'aria-label': 'Schutz des Vollbackups vom ' + date(f.createdAt) }) : '',
      button('Fehlende Projekte wiederherstellen', () => run(async () => {
        const count = await pt['restoreMissing']!(f.createdAt, f.root);
        await state.render();
        return count;
      }, '✓ Wiederherstellung ausgeführt'), { disabled: !f.valid }),
      button('Einstellungen wiederherstellen', () => run(async () => {
        if (!confirm('Darstellung, Sicherungseinstellungen und Sicherungsordner aus diesem Vollbackup übernehmen?')) return;
        const skipped: string[] = await pt['restoreSettings']!(f.createdAt, f.root);
        applyAppearance(await pt['settings']!());
        await state.render();
        if (skipped.length) throw Error(skipped.join('\n'));
      }, '✓ Einstellungen übernommen'), { disabled: !f.valid }))]), 'Vollbackups') : h('p', {}, 'Noch kein Vollbackup.')));
  root.append(statusSection(await pt['backupStatus']!(open?.uuid)));
  if (open) {
    root.append(h('section', { id: 'history' }, h('h2', {}, 'Änderungshistorie ', tip('history')),
      historyPanel((filter) => pt['listHistory']!(open.uuid, filter), open.uuid, open.name)));
  }
}

export async function settingsView(root: HTMLElement) {
  const s = await pt['settings']!(), policy = await pt['backupSettings']!();
  const theme = select([['system', 'Wie System'], ['light', 'Hell'], ['dark', 'Dunkel']], s.theme);
  const scale = select([[100, '100 %'], [125, '125 %'], [150, '150 %']], s.fontScale);
  theme.onchange = scale.onchange = () => run(async () => {
    await pt['setAppearance']!(theme.value, Number(scale.value));
    applyAppearance({ theme: theme.value, fontScale: Number(scale.value) });
  }, '✓ Gespeichert');
  const act = (action: () => Promise<unknown>) => run(async () => { await action(); await state.render(); }, '✓ Gespeichert');
  root.append(h('section', {}, h('h2', {}, 'Datenschutz'), button('Datenschutzerklärung anzeigen', showPolicy)),
    h('section', {}, h('h2', {}, 'Darstellung'), h('div', { className: 'toolbar' }, field('Farbschema', theme), field('Schriftgröße', scale))),
    h('section', {}, h('h2', {}, 'Lokaler Sicherungsordner ', tip('backuproot')), h('p', {}, s.backupRoot),
      button('Ordner wählen …', () => act(() => pt['chooseBackupRoot']!())),
      h('p', { className: 'muted' }, 'Frühere Ordner bleiben unter „Sicherungen“ sichtbar.')),
    h('section', { id: 'master-export' }, h('h2', {}, 'Automatische Master-Excel-Datei ', tip('masterexcel')), h('p', {}, s.masterRoot ?? 'Nicht eingerichtet'),
      h('div', { className: 'toolbar' }, button('Master-Ordner wählen …', () => act(() => pt['chooseMasterRoot']!())), button('Master-Export beenden', () => act(() => pt['clearMasterRoot']!()), { disabled: !s.masterRoot }),
        button('Alle Master-Dateien jetzt aktualisieren', () => act(() => pt['exportMasterNow']!()), { disabled: !s.masterRoot })),
      field('Excel-Version der erzeugten Dateien', select([['kompatibel', 'Alle Excel-Versionen (Regex nur als Hinweis)'], ['excel365', 'Microsoft 365 / Excel 2024 (Regex-Prüfung in der Zelle)']], s.excelProfile, { 'aria-label': 'Excel-Version der erzeugten Dateien', onchange: (e: Event) => void act(() => pt['setExcelProfile']!((e.target as HTMLSelectElement).value)) })),
      h('p', { className: 'muted' }, 'Je Projekt entsteht eine vollständige Excel-Datei mit gleichbleibendem Namen, die ohne ProzessTracking lesbar und wiederherstellbar ist. Sie wird kurz nach bestätigten Änderungen geschrieben, vorher geprüft und erst dann an die Stelle der alten gesetzt. Ist die Datei in Excel geöffnet, wird mehrfach versucht; gelingt es nicht, steht beim Projekt „Excel-Stand nicht aktuell“. Der Ordner darf nicht das Datenverzeichnis der App sein. Ob ein Cloud-Dienst synchronisiert hat, kann die App nicht prüfen. Dateien sind unverschlüsselt.')),
    h('section', {}, h('h2', {}, 'Zusätzlicher Zielordner (z. B. OneDrive) ', tip('mirror')), h('p', {}, s.mirrorRoot ?? 'Nicht eingerichtet'),
      h('div', { className: 'toolbar' }, button('Ordner wählen …', () => act(() => pt['chooseMirrorRoot']!())), button('Nicht mehr verwenden', () => act(() => pt['clearMirrorRoot']!()), { disabled: !s.mirrorRoot })),
      h('p', { className: 'muted' }, 'Je Projekt gleichbleibende Dateinamen. Ob OneDrive synchronisiert hat, kann die App nicht prüfen. Dateien sind unverschlüsselt; die Versionsaufbewahrung bestimmt Ihre Organisation.')),
    policySection(policy));
}
