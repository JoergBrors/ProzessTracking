// Delete objects (with the effects shown first) and the trash of the project.
import { pt, reload, run, state, status } from './context.js';
import { button, h, table } from './dom.js';

const few = (list: string[], n = 8) => list.slice(0, n).join('; ') + (list.length > n ? ` … und ${list.length - n} weitere` : '');

/** Shows what deleting would touch and asks for confirmation. `done` runs after the objects are gone. */
export function deletePanel(root: HTMLElement, ids: string[], done: () => void) {
  const open = state.open!;
  void run(async () => {
    const x = await pt['previewDelete']!(open.uuid, ids);
    const named = (o: { id: string; label: string }) => (o.label && o.label !== o.id ? `${o.id} ${o.label}` : o.id);
    const all = x.objects.length === x.total;
    const effects: string[] = [
      ...(x.dependents.length ? [`Diese Objekte bleiben erhalten, verlieren aber eine Abhängigkeit: ${few(x.dependents.map((d: any) => `${named(d)} (zu ${d.loses.join(', ')})`))}`] : []),
      ...(x.references.length ? [`Andere Objekte nennen gelöschte Objekt-IDs in Feldern (die Werte bleiben stehen): ${few(x.references.map((r: any) => `${r.id} ${r.field}: ${r.value}`))}`] : []),
      ...(x.delegations.length ? [`Offene Delegationen: ${few(x.delegations.map((d: any) => `${d.recipient || d.id} (${few(d.objects, 5)})`), 5)}. Rückgaben zu gelöschten Objekten werden abgewiesen.`] : []),
      ...([[x.links, 'Abhängigkeiten zwischen Objekten'], [x.blocks, 'Zuordnungen zu Themenblöcken'], [x.sprints, 'Sprint-Zuordnungen'], [x.assignments, 'Ressourcen-Zuordnungen'],
        [x.budget, 'Verweise aus Budgetpositionen (die Positionen bleiben)'], [x.milestones, 'Meilensteine mit diesen Objekten'], [x.actuals, 'erfasste Ist-Termine'], [x.baselines, 'Baselines mit diesen Objekten']] as [number, string][])
        .filter(([n]) => n).map(([n, text]) => `${n} ${text}`),
    ];
    root.replaceChildren(h('section', { 'aria-label': 'Objekte löschen' },
      h('h2', { id: 'delete-title', tabIndex: -1 }, all ? `Alle ${x.total} Objekte löschen` : `${x.objects.length} von ${x.total} Objekt(en) löschen`),
      h('p', {}, few(x.objects.map(named))),
      effects.length ? h('ul', {}, ...effects.map((e) => h('li', {}, e))) : h('p', {}, 'Keine Abhängigkeiten, Verweise oder offenen Delegationen.'),
      h('p', { className: 'muted' }, 'Die Objekte kommen in den Papierkorb des Projekts und lassen sich dort wiederherstellen. Prozess, Felddefinitionen und Einstellungen bleiben erhalten. Vorher entsteht eine Sicherung.'),
      h('div', { className: 'toolbar' },
        button('In den Papierkorb verschieben', () => run(async () => {
          const result = await pt['deleteObjects']!(open.uuid, x.revision, ids);
          done();
          await reload();
          status(`✓ ${result.deleted} Objekt(e) in den Papierkorb verschoben`);
        }), { className: 'primary' }),
        button('Abbrechen', () => root.replaceChildren()))));
    document.getElementById('delete-title')!.focus();
  });
}

/** The trash: restore one or several objects, or delete them for good. */
export function trashPanel(root: HTMLElement) {
  const open = state.open!;
  void run(async () => {
    const entries = await pt['listTrash']!(open.uuid);
    const boxes = entries.map((e: any) => h('input', { type: 'checkbox', 'aria-label': e.id + ' im Papierkorb auswählen', onchange: () => count() }));
    const chosen = () => entries.filter((_: any, i: number) => boxes[i].checked).map((e: any) => e.uuid);
    const act = (method: 'restoreObjects' | 'purgeObjects', uuids: string[]) => run(async () => {
      if (!uuids.length) throw Error('Bitte mindestens ein Objekt aus dem Papierkorb auswählen.');
      if (method === 'purgeObjects' && !confirm(`${uuids.length} Objekt(e) endgültig löschen? Sie lassen sich danach nicht mehr aus dem Papierkorb holen. Früher erstellte Sicherungen enthalten sie noch.`)) return;
      const result = await pt[method]!(open.uuid, open.revision, uuids);
      await reload();
      status(method === 'restoreObjects' ? `✓ ${result.restored} Objekt(e) wiederhergestellt` : `✓ ${result.purged} Objekt(e) endgültig gelöscht`);
      if (result.notes?.length) alert(result.notes.join('\n'));
    });
    const info = h('p', { role: 'status' });
    const count = () => { info.textContent = `${chosen().length} von ${entries.length} ausgewählt`; };
    count();
    root.replaceChildren(h('section', { 'aria-label': 'Papierkorb' },
      h('h2', { id: 'trash-title', tabIndex: -1 }, 'Papierkorb'),
      entries.length ? h('div', {}, info,
        table(['Wahl', 'Objekt-ID', 'Name', 'Gelöscht am', 'Aktion'], entries.map((e: any, i: number) => [boxes[i], e.id, e.label || '–', new Date(e.at).toLocaleString('de-DE'),
          button('Wiederherstellen', () => act('restoreObjects', [e.uuid]), { 'aria-label': e.id + ' wiederherstellen' })]), 'Gelöschte Objekte'),
        h('div', { className: 'toolbar' },
          button('Alle auswählen', () => { for (const b of boxes) b.checked = true; count(); }),
          button('Ausgewählte wiederherstellen', () => act('restoreObjects', chosen())),
          button('Ausgewählte endgültig löschen …', () => act('purgeObjects', chosen()))))
        : h('p', {}, 'Der Papierkorb ist leer.'),
      button('Schließen', () => root.replaceChildren())));
    document.getElementById('trash-title')!.focus();
  });
}
