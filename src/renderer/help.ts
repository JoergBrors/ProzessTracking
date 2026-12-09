// In-app help: tooltips, the help view and the guided introduction.
import { fieldGuide } from '../domain/guide.js';
import { viewIndex } from '../domain/views.js';
import { showAllForTour } from './simple.js';
import type { ProjectData } from '../domain/model.js';
import { openProject, pt, run, state } from './context.js';
import { button, field, h } from './dom.js';
import { CHAPTERS, FAQ, QUICKSTART, TIPS, TOUR, TOUR_PROJECT, type Chapter, type TipKey } from './help-content.js';

export const HELP_VIEW = viewIndex('help');
let chapter = 'start';
let query = '';

export async function openHelp(id: string) {
  chapter = id;
  query = '';
  closeTip();
  state.view = HELP_VIEW;
  await state.render();
  document.getElementById('chapter-title')?.focus();
}

// --- tooltips ---------------------------------------------------------------

let open: { key: string; button: HTMLElement; box: HTMLElement; pinned: boolean } | null = null;
let timer: ReturnType<typeof setTimeout> | undefined;
export function closeTip() {
  clearTimeout(timer);
  open?.box.remove();
  open?.button.setAttribute('aria-expanded', 'false');
  open = null;
}
document.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape' || !open) return;
  const origin = open.button;
  closeTip();
  origin.focus();
});

interface Tip { key: string; title: string; body: Node[]; chapter: string | null }

function showTip(t: Tip, origin: HTMLElement, pinned: boolean) {
  if (open?.key === t.key && open.button === origin) { clearTimeout(timer); open.pinned ||= pinned; return; }
  closeTip();
  // On the half of the window away from the button, so that the box never covers what opened it.
  const lower = origin.getBoundingClientRect().top > window.innerHeight / 2;
  const box = h('div', { className: 'tip-box' + (lower ? ' above' : ''), role: 'note' }, h('strong', {}, t.title), ...t.body,
    h('div', { className: 'toolbar' }, t.chapter ? button('Mehr erfahren', () => openHelp(t.chapter!)) : null, button('Schließen', () => { closeTip(); origin.focus(); })));
  // Right after the button, so that Tab reaches "Mehr erfahren" next.
  origin.after(box);
  origin.setAttribute('aria-expanded', 'true');
  open = { key: t.key, button: origin, box, pinned };
}

/** A small button that explains something on click, Enter or hover. */
function marker(sign: string, className: string, label: string, content: () => Tip): HTMLElement {
  const mark = h('button', { type: 'button', className, 'aria-expanded': 'false' },
    h('span', { 'aria-hidden': 'true' }, sign), h('span', { className: 'sr' }, label));
  mark.onclick = () => (open?.button === mark && open.pinned ? closeTip() : showTip(content(), mark, true));
  const wrap = h('span', { className: 'tip-wrap' }, mark);
  // Delays: passing over does not open it, and the pointer can travel into the box.
  wrap.onmouseenter = () => {
    clearTimeout(timer);
    if (open?.button !== mark) timer = setTimeout(() => { if (!open?.pinned) showTip(content(), mark, false); }, 250);
  };
  wrap.onmouseleave = () => {
    clearTimeout(timer);
    if (open?.button === mark && !open.pinned) timer = setTimeout(closeTip, 300);
  };
  return wrap;
}

export function tip(key: TipKey): HTMLElement {
  const [title, text, chapter] = TIPS[key];
  return marker('?', 'tip', 'Erklärung: ' + title, () => ({ key, title, body: [h('p', {}, text)], chapter }));
}

/** The project's own explanation of a field, together with what follows from its type and rules. */
export function fieldTip(data: ProjectData, col: number): HTMLElement | null {
  const g = fieldGuide(data, col);
  if (!g.own && !g.meanings && !g.requirements.length) return null;
  return marker('i', 'tip field-tip', 'Projekterklärung: ' + g.name, () => ({
    key: 'field-' + col, title: g.name, chapter: 'projecthelp',
    body: [
      g.own ? h('p', { className: 'pre' }, g.own) : null,
      g.meanings ? h('p', { className: 'pre' }, g.meanings) : null,
      h('p', { className: 'muted' }, g.type + ' · ' + g.input),
      g.requirements.length ? h('div', {}, h('em', {}, 'Voraussetzungen'), h('ul', {}, ...g.requirements.map((r) => h('li', {}, r)))) : null,
    ].filter(Boolean) as Node[],
  }));
}

/** A labelled control with its explanation beside it (outside the label, to keep the control's name short). */
export const tipped = (label: string, control: HTMLElement, key: TipKey) => h('div', { className: 'tipped' }, field(label, control), tip(key));

// --- help view --------------------------------------------------------------

const list = (items: string[], tag: 'ol' | 'ul' = 'ol') => h(tag, {}, ...items.map((s) => h('li', {}, s)));

