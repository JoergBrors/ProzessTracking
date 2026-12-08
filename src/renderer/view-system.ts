import { pt, run, state } from './context.js';
import { button, field, h, pill, select, table } from './dom.js';
import { tip } from './help.js';
import { showPolicy } from './consent.js';

const date = (iso: string) => new Date(iso).toLocaleString('de-DE');
const PRIVACY = 'Die Datei kann personenbezogene Daten enthalten und ist nicht verschlüsselt. Exportieren?';

export function applyAppearance(settings: { theme: string; fontScale: number }) {
  document.documentElement.dataset['theme'] = settings.theme;
  document.documentElement.dataset['scale'] = String(settings.fontScale);
}

export async function backupsView(root: HTMLElement) {
  const { roots, points, full } = await pt['restorePoints']!();
  const preview = h('div', { 'aria-live': 'polite' });
  const show = (info: any) => {
    if (!info) return;
    const finish = (action: () => Promise<string>, done: string) => run(async () => { await action(); state.open = null; await state.render(); }, done);
    preview.replaceChildren(h('section', {}, h('h2', {}, 'Vorschau'),
      h('p', {}, `${info.name} · Revision ${info.revision} · Stand ${date(info.updatedAt)} · ${info.objects} Objekte, ${info.steps} Schritte · Integrität und Schema geprüft`),
      h('div', { className: 'toolbar' },
        button('Als unabhängige Kopie importieren', () => finish(() => pt['importPreviewed']!(), '✓ Als Kopie importiert'), { className: 'primary' }),
        button('Vorhandenes Projekt ersetzen …', () => {
          if (confirm('Das vorhandene Projekt mit derselben ID wird ersetzt. Vorher wird es gesichert. Fortfahren?')) return finish(() => pt['replacePreviewed']!(), '✓ Projekt ersetzt');
        }), tip('replace'))));
  };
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
  root.append(h('section', {}, h('h2', {}, 'Wiederherstellen ', tip('restore')),
    button('Andere .ptdb-Datei prüfen …', () => run(async () => show(await pt['previewFile']!()))), preview,
    h('p', { className: 'muted' }, 'Aufbewahrung: heute und vier Tage davor ', tip('retention')),
    points.length ? table(['Datum', 'Projekt', 'Revision', 'Speicherort', 'Zustand', 'Aktion'], points.map((p: any) => [
      date(p.createdAt), p.projectName + (p.deleted ? ' (gelöscht)' : p.archived ? ' (archiviert)' : ''), p.revision, p.locations.map(shortRoot).join(' · '),
      h('span', {}, p.valid ? 'gültig' : 'beschädigt', p.reserve ? ' ' : '', p.reserve ? pill('Sicherheitsreserve, bleibt erhalten') : ''),
      button('Prüfen', () => run(async () => show(await pt['previewBackup']!(p.uuid, p.createdAt, p.root))), { disabled: !p.valid, 'aria-label': 'Sicherung ' + p.projectName + ' vom ' + date(p.createdAt) + ' prüfen' }),
    ]), 'Sicherungsstände') : h('p', {}, 'Noch keine Sicherungen.')));

  const gone = [...new Map<string, string>(points.filter((p: any) => p.deleted).map((p: any) => [p.uuid, p.projectName])).entries()];
  if (gone.length) {
    const former = h('input', { type: 'checkbox' });
    root.append(h('section', { id: 'deleted' }, h('h2', {}, 'Gelöschte Projekte ', tip('purge')),
      h('label', { className: 'check' }, former, 'Auch in früheren Sicherungsordnern löschen'),
      ...gone.map(([uuid, name]) => h('div', { className: 'toolbar' }, h('span', {}, name),
        button('Endgültig löschen …', () => {
          if (!confirm(`Sicherungen von „${name}“ unwiderruflich löschen?\n\nDatenschutz: Vollbackups (bis zur Rotation), manuelle Exporte, weitergegebene Dateien und Versionen in OneDrive bleiben bestehen und sind gesondert zu löschen.`)) return;
          return run(async () => {
            const result = await pt['purgeDeleted']!(uuid, former.checked);
            await state.render();
            const notes = [result.left ? `${result.left} veränderte oder fremde Dateien wurden nicht gelöscht.` : '', result.formerKept ? 'In früheren Sicherungsordnern liegen noch Stände.' : ''].filter(Boolean);
            if (notes.length) throw Error(notes.join(' '));
          }, '✓ Sicherungen gelöscht');
        }, { 'aria-label': 'Sicherungen von ' + name + ' endgültig löschen' })))));
  }

  const { fullBackupError } = await pt['overview']!();
  root.append(h('section', {}, h('h2', {}, 'Vollbackups'), fullBackupError ? h('p', { className: 'error' }, fullBackupError) : '', full.length ? table(['Datum', 'Speicherort', 'Zustand', 'Aktion'], full.map((f: any) => [date(f.createdAt), shortRoot(f.root), f.valid ? 'gültig' : 'beschädigt',
    h('div', { className: 'toolbar' },
      button('Fehlende Projekte wiederherstellen', () => run(async () => {
        const count = await pt['restoreMissing']!(f.createdAt, f.root);
        await state.render();
        return count;
      }, '✓ Wiederherstellung ausgeführt'), { disabled: !f.valid }),
      button('Einstellungen wiederherstellen', () => run(async () => {
        if (!confirm('Darstellung und Sicherungsordner aus diesem Vollbackup übernehmen?')) return;
        const skipped: string[] = await pt['restoreSettings']!(f.createdAt, f.root);
        applyAppearance(await pt['settings']!());
        await state.render();
        if (skipped.length) throw Error(skipped.join('\n'));
      }, '✓ Einstellungen übernommen'), { disabled: !f.valid }))]), 'Vollbackups') : h('p', {}, 'Noch kein Vollbackup.')));
  if (open) {
    const list: any[] = (await pt['history']!(open.uuid)).slice().reverse();
    root.append(h('section', { id: 'history' }, h('h2', {}, 'Änderungshistorie ', tip('history')),
      list.length ? table(['Revision', 'Zeitpunkt', 'Ereignis', 'Objekt', 'Feld', 'Vorher', 'Nachher'], list.slice(0, 100).map((e) => [String(e.revision), date(e.at), e.event, e.object, e.field, e.before || '–', e.after || '–']), 'Änderungshistorie')
        : h('p', { className: 'muted' }, 'Noch keine Änderungen aufgezeichnet.'),
      list.length > 100 ? h('p', { className: 'muted' }, `Angezeigt werden die letzten 100 von ${list.length} Einträgen; die ganze Historie steht im Blatt „Historie“ der Master-Excel-Datei.`) : ''));
  }
}

