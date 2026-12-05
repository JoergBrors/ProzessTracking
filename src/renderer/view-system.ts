import { pt, run, state } from './context.js';
import { button, field, h, select, table } from './dom.js';

const date = (iso: string) => new Date(iso).toLocaleString('de-DE');
const PRIVACY = 'Die Datei kann personenbezogene Daten enthalten und ist nicht verschlüsselt. Exportieren?';

export function applyAppearance(settings: { theme: string; fontScale: number }) {
  document.documentElement.dataset['theme'] = settings.theme;
  document.documentElement.dataset['scale'] = String(settings.fontScale);
}

export async function backupsView(root: HTMLElement) {
  const { points, full } = await pt['restorePoints']!();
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
        }))));
  };
  const open = state.open;
  const exportAs = (format: string) => run(async () => {
    if (!confirm(PRIVACY)) return;
    if (!(await pt['exportProject']!(open!.uuid, format))) throw Error('Export abgebrochen.');
  }, '✓ Exportiert');
  if (open) {
    root.append(h('section', {}, h('h2', {}, 'Projekt sichern und teilen: ' + open.name), h('div', { className: 'toolbar' },
      button('Jetzt sichern', () => run(async () => { await pt['backupNow']!(open.uuid); await state.render(); }, '✓ Sicherung erstellt'), { className: 'primary' }),
      button('Teilen als .ptdb …', () => exportAs('ptdb')), button('Excel exportieren …', () => exportAs('xlsx')))));
  }
  root.append(h('section', {}, h('h2', {}, 'Wiederherstellen'),
    button('Andere .ptdb-Datei prüfen …', () => run(async () => show(await pt['previewFile']!()))), preview,
    points.length ? table(['Datum', 'Projekt', 'Revision', 'Zustand', 'Aktion'], points.map((p: any) => [
      date(p.createdAt), p.projectName + (p.deleted ? ' (gelöscht)' : ''), p.revision, p.valid ? 'gültig' : 'beschädigt',
      button('Prüfen', () => run(async () => show(await pt['previewBackup']!(p.uuid, p.createdAt))), { disabled: !p.valid, 'aria-label': 'Sicherung ' + p.projectName + ' vom ' + date(p.createdAt) + ' prüfen' }),
    ]), 'Sicherungsstände') : h('p', {}, 'Noch keine Sicherungen.')));
  const { fullBackupError } = await pt['overview']!();
  root.append(h('section', {}, h('h2', {}, 'Vollbackups'), fullBackupError ? h('p', { className: 'error' }, fullBackupError) : '', full.length ? table(['Datum', 'Zustand', 'Aktion'], full.map((f: any) => [date(f.createdAt), f.valid ? 'gültig' : 'beschädigt',
    button('Fehlende Projekte wiederherstellen', () => run(async () => {
      const count = await pt['restoreMissing']!(f.createdAt);
      await state.render();
      return count;
    }, '✓ Wiederherstellung ausgeführt'), { disabled: !f.valid }),
    button('Einstellungen wiederherstellen', () => run(async () => {
      if (!confirm('Darstellung und Sicherungsordner aus diesem Vollbackup übernehmen?')) return;
      const skipped: string[] = await pt['restoreSettings']!(f.createdAt);
      applyAppearance(await pt['settings']!());
      await state.render();
      if (skipped.length) throw Error(skipped.join('\n'));
    }, '✓ Einstellungen übernommen'), { disabled: !f.valid })]), 'Vollbackups') : h('p', {}, 'Noch kein Vollbackup.')));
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
  root.append(h('section', {}, h('h2', {}, 'Darstellung'), h('div', { className: 'toolbar' }, field('Farbschema', theme), field('Schriftgröße', scale))),
    h('section', {}, h('h2', {}, 'Lokaler Sicherungsordner'), h('p', {}, s.backupRoot),
      button('Ordner wählen …', () => act(() => pt['chooseBackupRoot']!())),
      h('p', { className: 'muted' }, 'Sicherungen entstehen nur bei laufender App: spätestens 60 Sekunden nach Änderungen, beim Projektwechsel, beim Beenden und als Tagesstand (heute und vier Tage davor).')),
    h('section', {}, h('h2', {}, 'Zusätzlicher Zielordner (z. B. OneDrive)'), h('p', {}, s.mirrorRoot ?? 'Nicht eingerichtet'),
      h('div', { className: 'toolbar' }, button('Ordner wählen …', () => act(() => pt['chooseMirrorRoot']!())), button('Nicht mehr verwenden', () => act(() => pt['clearMirrorRoot']!()), { disabled: !s.mirrorRoot })),
      h('p', { className: 'muted' }, 'Je Projekt gleichbleibende Dateinamen. Ob OneDrive synchronisiert hat, kann die App nicht prüfen. Dateien sind unverschlüsselt; die Versionsaufbewahrung bestimmt Ihre Organisation.')));
}
