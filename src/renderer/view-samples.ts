// "Beispiele & Vorlagen": demos, practice data and templates, kept apart from the user's own projects.
import { pt, reload, run, state, status } from './context.js';
import { button, field, h, select } from './dom.js';
import { startTour, tip } from './help.js';
import { importPanel } from './view-import.js';
import { switchTo } from './view-projects.js';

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
        h('p', { className: 'muted' }, `${d.industry} Â· ${d.method} Â· ${d.objects} Objekte Â· erfundene Daten`), h('p', {}, d.summary),
        h('div', { className: 'toolbar' },
          button('Als Demo anlegen', () => run(async () => created(await pt['createExample']!(d.id))), { 'aria-label': 'Als Demo anlegen: ' + d.name }),
          button('Anleitung ein-/ausblenden', () => { guide.hidden = !guide.hidden; }, { 'aria-label': 'Anleitung ein- oder ausblenden: ' + d.name }),
          button('Beispieldateien speichern â€¦', () => run(async () => {
            const files: string[] = await pt['saveDemoFiles']!(d.id);
            if (files.length) status('âœ“ ' + files.length + ' Dateien gespeichert: ' + files.join(', '));
          }), { 'aria-label': 'Beispieldateien speichern: ' + d.name })), guide);
    }) : [h('p', { className: 'muted' }, 'Kein Demo passt zu diesem Filter.')]));
  };
  industry.onchange = draw; method.onchange = draw;
  draw();
  return h('section', { id: 'catalog' }, h('h2', {}, 'Demo-Katalog IT-Management ', tip('catalog')),
    h('p', { className: 'muted' }, 'ZwÃ¶lf realistische, aber erfundene Projekte. Jede Demo wird als eigenes Projekt angelegt, kann zurÃ¼ckgesetzt werden und berÃ¼hrt Ihre Projekte nicht.'),
    h('div', { className: 'toolbar' }, field('Branche', industry), field('Methode', method)), list);
}

export async function samplesView(root: HTMLElement) {
  const name = h('input', { type: 'text', maxLength: 120, value: '' });
  const created = async (uuid: string | null) => { if (uuid) await switchTo(uuid); };
  const importArea = h('div');
  root.append(
    h('p', { className: 'muted' }, 'Hier finden Sie erfundene Demos, Übungsdaten und Vorlagen. Ihre eigenen Projekte bleiben unter „Projekte“ unberührt.'),
    h('section', { 'aria-label': 'Üben mit erfundenen Daten' }, h('h2', {}, 'Üben mit erfundenen Daten'),
      h('div', { className: 'toolbar', id: 'demos' },
        button('Einführung starten', () => startTour()),
        button('NE4-Demo anlegen', () => run(async () => created(await pt['createDemo']!('NE4-Demo')))),
        button('Demo A anlegen', () => run(async () => created(await pt['createExample']!('a')))),
        button('Demo B anlegen', () => run(async () => created(await pt['createExample']!('b')))),
        button('Demo D anlegen', () => run(async () => created(await pt['createExample']!('d')))),
        button('Übungsimport (Demo C)', () => run(async () => {
          const bytes = await pt['practiceWorkbook']!();
          importPanel(importArea, () => 'Demo C – Übungsimport', created, new File([bytes], 'Musterarbeitsmappe.xlsx'));
        })),
        button('Musterarbeitsmappe speichern …', () => run(async () => { await pt['savePracticeWorkbook']!(); }))), importArea),
    await catalogSection(created),
    await templatesSection(name, created));
}

/** Templates: a new project from the structure of an existing one (no objects, delegations or number states). */
async function templatesSection(name: HTMLInputElement, created: (uuid: string | null) => Promise<void>) {
  const { projects } = await pt['overview']!();
  const own = projects.filter((p: any) => !p.demo && !p.archivedAt);
  const source = select(own.map((p: any): [string, string] => [p.uuid, p.name]), state.open && own.some((p: any) => p.uuid === state.open!.uuid) ? state.open.uuid : own[0]?.uuid ?? '', { 'aria-label': 'Projekt für die Vorlage' });
  return h('section', { id: 'templates', 'aria-label': 'Projektvorlagen' }, h('h2', {}, 'Projektvorlagen ', tip('templates')),
    h('p', { className: 'muted' }, 'Eine Vorlage übernimmt Felder, Listen, Regeln, Layout, Hilfetexte, Planungseinstellungen, Profile und Ressourcen, aber keine Objekte, Delegationen oder Nummernstände.'),
    own.length ? h('div', { className: 'toolbar' }, field('Projekt', source), field('Name der Vorlage', name), button('Projektvorlage anlegen', () => run(async () => {
      await pt['createTemplate']!(source.value, name.value);
      await reload();
      status('✓ Vorlage angelegt');
    }))) : h('p', { className: 'muted' }, 'Sie haben noch kein eigenes Projekt, aus dem eine Vorlage entstehen könnte.'));
}
