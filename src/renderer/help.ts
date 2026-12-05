// In-app help: tooltips, the help view and the guided introduction.
import { openProject, pt, run, state } from './context.js';
import { button, field, h } from './dom.js';
import { CHAPTERS, FAQ, QUICKSTART, TIPS, TOUR, TOUR_PROJECT, type Chapter, type TipKey } from './help-content.js';

export const HELP_VIEW = 7;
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

let open: { key: TipKey; button: HTMLElement; box: HTMLElement; pinned: boolean } | null = null;
export function closeTip() {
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

function showTip(key: TipKey, origin: HTMLElement, pinned: boolean) {
  if (open?.key === key && open.button === origin) { open.pinned ||= pinned; return; }
  closeTip();
  const [title, text, target] = TIPS[key];
  const box = h('div', { className: 'tip-box', role: 'note', 'data-tip': key }, h('strong', {}, title), h('p', {}, text),
    h('div', { className: 'toolbar' }, button('Mehr erfahren', () => openHelp(target)), button('Schließen', () => { closeTip(); origin.focus(); })));
  // Right after the button, so that Tab reaches "Mehr erfahren" next.
  origin.after(box);
  origin.setAttribute('aria-expanded', 'true');
  open = { key, button: origin, box, pinned };
}

/** A small "?" that explains a term on click, Enter or hover. */
export function tip(key: TipKey): HTMLElement {
  const mark = h('button', { type: 'button', className: 'tip', 'aria-expanded': 'false', 'data-tipfor': key },
    h('span', { 'aria-hidden': 'true' }, '?'), h('span', { className: 'sr' }, 'Erklärung: ' + TIPS[key][0]));
  mark.onclick = () => (open?.button === mark && open.pinned ? closeTip() : showTip(key, mark, true));
  const wrap = h('span', { className: 'tip-wrap' }, mark);
  mark.onmouseenter = () => showTip(key, mark, false);
  wrap.onmouseleave = () => { if (open?.button === mark && !open.pinned) closeTip(); };
  return wrap;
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
  step = -1;
  document.getElementById('tour')!.replaceChildren();
}

async function goTo(next: number) {
  step = next;
  const s = TOUR[step]!;
  state.view = s.view;
  await state.render();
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