function article(c: Chapter) {
  return h('article', {},
    h('h2', { id: 'chapter-title', tabIndex: -1 }, c.title),
    h('h3', {}, 'Ziel'), h('p', {}, c.goal),
    h('h3', {}, 'Voraussetzungen'), h('p', {}, c.requirements),
    h('h3', {}, 'Schritt für Schritt'), list(c.steps),
    ...c.shots.map((s) => h('figure', {}, h('img', { src: 'help/' + s.file, alt: s.alt }), h('figcaption', {}, s.caption, list(s.marks)))),
    h('h3', {}, 'Beispiel aus dem NE4-Ausbau'), h('p', {}, c.example),
    h('h3', {}, 'Erwartetes Ergebnis'), h('p', {}, c.result),
    h('h3', {}, 'Typische Fehler'), h('dl', {}, ...c.errors.flatMap(([problem, remedy]) => [h('dt', {}, problem), h('dd', {}, remedy)])));
}

const extras = {
  quickstart: ['Schnellstart', () => h('article', {}, h('h2', { id: 'chapter-title', tabIndex: -1 }, 'Schnellstart'), list(QUICKSTART))] as const,
  faq: ['Häufige Fragen', () => h('article', {}, h('h2', { id: 'chapter-title', tabIndex: -1 }, 'Häufige Fragen'), h('dl', {}, ...FAQ.flatMap(([q, a]) => [h('dt', {}, q), h('dd', {}, a)])))] as const,
};
const searchable = [
  ...CHAPTERS.map((c) => ({ id: c.id, title: c.title, text: JSON.stringify(c) })),
  { id: 'quickstart', title: extras.quickstart[0], text: QUICKSTART.join(' ') },
  { id: 'faq', title: extras.faq[0], text: JSON.stringify(FAQ) },
];

export function helpView(root: HTMLElement) {
  const search = h('input', { type: 'search', id: 'help-search', value: query });
  const index = h('ul', { className: 'chapters' }), body = h('div', { className: 'article' }), count = h('p', { role: 'status', className: 'muted' });
  const draw = () => {
    query = search.value;
    const words = query.toLocaleLowerCase('de-DE').split(/\s+/).filter(Boolean);
    const hits = searchable.filter((e) => words.every((w) => (e.title + ' ' + e.text).toLocaleLowerCase('de-DE').includes(w)));
    if (words.length && hits.length && !hits.some((e) => e.id === chapter)) chapter = hits[0]!.id;
    count.textContent = words.length ? hits.length + ' Kapitel gefunden' : '';
    index.replaceChildren(...hits.map((e) => h('li', {}, button(e.title, () => { chapter = e.id; draw(); document.getElementById('chapter-title')?.focus(); },
      { 'aria-current': e.id === chapter ? 'true' : 'false' }))));
    const found = CHAPTERS.find((c) => c.id === chapter);
    body.replaceChildren(hits.length ? (found ? article(found) : extras[chapter as keyof typeof extras][1]()) : h('p', {}, 'Nichts gefunden. Versuchen Sie ein anderes Stichwort.'));
  };
  search.oninput = draw;
  root.append(h('section', {}, h('div', { className: 'toolbar' }, field('Hilfe durchsuchen', search), button('Einführung starten', () => startTour())), count),
    h('div', { className: 'help' }, h('nav', { 'aria-label': 'Kapitel' }, index), h('section', {}, body)));
  draw();
}

// --- guided introduction ----------------------------------------------------

let step = -1;
export async function startTour() {
  await run(async () => {
    const { projects } = await pt['overview']!();
    // Only the marked tour project is ever reset; everything else stays untouched.
    const existing = projects.find((p: any) => p.demo && p.name === TOUR_PROJECT && !p.archivedAt);
    let uuid: string;
    if (existing) { uuid = existing.uuid; await pt['resetExample']!(uuid); await pt['rename']!(uuid, TOUR_PROJECT); }
    else { uuid = await pt['createExample']!('a'); await pt['rename']!(uuid, TOUR_PROJECT); }
    await openProject(uuid);
  });
  await goTo(0);
}

export function endTour() {
  showAllForTour(false);
  void state.render();
  step = -1;
  document.getElementById('tour')!.replaceChildren();
}

async function goTo(next: number) {
  showAllForTour(true);
  // Steps on the same view keep it as it is: the import panel opened in one step is needed in the next.
  const same = step >= 0 && next >= 0 && TOUR[step]?.view === TOUR[next]!.view && state.view === TOUR[next]!.view;
  step = next;
  const s = TOUR[step]!;
  state.view = s.view;
  if (!same) await state.render();
  const last = step === TOUR.length - 1;
  document.getElementById('tour')!.replaceChildren(h('section', { 'aria-label': 'Einführung' },
    h('h2', { id: 'tour-title', tabIndex: -1 }, `Einführung ${step + 1} von ${TOUR.length}: ${s.title}`), h('p', {}, s.text),
    h('div', { className: 'toolbar' },
      button('Zurück', () => goTo(step - 1), { disabled: step === 0 }),
      button(last ? 'Einführung beenden' : 'Weiter', () => (last ? endTour() : goTo(step + 1)), { className: 'primary' }),
      button('Schritt überspringen', () => (last ? endTour() : goTo(step + 1))),
      button('Anleitung lesen', () => openHelp(s.chapter)),
      button('Einführung abbrechen', () => endTour()))));
  document.getElementById('tour-title')!.focus();
}
