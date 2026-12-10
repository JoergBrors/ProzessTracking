// Choose which fields a delegate sees and fills in, then save the workbook.
import { overlapping } from '../domain/v2/delegations.js';
import { META_SHEET, NEW_OBJECT, parseReturned } from '../domain/delegation.js';
import { viewIndex } from '../domain/views.js';
import { fieldGuide } from '../domain/guide.js';
import { showError, pt, reload, run, state, status } from './context.js';
import { button, field, h, select, table } from './dom.js';
import { saveMgmt } from './view-mgmt.js';
import { editExplanations } from './view-template.js';
import { openWorkbook } from './xlsx-read.js';

export function delegationPanel(root: HTMLElement, rows: number[]) {
  const open = state.open!, { data } = open;
  const choices = data.headers.map((name, col) => {
    // a delegation only for new objects also needs the name field filled in
    const isStep = data.steps.some((t) => t.col === col) || (!rows.length && col === data.label);
    const mode = col === data.id
      ? select([['read', 'Nur lesen']], 'read', { disabled: true })
      : select([['write', 'Ausfüllen'], ['read', 'Nur lesen'], ['omit', 'Nicht mitgeben']], isStep ? 'write' : 'read');
    return { mode, control: field(name + ' (' + fieldGuide(data, col).type + ')', mode) };
  });
  const counterId = data.defs?.fields.find((f) => f.col === data.id)?.counter;
  const reserveCount = h('input', { type: 'number', min: '0', max: '500', value: '0' });
  const reserveName = h('input', { type: 'text', maxLength: 80, value: '' });
  // With a number range new objects get reserved numbers; otherwise the delegate enters the id in an empty row.
  const blankCount = h('input', { type: 'number', min: '0', max: '500', value: rows.length ? '0' : '10' });
  if (counterId && !rows.length) reserveCount.value = '10';
  const openEnd = h('input', { type: 'checkbox', checked: !rows.length });
  const reserve = counterId ? h('div', { className: 'grid' },
    field('Neue Objekte: Nummern reservieren (Anzahl, 0 = keine)', reserveCount), field('Name der Delegation (für die Reservierung)', reserveName))
    : h('div', { className: 'grid' }, field('Neue Objekte: vorbereitete leere Zeilen (Anzahl)', blankCount),
      h('div', {}, h('label', { className: 'check' }, openEnd, ' Beliebig viele weitere Zeilen zulassen')));
  const mgmt = data.rel?.mgmt;
  const profileName = h('input', { type: 'text', maxLength: 80 });
  const recipient = h('input', { type: 'text', maxLength: 200 }), description = h('input', { type: 'text', maxLength: 500 }), due = h('input', { type: 'date' });
  recipient.setAttribute('list', 'team-names');
  const teams = h('datalist', { id: 'team-names' }, ...(mgmt?.teams ?? []).map((t) => h('option', { value: t.name })));
  const profile = select([['', '– kein Profil –'], ...(mgmt?.profiles ?? []).map((x): [string, string] => [x.id, x.name])], '', { 'aria-label': 'Delegationsprofil anwenden' });
  profile.onchange = () => {
    const chosen = data.rel?.mgmt?.profiles?.find((x) => x.id === profile.value);
    if (!chosen) return;
    profileName.value = chosen.name;
    data.headers.forEach((name, col) => { const mode = chosen.modes[name]; if (mode && col !== data.id) choices[col]!.mode.value = mode; });
  };
  const meta = h('div', { className: 'grid' }, teams, field('Profil', profile), field('Empfänger', recipient), field('Auftrag (Kurzbeschreibung)', description), field('Rückgabe bis', due));
  root.replaceChildren(h('section', { 'aria-label': 'Delegation' },
    h('h2', { id: 'delegation-title', tabIndex: -1 }, rows.length ? rows.length + ' Objekt(e) delegieren' : 'Neue Objekte erfassen lassen'),
    h('p', {}, 'Es entsteht eine Excel-Datei mit Deckblatt (Erklärungen und Beispiel) und dem Blatt „Erfassung“. Nur Felder mit „Ausfüllen“ sind darin beschreibbar. Der Blattschutz verhindert Versehen, er ist kein Zugriffsschutz.'),
    h('p', {}, `Deckblatt: ${data.help?.fields.length ?? 0} von ${data.headers.length} Feldern haben einen eigenen Erklärtext${data.help?.intro ? ', eine Projektbeschreibung ist vorhanden' : ''}. `,
      button('Erklärungen für das Deckblatt bearbeiten …', editExplanations)),
    meta,
    h('div', { className: 'grid' }, ...choices.map((c) => c.control)),
    reserve,
    h('div', { className: 'toolbar' },
      button('Excel zum Delegieren speichern …', () => run(async () => {
        if (!confirm('Die Datei enthält die ausgewählten Daten unverschlüsselt und kann personenbezogene Angaben enthalten. Speichern?')) return;
        const clash = overlapping(data, rows.map((r) => data.rows[r]![data.id]!.trim()), data.headers.filter((_, c) => c !== data.id && choices[c]!.mode.value === 'write'));
        if (clash.length && !confirm('Diese Schreibbereiche sind bereits delegiert:\n' + clash.slice(0, 5).map((x) => `${x.recipient || x.id}: ${x.objects.slice(0, 5).join(', ')} – ${x.fields.join(', ')}`).join('\n')
          + '\nAbweichende Rückgaben erscheinen beim Einlesen als Konflikt. Trotzdem delegieren?')) return;
        if (!(await pt['exportDelegation']!(open.uuid, rows, choices.map((c) => c.mode.value), counterId ? (Number(reserveCount.value) > 0 ? { count: Number(reserveCount.value), delegation: reserveName.value } : undefined) : (Number(blankCount.value) > 0 || openEnd.checked ? { blank: Number(blankCount.value), open: openEnd.checked } : undefined), { recipient: recipient.value, description: description.value, due: due.value }))) throw Error('Export abgebrochen.');
        if (Number(reserveCount.value) > 0) await reload();
        status('✓ Delegationsdatei gespeichert');
        if (state.view === viewIndex('delegations')) await reload();
      }), { className: 'primary' }),
      field('Profilname', profileName),
      button('Feldauswahl als Profil speichern', () => run(async () => {
        const name = profileName.value.trim();
        if (!name) { profileName.focus(); throw Error('Bitte einen Profilnamen eintragen.'); }
        const modes = Object.fromEntries(data.headers.map((n, col) => [n, choices[col]!.mode.value])) as Record<string, 'omit' | 'read' | 'write'>;
        const profiles = data.rel?.mgmt?.profiles ?? [];
        // the same name overwrites that profile instead of adding a second one
        const former = profiles.find((x) => x.name === name);
        if (former && !confirm(`Das Profil „${name}“ gibt es schon. Überschreiben?`)) return;
        let n = 1; while (profiles.some((x) => x.id === 'P' + n)) n++;
        const next = { id: former?.id ?? 'P' + n, name, modes };
        await saveMgmt({ profiles: former ? profiles.map((x) => (x === former ? next : x)) : [...profiles, next] }, true);
        if (!former) profile.append(h('option', { value: next.id }, name));
        profile.value = next.id;
      }, '✓ Profil gespeichert')),
      button('Abbrechen', () => root.replaceChildren()))));
  document.getElementById('delegation-title')!.focus();
}