export async function settingsView(root: HTMLElement) {
  const s = await pt['settings']!();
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
      h('p', { className: 'muted' }, 'Sicherungen entstehen nur bei laufender App: spätestens 60 Sekunden nach Änderungen, beim Projektwechsel, beim Beenden und als Tagesstand (heute und vier Tage davor). Frühere Ordner bleiben unter „Sicherungen“ sichtbar.')),
    h('section', { id: 'master-export' }, h('h2', {}, 'Automatische Master-Excel-Datei ', tip('masterexcel')), h('p', {}, s.masterRoot ?? 'Nicht eingerichtet'),
      h('div', { className: 'toolbar' }, button('Master-Ordner wählen …', () => act(() => pt['chooseMasterRoot']!())), button('Master-Export beenden', () => act(() => pt['clearMasterRoot']!()), { disabled: !s.masterRoot }),
        button('Alle Master-Dateien jetzt aktualisieren', () => act(() => pt['exportMasterNow']!()), { disabled: !s.masterRoot })),
      field('Excel-Version der erzeugten Dateien', select([['kompatibel', 'Alle Excel-Versionen (Regex nur als Hinweis)'], ['excel365', 'Microsoft 365 / Excel 2024 (Regex-Prüfung in der Zelle)']], s.excelProfile, { 'aria-label': 'Excel-Version der erzeugten Dateien', onchange: (e: Event) => void act(() => pt['setExcelProfile']!((e.target as HTMLSelectElement).value)) })),
      h('p', { className: 'muted' }, 'Je Projekt entsteht eine vollständige Excel-Datei mit gleichbleibendem Namen, die ohne ProzessTracking lesbar und wiederherstellbar ist. Sie wird kurz nach bestätigten Änderungen geschrieben, vorher geprüft und erst dann an die Stelle der alten gesetzt. Ist die Datei in Excel geöffnet, wird mehrfach versucht; gelingt es nicht, steht beim Projekt „Excel-Stand nicht aktuell“. Der Ordner darf nicht das Datenverzeichnis der App sein. Ob ein Cloud-Dienst synchronisiert hat, kann die App nicht prüfen. Dateien sind unverschlüsselt.')),
    h('section', {}, h('h2', {}, 'Zusätzlicher Zielordner (z. B. OneDrive) ', tip('mirror')), h('p', {}, s.mirrorRoot ?? 'Nicht eingerichtet'),
      h('div', { className: 'toolbar' }, button('Ordner wählen …', () => act(() => pt['chooseMirrorRoot']!())), button('Nicht mehr verwenden', () => act(() => pt['clearMirrorRoot']!()), { disabled: !s.mirrorRoot })),
      h('p', { className: 'muted' }, 'Je Projekt gleichbleibende Dateinamen. Ob OneDrive synchronisiert hat, kann die App nicht prüfen. Dateien sind unverschlüsselt; die Versionsaufbewahrung bestimmt Ihre Organisation.')));
}