/** Reads a returned workbook, shows every difference and applies what is ticked. */
export function returnPanel(root: HTMLElement) {
  const open = state.open!;
  const file = h('input', { type: 'file', accept: '.xlsx' });
  const body = h('div');
  file.onchange = () => run(async () => {
    body.replaceChildren();
    const book = await openWorkbook(file.files![0]!);
    const sheet = (name: string) => {
      const index = book.sheets.indexOf(name);
      if (index < 0) throw Error('Das ist keine Delegationsdatei von ProzessTracking.');
      return book.read(index).records;
    };
    const returned = { ...parseReturned(sheet('Erfassung'), sheet(META_SHEET)), modified: new Date(file.files![0]!.lastModified).toISOString() };
    const changes = await pt['previewDelegation']!(open.uuid, returned);
    const boxes = changes.map((c: any) => h('input', { type: 'checkbox', checked: c.state === 'apply', disabled: c.state === 'rejected', 'aria-label': c.objectId + ' ' + c.column + ' übernehmen' }));
    const count = (s: string) => changes.filter((c: any) => c.state === s).length;
    const fresh = changes.filter((c: any) => c.column === NEW_OBJECT && c.state !== 'rejected').length;
    const duplicates = changes.filter((c: any) => /Dublette/.test(c.reason)).length;
    const label: Record<string, string> = { apply: 'übernehmbar', conflict: 'Konflikt', rejected: 'abgewiesen' };
    if (!changes.length) {
      body.replaceChildren(h('p', {}, 'Die Datei enthält keine Änderungen gegenüber dem Projekt.'));
      return;
    }
    body.replaceChildren(
      h('p', { role: 'status' }, `${count('apply')} übernehmbar, ${count('conflict')} Konflikte, ${count('rejected')} abgewiesen. Davon ${fresh} neue Objekte und ${duplicates} (mögliche) Dubletten. Konflikte sind nicht angehakt.`),
      table(['Übernehmen', 'Objekt', 'Feld', 'Jetzt im Projekt', 'Aus der Datei', 'Prüfung'], changes.map((c: any, i: number) => [boxes[i], c.objectId, c.column, c.before || '–', c.after || '–',
        label[c.state] + (c.reason ? ': ' + c.reason : '')]), 'Änderungen aus der Delegation'),
      button('Angehakte Änderungen übernehmen …', () => run(async () => {
        const accept = changes.filter((_: any, i: number) => boxes[i].checked).map((c: any) => c.key);
        if (!accept.length) throw Error('Keine Änderung angehakt.');
        if (!confirm(accept.length + ' Änderung(en) übernehmen? Der jetzige Stand wird vorher gesichert.')) return;
        const result = await pt['applyDelegation']!(open.uuid, returned, accept);
        root.replaceChildren();
        await reload();
        status('✓ ' + result.applied + ' Änderung(en) übernommen');
        if (result.rejected.length) showError(Error('Nicht übernommen: ' + result.rejected.map((c: any) => c.objectId + ' ' + c.column + ' (' + c.reason + ')').join(', ')));
      }), { className: 'primary' }));
  });
  root.replaceChildren(h('section', { 'aria-label': 'Delegation zurücklesen' },
    h('h2', {}, 'Ausgefüllte Delegationsdatei zurücklesen'), field('Delegationsdatei (.xlsx)', file), body,
    button('Schließen', () => root.replaceChildren())));
  file.focus();
}
