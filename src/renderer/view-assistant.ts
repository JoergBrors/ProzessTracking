// Assistant: set up one provider, then ask about projects. Writing needs the user's confirmation; conversations are stored by the service.
import { openProject, pt, run, state, status } from './context.js';
import { button, field, h, select, table } from './dom.js';
import { viewIndex } from '../domain/views.js';
import { ensureConsent, showPolicy } from './consent.js';
import { markdown } from './markdown.js';
import { returnPanel } from './view-delegate.js';
import { designPreview, dialogForm, type DesignPreview, type Dialog } from './view-design.js';
import { evalPanel } from './view-eval.js';
import { officeText } from './xlsx-read.js';

type Message = { role: string; content: string };
let messages: Message[] = [];
const tools: string[] = [];
let busy = false;
type Plan = { id: string } & (
  | { kind: 'design'; preview: DesignPreview; draft: Record<string, any>; revision: number; dialog: string; changes?: { kind: string; added: string[]; removed: string[] }[] }
  | { kind: 'manage'; project: string; name: string; text: string }
  | { kind: 'change'; project: string; name: string; lines: { object: string; field: string; before: string; after: string; ok: boolean; reason: string }[] }
  | { kind: 'extend'; project: string; name: string; lines: { kind: string; object: string; text: string }[] }
  | { kind: 'draft'; preview: { name: string; goal: string; tasks: { id: string; title: string; phase: string; days: string; after: string[]; resources: string[] }[]; risks: { risk: string; probability: string; impact: string; measure: string }[]; questions: string[]; assumptions: string[]; planning: { kind: string; object: string; text: string }[] } });
let plan: Plan | null = null;
let dialog: Dialog | null = null;
let chatId = '';
let unfinished = '';
let offered: { id: string; name: string; label: string } | null = null;
/** The project this conversation is about: the open one for a new conversation, the chosen one, or the one just taken over. */
let about: { uuid: string; name: string } | null = null;
/** The user has chosen the context; it no longer follows the open project. */
let chosen = false;
/** Lets the side panel follow the project that is opened beside it. */
export let followProject = () => {};
const used = { input: 0, output: 0, requests: 0, cached: 0 };
const reset = () => { messages = []; tools.length = 0; plan = null; dialog = null; about = null; chosen = false; offered = null; chatId = ''; unfinished = ''; Object.assign(used, { input: 0, output: 0, requests: 0, cached: 0 }); Object.assign(activity, { state: 'idle', steps: [] }); drawActivity(); };

// What the assistant is doing right now. Kept outside the view, so that a redraw does not lose it.
const activity = { state: 'idle' as 'idle' | 'work' | 'done' | 'wait' | 'fail', now: '', since: 0, seconds: 0, steps: [] as { at: number; text: string }[] };
let drawActivity = () => {};
const DOING: Record<string, string> = {
  project_list: 'liest die Projektliste', project_get: 'liest das Projekt', object_search: 'sucht Objekte', object_get: 'liest ein Objekt', blocked_summary: 'wertet Blockaden aus',
  project_analysis: 'wertet das Projekt aus', help_search: 'sucht in der Hilfe', file_offer: 'bereitet eine Datei vor', project_design: 'baut den Entwurf', project_draft: 'baut den Entwurf',
  draft_update: 'ändert den Entwurf', project_extend: 'plant Ergänzungen', change_propose: 'prüft Änderungen', project_manage: 'bereitet eine Aktion vor', requirements_ask: 'stellt Rückfragen zusammen',
};
const doing = (tool: string) => DOING[tool] ?? 'nutzt ' + tool;
const seconds = () => Math.round((Date.now() - activity.since) / 1000);
function note(text: string) { activity.now = text; activity.steps.push({ at: seconds(), text }); drawActivity(); }
function startActivity() { Object.assign(activity, { state: 'work', since: Date.now(), seconds: 0, steps: [] }); note('Frage wird gesendet'); }
function endActivity(state: 'done' | 'wait' | 'fail', text: string) { activity.seconds = seconds(); activity.state = state; note(text); }
setInterval(() => { if (activity.state === 'work') drawActivity(); }, 1000);

/** Carries the running conversation to the other window (side panel or own window). */
export function handOver(): boolean {
  if (busy) { status('Bitte warten, bis die Antwort da ist.'); return false; }
  localStorage.setItem('pt.ai.handoff', JSON.stringify({ chatId, about, chosen }));
  return true;
}
async function takeOver() {
  const raw = localStorage.getItem('pt.ai.handoff');
  if (!raw) return;
  localStorage.removeItem('pt.ai.handoff');
  const from = JSON.parse(raw) as { chatId: string; about: typeof about; chosen: boolean };
  reset();
  if (from.chatId) await load(from.chatId);
  about = from.about;
  chosen = from.chosen;
}
async function load(id: string) {
  const found = await pt['aiChat']!(id);
  chatId = id; unfinished = found.unfinished ?? ''; messages = found.messages; about = found.about; plan = found.plan; dialog = found.dialog; Object.assign(used, found.usage);
}

/** External MCP servers: add, sign in, check, remove. */
async function serverPanel() {
  const rows = h('div'), note = h('p', { className: 'muted', role: 'status' });
  const name = h('input', { type: 'text' }), url = h('input', { type: 'url', placeholder: 'https://…/mcp' }), token = h('input', { type: 'password', autocomplete: 'off' });
  type Server = { id: string; name: string; url: string; signedIn: boolean };
  const draw = (list: Server[]): void => rows.replaceChildren(...(list.length ? list.map((x) => h('div', { className: 'toolbar' },
    h('span', {}, h('strong', {}, x.name), ` ${x.url}${x.signedIn ? ' · Token gespeichert' : ''}`), h('span', { className: 'spacer' }),
    button('Prüfen', () => run(async () => {
      if (!(await ensureConsent({ server: x.id }))) return;
      note.textContent = 'Prüfen …';
      try {
        const r = await pt['aiServerCheck']!(x.id);
        note.textContent = `${x.name}: ohne Rückfrage ${r.usable.join(', ') || 'nichts'}${r.confirm.length ? ` · nur nach Ihrer Bestätigung ${r.confirm.join(', ')}` : ''}${r.blocked.length ? ` · gesperrt, weil als löschend gekennzeichnet: ${r.blocked.join(', ')}` : ''}`;
      } catch (e) { note.textContent = ''; throw e; }
    })),
    button('Anmelden', () => run(async () => {
      if (!(await ensureConsent({ server: x.id }))) return;
      note.textContent = 'Bitte im Browser anmelden …';
      try { draw(await pt['aiServerLogin']!(x.id)); } finally { note.textContent = ''; }
    }, '✓ Angemeldet')),
    button('Server entfernen', () => run(async () => draw(await pt['aiServerRemove']!(x.id)))))) : [h('p', { className: 'muted' }, 'Noch kein Server eingetragen.')]));
  const add = (input: object) => run(async () => { draw(await pt['aiServerAdd']!(input)); name.value = url.value = token.value = ''; }, '✓ Server eingetragen');
  draw(await pt['aiServers']!());
  return h('details', { className: 'group' }, h('summary', {}, 'Externe MCP-Server'),
    h('p', {}, 'Diese Dienste gehören nicht zu ProzessTracking. Genutzt werden sie nur bei der Antwortart „Externe MCP-Server fragen“, Werkzeuge mit der Kennzeichnung „nur lesen“ laufen direkt; jeder andere Aufruf wartet auf Ihre Bestätigung.'),
    rows, h('div', { className: 'two' }, field('Name des Servers', name), field('Adresse des Servers', url), field('Token (optional, statt Anmelden)', token)),
    h('div', { className: 'toolbar' }, button('Server hinzufügen', () => add({ name: name.value, url: url.value, token: token.value })),
      button('Microsoft Learn hinzufügen', () => add({ name: 'Microsoft Learn', url: 'https://learn.microsoft.com/api/mcp' }))), note);
}

/** `redraw` renders this view again; the side panel passes its own. `compact` is the chat alone, without any settings. */
export async function assistantView(root: HTMLElement, redraw: () => unknown = () => state.render(), compact = location.hash === '#assistant') {
  if (compact) await takeOver();
  const s = await pt['aiStatus']!();
  const kind = select([['foundry', 'Microsoft Foundry'], ['openai', 'OpenAI'], ['gemini', 'Google Gemini'], ['vertex', 'Google Vertex AI']], s.kind ?? 'foundry');
  const endpoint = h('input', { type: 'url', value: s.endpoint ?? '', placeholder: 'https://<name>.services.ai.azure.com/api/projects/<projekt>' });
  const type = select([['key', 'API-Schlüssel'], ['token', 'Entra-ID-Zugriffstoken (läuft ab)']], s.type ?? 'key');
  const project = h('input', { type: 'text', value: s.project ?? '' });
  const key = h('input', { type: 'password', autocomplete: 'off', placeholder: s.configured ? 'gespeichert' : '' });
  const model = h('input', { type: 'text', value: s.model ?? '' });
  model.setAttribute('list', 'ai-models');
  const models = h('datalist', { id: 'ai-models' });
  const agreed = h('p', { className: 'muted' });
  const revoke = button('Datenschutz-Einwilligung widerrufen / Revoke privacy consent', () => run(async () => { await pt['aiConsentRevoke']!(); await redraw(); }, '✓ Einwilligung widerrufen'));
  const drawConsent = async () => {
    const list: { name: string; at: string }[] = await pt['aiConsents']!();
    revoke.disabled = !list.length;
    revoke.title = list.length ? '' : 'Noch nichts zu widerrufen: Es liegt keine Einwilligung vor.';
    agreed.textContent = list.length ? 'Zugestimmt: ' + list.map((r) => `${r.name} am ${new Date(r.at).toLocaleDateString('de-DE')}`).join(' · ')
      : 'Noch keine Einwilligung. Vor der ersten Übertragung fragt die Anwendung danach.';
  };
  document.addEventListener('pt-consent', () => { if (agreed.isConnected) void drawConsent(); });
  await drawConsent();
  const result = h('p', { className: 'muted', role: 'status' });
  const strong = h('input', { type: 'text', value: s.strong ?? '' }), vision = h('input', { type: 'text', value: s.vision ?? '' });
  const cloud = h('input', { type: 'text', value: s.kind === 'vertex' ? s.project ?? '' : '' }), region = h('input', { type: 'text', value: s.region ?? '', placeholder: 'europe-west3' });
  const vertex = [field('Google-Cloud-Projekt-ID', cloud), field('Region', region)];
  const foundry = [field('Projekt-Endpunkt', endpoint), field('Art der Anmeldung', type)], openai = field('OpenAI-Projekt-ID (optional)', project);
  const show = () => { foundry.forEach((f) => { f.hidden = kind.value !== 'foundry'; }); openai.hidden = kind.value !== 'openai'; vertex.forEach((f) => { f.hidden = kind.value !== 'vertex'; }); };
  kind.onchange = show;
  show();
  const save = () => pt['aiSave']!({ kind: kind.value, endpoint: endpoint.value, type: type.value, project: kind.value === 'vertex' ? cloud.value : project.value, region: region.value, strong: strong.value, vision: vision.value, key: key.value, model: model.value });
  const setup = h('details', { className: 'group', open: !s.configured }, h('summary', {}, 'Anbieter einrichten'),
    h('p', {}, 'Beim Fragen werden Ihre Frage, der Gesprächsverlauf und die dafür gelesenen Projektdaten an den gewählten Anbieter übertragen. Dabei können Kosten entstehen.'),
    h('div', { className: 'two' }, field('Anbieter', kind), ...foundry, openai, ...vertex, field('Schlüssel', key), field('Modell oder Deployment', model), field('Modell für gründliche Antworten (optional)', strong), field('Modell für Bilder und PDF (optional)', vision)), models,
    agreed,
    h('div', { className: 'toolbar' }, button('Datenschutzerklärung anzeigen', showPolicy), revoke),
    h('div', { className: 'toolbar' },
      button('Speichern', () => run(async () => { await save(); await redraw(); }, '✓ Anbieter gespeichert'), { className: 'primary' }),
      button('Verbindung prüfen', () => run(async () => {
        result.textContent = 'Prüfen …';
        try {
          await save();
          if (!(await ensureConsent({}))) { result.textContent = ''; return; }
          let note: string;
          try {
            const list = await pt['aiModels']!();
            models.replaceChildren(...list.models.map((m: string) => h('option', { value: m })));
            note = !list.manual ? list.models.length + ' Modelle gefunden: ' + list.models.slice(0, 10).join(', ')
              : kind.value === 'foundry' && !endpoint.value.includes('/api/projects/') ? 'Deployments lassen sich nur mit dem Projekt-Endpunkt (…/api/projects/<projekt>) abfragen: bitte diesen oder den Namen eintragen.'
                : 'Die Modelle lassen sich nicht abfragen: bitte den Namen eintragen.';
          } catch (e) {
            // some services refuse the list but answer with the named model
            if (!model.value) throw e;
            note = 'Die Liste ist nicht abrufbar (' + (e as Error).message + ')';
          }
          const test = model.value ? await pt['aiTest']!() : null;
          result.textContent = note + (test ? ` · ${model.value} antwortet, Werkzeugaufrufe: ${test.tools ? 'ja' : 'nein (für den Assistenten ungeeignet)'}, Bilder: ${test.vision ? 'ja' : 'nein'}, strukturierte Ausgaben: ${test.structured ? 'ja' : 'nein'}` : '');
        } catch (e) { result.textContent = ''; throw e; }
      })),
      s.configured ? button('Zugang entfernen', () => run(async () => { await pt['aiForget']!(); reset(); await redraw(); }, '✓ Zugang entfernt')) : null),
    result);

  const log = h('div', { role: 'log', 'aria-label': 'Gespräch', className: 'chat-log' });
  log.tabIndex = 0;
  const bubble = (m: Message) => h('div', { className: m.role === 'user' ? 'bubble mine' : 'bubble' }, h('strong', { className: 'who' }, m.role === 'user' ? 'Sie' : 'Assistent'), m.role === 'user' ? h('p', { className: 'pre' }, m.content) : markdown(m.content),
    m.role === 'user' ? null : button('Antwort melden', () => run(async () => { await pt['aiReport']!(m.content); }, '✓ Meldung an support@brors.net im E-Mail-Programm vorbereitet. Gesendet wird sie erst von Ihnen.'), { className: 'report', title: 'Unangemessene KI-Antwort melden / Report inappropriate AI content' }));
  const down = () => requestAnimationFrame(() => { log.scrollTop = log.scrollHeight; });
  /** `asked`: the question that is on its way */
  const draw = (asked?: string) => {
    const shown = messages.filter((m) => (m.role === 'user' || m.role === 'assistant') && m.content);
    if (asked) shown.push({ role: 'user', content: asked });
    log.replaceChildren(...(shown.length ? shown.map(bubble) : [h('p', { className: 'muted chat-empty' }, 'Stellen Sie eine Frage zu Ihren Projekten. Bilder fügen Sie mit Strg+V oder Cmd+V ein.')]),
      tools.length ? h('p', { className: 'muted' }, 'Gelesen: ' + tools.join(', ')) : '');
    down();
  };
  const proposal = h('div');
  const projectChoice = h('select'), facts = h('p', { className: 'muted', role: 'status' });
  type Summary = { uuid: string; name: string; objects: number; progress: number; openSteps: number; blockedSteps: number; overdue: number };
  let projects: Summary[] = [];
  const contextCard = h('div', { className: 'card context' });
  const openAbout = button('Projekt öffnen', () => run(async () => { await openProject(about!.uuid); await state.render(); }));
  const drawContext = () => {
    const p = projects.find((x) => x.uuid === about?.uuid);
    projectChoice.replaceChildren(h('option', { value: '' }, 'Kein bestimmtes Projekt'), ...projects.map((x) => h('option', { value: x.uuid }, x.name)));
    projectChoice.value = p?.uuid ?? '';
    facts.textContent = p ? `${p.objects} Objekte · ${p.progress} % erledigt · ${p.openSteps} offene Schritte, davon ${p.blockedSteps} blockiert · ${p.overdue} überfällig`
      : 'Der Assistent kann alle Projekte lesen; nennen Sie in der Frage, welches Sie meinen.';
    openAbout.hidden = !p || location.hash === '#assistant';
  };
  const drawAbout = () => void run(async () => {
    projects = (await pt['overview']!()).projects;
    if (!chosen && !chatId && !messages.length) about = state.open ? { uuid: state.open.uuid, name: state.open.name } : null;
    drawContext();
  });
  projectChoice.onchange = () => { chosen = true; about = projects.find((x) => x.uuid === projectChoice.value) ?? null; drawContext(); };
  contextCard.append(h('div', { className: 'toolbar' }, field('Projekt im Gespräch', projectChoice), openAbout), facts);
  followProject = drawAbout;
  // prices are the user's own entry per model: providers do not report them with an answer
  const priceKey = 'pt.ai.price.' + (s.model ?? '');
  const stored = (() => { try { return JSON.parse(localStorage.getItem(priceKey) ?? '{}'); } catch { return {}; } })();
  const price = (value: unknown) => h('input', { type: 'number', min: '0', step: 'any', value: String(value ?? '') });
  const priceIn = price(stored.input), priceOut = price(stored.output);
  const figures = h('p', { role: 'status' });
  const drawUsage = () => {
    const n = (v: number) => v.toLocaleString('de-DE');
    const cost = priceIn.value && priceOut.value ? (used.input * Number(priceIn.value) + used.output * Number(priceOut.value)) / 1e6 : null;
    figures.textContent = `Dieses Gespräch: ${n(used.requests)} Anfragen an den Anbieter, ${n(used.input)} Eingabe- und ${n(used.output)} Ausgabe-Token. ` + (used.cached ? `Davon ${n(used.cached)} Eingabe-Token aus dem Zwischenspeicher des Anbieters, die meist günstiger sind (in der Schätzung zum vollen Preis). ` : '')
      + (cost === null ? 'Für Kosten bitte beide Preise eintragen.' : `Geschätzte Kosten: ${cost.toLocaleString('de-DE', { minimumFractionDigits: 2, maximumFractionDigits: 4 })}`);
  };
  priceIn.oninput = priceOut.oninput = () => { localStorage.setItem(priceKey, JSON.stringify({ input: priceIn.value, output: priceOut.value })); drawUsage(); };
  const info = h('div', { className: 'card', hidden: true }, figures,
    h('div', { className: 'two' }, field('Preis je 1 Mio. Eingabe-Token', priceIn), field('Preis je 1 Mio. Ausgabe-Token', priceOut)),
    h('p', { className: 'muted' }, 'Schätzung in der Währung Ihrer Preise, ohne Rabatte; abgebrochene oder fehlgeschlagene Fragen fehlen. Maßgeblich ist die Abrechnung des Anbieters.'));
  const infoButton = button('ⓘ Verbrauch', () => { info.hidden = !info.hidden; infoButton.setAttribute('aria-expanded', String(!info.hidden)); });
  infoButton.setAttribute('aria-expanded', 'false');
  drawAbout();
  drawUsage();
  const drawPlan = () => {
    if (!plan) return proposal.replaceChildren();
    const p = plan;
    const close = () => { plan = null; drawPlan(); };
    const discard = () => button('Verwerfen', () => run(async () => { await pt['aiDiscard']!(true); close(); }));
    if (p.kind === 'design') {
      return proposal.replaceChildren(designPreview(p.preview, p.revision, h('div', { className: 'toolbar' },
        button('Projekt anlegen', () => run(async () => {
          try {
            about = (await pt['aiApply']!(p.id)).project;
            drawAbout();
            await openProject(about!.uuid);
          } finally { close(); }
        }, '✓ Projekt angelegt'), { className: 'primary' }),
        discard()), p.changes, (patch) => run(async () => { plan = await pt['aiEditDraft']!(p.dialog, patch); drawPlan(); }, '✓ Entwurf geändert'), p.draft));
    }
    if (p.kind === 'draft') {
      const d = p.preview, notes = (title: string, items: string[]) => (items.length ? [h('h4', {}, title), h('ul', {}, ...items.map((x) => h('li', {}, x)))] : []);
      return proposal.replaceChildren(h('div', { className: 'card' }, h('h3', {}, 'Projektentwurf: ' + d.name), h('p', {}, d.goal),
        table(['ID', 'Phase', 'Arbeitspaket', 'Tage', 'Nach', 'Ressourcen'], d.tasks.map((t) => [t.id, t.phase, t.title, t.days || 'offen', t.after.join(', ') || '–', t.resources.join(', ') || '–']), 'Projektentwurf'),
        ...(d.risks.length ? [h('h4', {}, 'Risiken'), table(['Risiko', 'Wahrscheinlichkeit', 'Auswirkung', 'Maßnahme'], d.risks.map((r) => [r.risk, r.probability, r.impact, r.measure || '–']), 'Risiken des Entwurfs')] : []),
        ...(d.planning.length ? [h('h4', {}, 'Meilensteine und Kosten'), table(['Art', 'Objekt', 'Angabe'], d.planning.map((l) => [l.kind, l.object || '–', l.text]), 'Meilensteine und Kosten')] : []),
        ...notes('Offene Fragen', d.questions), ...notes('Annahmen', d.assumptions),
        h('p', { className: 'muted' }, 'Noch ist nichts angelegt. Zum Ändern schreiben Sie, was anders sein soll.'),
        h('div', { className: 'toolbar' },
          button('Projekt anlegen', () => run(async () => {
            try {
              about = (await pt['aiApply']!(p.id)).project;
              drawAbout();
              await openProject(about!.uuid);
            } finally { close(); }
          }, '✓ Projekt angelegt'), { className: 'primary' }),
          discard())));
    }
    if (p.kind === 'manage') {
      return proposal.replaceChildren(h('div', { className: 'card' }, h('h3', {}, 'Vorgeschlagene Aktion'), h('p', {}, p.text), h('p', { className: 'muted' }, 'Noch ist nichts geschehen.'),
        h('div', { className: 'toolbar' },
          button('Aktion ausführen', () => run(async () => {
            try {
              about = (await pt['aiApply']!(p.id)).project;
              drawAbout();
              if (state.open?.uuid === p.project) await openProject(p.project);
            } finally { close(); }
          }, '✓ Aktion ausgeführt'), { className: 'primary' }),
          discard())));
    }
    if (p.kind === 'extend') {
      return proposal.replaceChildren(h('div', { className: 'card' }, h('h3', {}, 'Vorgeschlagene Ergänzungen: ' + p.name),
        table(['Art', 'Objekt', 'Angabe'], p.lines.map((l) => [l.kind, l.object || '–', l.text]), 'Vorgeschlagene Ergänzungen'),
        h('p', { className: 'muted' }, 'Noch ist nichts geändert. Vor dem Übernehmen wird gesichert; übernommen wird alles oder nichts.'),
        h('div', { className: 'toolbar' },
          button('Ergänzungen übernehmen', () => run(async () => {
            try {
              about = (await pt['aiApply']!(p.id)).project;
              drawAbout();
              if (state.open?.uuid === p.project) await openProject(p.project);
            } finally { close(); }
          }, '✓ Ergänzungen übernommen'), { className: 'primary' }),
          discard())));
    }
    const possible = p.lines.every((l) => l.ok);
    proposal.replaceChildren(h('div', { className: 'card' }, h('h3', {}, 'Vorgeschlagene Änderungen: ' + p.name),
      table(['Objekt', 'Feld', 'Bisher', 'Neu', 'Prüfung'], p.lines.map((l) => [l.object, l.field, l.before || '–', l.after || '–', l.ok ? 'zulässig' : l.reason]), 'Vorgeschlagene Änderungen'),
      h('p', { className: 'muted' }, possible ? 'Noch ist nichts geändert. Vor dem Übernehmen wird gesichert; übernommen wird alles oder nichts.' : 'Der Vorschlag ist nicht zulässig und kann nicht übernommen werden.'),
      h('div', { className: 'toolbar' },
        button('Änderungen übernehmen', () => run(async () => {
          try {
            about = (await pt['aiApply']!(p.id)).project;
            drawAbout();
            if (state.open?.uuid === p.project) await openProject(p.project);
          } finally { close(); }
        }, '✓ Änderungen übernommen'), { className: 'primary', disabled: !possible }),
        discard())));
  };
  drawPlan();
  const form = h('div');
  const drawForm = () => form.replaceChildren(dialogForm(dialog, () => {
    question.value = 'Meine Antworten sind gespeichert. Bitte mach weiter: frage nur, was jetzt noch nötig ist, sonst entwirf das Projekt.';
    send.click();
  }));
  // a question without an answer is sent again only when the user says so
  const resume = h('div');
  const drawResume = () => resume.replaceChildren(...(unfinished ? [h('div', { className: 'card' }, h('p', {}, 'Diese Frage wurde nicht beantwortet: ' + unfinished),
    button('Erneut senden', () => { question.value = unfinished; send.click(); }))] : []));
  const download = h('div');
  const drawFile = () => {
    const f = offered;
    if (!f) return download.replaceChildren();
    download.replaceChildren(h('div', { className: 'card' }, h('h3', {}, 'Datei: ' + f.label), h('p', {}, f.name),
      button('Datei speichern …', () => run(async () => { if (await pt['aiSaveFile']!(f.id)) status('✓ Datei gespeichert'); }), { className: 'primary' })));
  };
  drawFile();
  const chats = h('select', { 'aria-label': 'Gespeicherte Gespräche' });
  const drawChats = async () => {
    const list: { id: string; title: string; updatedAt: string }[] = await pt['aiChats']!();
    chats.replaceChildren(h('option', { value: '' }, 'Neues Gespräch'),
      ...list.map((c) => h('option', { value: c.id }, new Date(c.updatedAt).toLocaleDateString('de-DE') + ' · ' + c.title)));
    chats.value = list.some((c) => c.id === chatId) ? chatId : '';
    remove.disabled = !chats.value;
  };
  chats.onchange = () => run(async () => {
    const id = chats.value;
    reset();
    if (id) await load(id);
    else await pt['aiDiscard']!();
    await redraw();
  });
  const remove = button('Gespräch löschen', () => run(async () => {
    await pt['aiChatDelete']!(chatId);
    await pt['aiDiscard']!();
    reset();
    await redraw();
  }, '✓ Gespräch gelöscht'), { disabled: true });
  await drawChats();
  const question = h('textarea', { rows: 2, maxLength: 4000, placeholder: 'Nachricht schreiben … (@ wählt einen MCP-Server)' });
  const attach = h('input', { type: 'file', className: 'unseen', accept: '.png,.jpg,.jpeg,.webp,.pdf,.docx,.xlsx,.pptx,.txt,.md,.csv' });
  attach.setAttribute('aria-label', 'Anhang (Bild, PDF, Office oder Text, optional)');
  // one attachment: chosen, dropped or pasted
  let picked: File | null = null;
  const chip = h('div', { className: 'chip', hidden: true });
  const choose = (file: File | null) => {
    picked = file;
    chip.hidden = !file;
    if (!file) { attach.value = ''; return chip.replaceChildren(); }
    const preview = h('canvas', { hidden: true });
    preview.setAttribute('aria-hidden', 'true');
    // drawn on a canvas, so that the content security policy needs no exception for image addresses
    if (file.type.startsWith('image/')) void createImageBitmap(file).then((image) => {
      preview.height = 96;
      preview.width = Math.max(1, Math.round(image.width * 96 / image.height));
      preview.getContext('2d')!.drawImage(image, 0, 0, preview.width, preview.height);
      preview.hidden = false;
    }, () => {});
    chip.replaceChildren(preview, h('span', {}, file.name), button('Anhang entfernen', () => choose(null)));
  };
  attach.onchange = () => choose(attach.files?.[0] ?? null);
  /** Large screenshots and other image formats become a JPEG that the provider accepts. */
  const shrink = async (f: File) => {
    const image = await createImageBitmap(f), scale = Math.min(1, 2400 / Math.max(image.width, image.height));
    const canvas = h('canvas', { width: Math.round(image.width * scale), height: Math.round(image.height * scale) });
    const g = canvas.getContext('2d')!;
    g.fillStyle = '#fff';
    g.fillRect(0, 0, canvas.width, canvas.height);
    g.drawImage(image, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, 'image/jpeg', 0.85));
    return new File([blob!], f.name.replace(/\.\w+$/, '') + '.jpg', { type: 'image/jpeg' });
  };
  const readAttachment = async () => {
    let f = picked;
    if (!f) return undefined;
    if (f.type.startsWith('image/') && (f.size > 4_000_000 || !/^image\/(png|jpeg|webp)$/.test(f.type))) f = await shrink(f);
    if (f.size > 4_000_000) throw Error('Der Anhang ist größer als 4 MB.');
    const pdf = /\.pdf$/i.test(f.name);
    if (!pdf && !/^image\/(png|jpeg|webp)$/.test(f.type)) {
      const text = /\.(docx|xlsx|pptx)$/i.test(f.name) ? await officeText(f) : await f.text();
      if (text.length > 100_000) throw Error('Der Text des Anhangs ist länger als 100.000 Zeichen.');
      return { name: f.name, text };
    }
    const data = await new Promise<string>((done, failed) => {
      const reader = new FileReader();
      reader.onload = () => done(String(reader.result));
      reader.onerror = () => failed(Error('Der Anhang ist nicht lesbar.'));
      reader.readAsDataURL(pdf ? new Blob([f!], { type: 'application/pdf' }) : f!);
    });
    return pdf ? { name: f.name, pdf: data } : { name: f.name, image: data };
  };
  // a small line that says whether the assistant is working; opened, it lists the steps
  const dot = h('span', { className: 'dot' }), now = h('span', { role: 'status' }), clock = h('span', { className: 'muted' }), list = h('ol');
  dot.setAttribute('aria-hidden', 'true');
  clock.setAttribute('aria-hidden', 'true');
  const work = h('details', { className: 'activity' }, h('summary', {}, dot, now, clock), list);
  drawActivity = () => {
    work.dataset['state'] = activity.state;
    const text = activity.state === 'idle' ? 'Bereit' : activity.state === 'work' ? 'Assistent arbeitet: ' + activity.now : activity.now;
    if (now.textContent !== text) now.textContent = text;
    clock.textContent = activity.state === 'idle' ? '' : ` · ${activity.state === 'work' ? seconds() : activity.seconds} s`;
    list.replaceChildren(...(activity.steps.length ? activity.steps.map((x) => h('li', {}, `${x.at} s · ${x.text}`)) : [h('li', {}, 'Noch keine Schritte.')]));
  };
  drawActivity();
  pt.onAiStep((x) => { if (activity.state === 'work') note(!x.tool ? 'wartet auf das Modell' : x.ok === undefined ? doing(x.tool) : `${doing(x.tool)}: ${x.ok ? 'erledigt' : 'abgelehnt'}`); });
  // the answer while it is being written
  const live = h('p', { className: 'bubble pre', hidden: true });
  pt.onAiText((text) => { if (activity.state === 'work' && activity.now !== 'schreibt die Antwort') note('schreibt die Antwort'); live.hidden = false; live.textContent += text; live.scrollIntoView({ block: 'nearest' }); });
  const mode = select([['', 'Standard'], ['deep', 'Gründlich (zweites Modell)'], ['web', 'Im Internet suchen (nur Foundry)'], ['mcp', 'Externe MCP-Server fragen']], '');
  const webNote = h('p', { className: 'muted', hidden: true }, 'Nur Ihre Frage wird gesendet, ohne Verlauf und Projektdaten. Die Websuche kann zusätzliche Kosten verursachen, und die Anfrage kann die Azure-Compliance-Grenze verlassen.');
  const mcpNote = h('p', { className: 'muted', hidden: true }, 'Ohne „@“ bleiben Projektdaten und Verlauf hier. Mit „@Server“ darf der Assistent Projekte lesen und Inhalte daraus an diesen Server geben; solche Aufrufe sehen und bestätigen Sie vorher.');
  mode.onchange = () => { webNote.hidden = mode.value !== 'web'; mcpNote.hidden = mode.value !== 'mcp'; };
  const servers = await serverPanel();
  const returns = h('div');
  // "@Server" in the question chooses external servers; typing "@" suggests them
  const slug = (name: string) => name.trim().replace(/[^\p{L}\p{N}._-]+/gu, '-');
  const known = async () => ((await pt['aiServers']!()) as { name: string }[]).map((x) => slug(x.name));
  const suggestions = h('div', { className: 'toolbar', role: 'group', 'aria-label': 'MCP-Server wählen', hidden: true });
  const before = () => /(^|\s)@([^\s@]*)$/.exec(question.value.slice(0, question.selectionStart));
  const insert = (name: string) => {
    const at = question.selectionStart, typed = before()?.[2] ?? '';
    question.setRangeText(name + ' ', at - typed.length, at, 'end');
    suggestions.hidden = true;
    question.focus();
  };
  question.oninput = () => run(async () => {
    const typed = before()?.[2];
    const found = typed === undefined ? [] : (await known()).filter((n) => n.toLowerCase().startsWith(typed.toLowerCase()));
    suggestions.replaceChildren(...found.map((n) => button('@' + n, () => insert(n))));
    suggestions.hidden = !found.length;
  });
  const outbox = h('div'), reports = h('div');
  type Calls = { id: string; calls: { server: string; tool: string; args: string; destructive: boolean }[] };
  const drawCalls = (pending: Calls | null) => {
    if (!pending) return outbox.replaceChildren();
    const risky = pending.calls.some((c) => c.destructive);
    const override = h('input', { type: 'checkbox' });
    const sendCalls = button('Aufrufe senden', () => run(async () => {
      sendCalls.disabled = true;
      status('Der Assistent arbeitet …');
      startActivity();
      const done = await pt['aiExternalApply']!(pending.id, override.checked).catch((e) => { endActivity('fail', 'Fehlgeschlagen'); throw e; });
      if (!done.turn) endActivity(done.problem ? 'fail' : 'done', done.problem ? 'Fehlgeschlagen' : 'Fertig');
      outbox.replaceChildren();
      reports.replaceChildren(h('details', { className: 'card' }, h('summary', {}, 'Ergebnis der Aufrufe'),
        ...done.results.map((r: { tool: string; ok: boolean; text: string }) => h('div', {}, h('h4', {}, `${r.tool}: ${r.ok ? 'ausgeführt' : 'fehlgeschlagen'}`), h('pre', { className: 'pre scroll', tabIndex: 0 }, r.text))),
        done.unsent ? h('p', { className: 'error' }, `${done.unsent} weitere Aufrufe wurden nicht gesendet.`) : null));
      // the assistant has gone on with the results; further changes need confirmation again
      if (done.turn) await showTurn(done.turn);
      if (done.problem) throw Error('Die Aufrufe wurden gesendet, aber der Assistent konnte nicht weitermachen: ' + done.problem);
    }), { className: 'primary', disabled: risky });
    override.onchange = () => { sendCalls.disabled = !override.checked; };
    outbox.replaceChildren(h('div', { className: 'card' }, h('h3', {}, 'Aufrufe an externe Dienste'),
      ...pending.calls.map((c) => h('div', {}, h('h4', {}, `${c.server}: ${c.tool}${c.destructive ? ' (löschend)' : ''}`), h('pre', { className: 'pre scroll', tabIndex: 0 }, c.args))),
      h('p', { className: 'muted' }, 'Noch ist nichts gesendet. Diese Aufrufe können Daten beim Dienst ändern; ProzessTracking kann das nicht rückgängig machen.'),
      risky ? h('label', { className: 'check error' }, override, ' Ich will auch die löschenden Aufrufe senden.') : null,
      h('div', { className: 'toolbar' },
        sendCalls,
        button('Aufrufe verwerfen', () => run(async () => { await pt['aiExternalDiscard']!(); drawCalls(null); })))));
  };
  /** Shows an answer of the assistant. */
  const showTurn = async (turn: any) => {
    chatId = turn.chat;
    used.input += turn.usage.input; used.output += turn.usage.output; used.requests += turn.usage.requests; used.cached += turn.usage.cached ?? 0;
    drawUsage();
    messages = turn.messages;
    plan = turn.plan;
    dialog = turn.dialog;
    unfinished = '';
    drawResume();
    drawForm();
    offered = turn.file;
    drawFile();
    drawPlan();
    drawCalls(turn.external);
    tools.push(...turn.used.map((u: { tool: string; ok: boolean }) => u.tool + (u.ok ? '' : ' (fehlgeschlagen)')));
    draw();
    await drawChats();
    const waiting = turn.external || turn.plan || turn.dialog?.requirements.some((q: { status: string }) => q.status === 'OPEN');
    endActivity(waiting ? 'wait' : 'done', waiting ? 'Wartet auf Sie' : 'Fertig');
    status(turn.external ? 'Bitte die Aufrufe prüfen' : '✓ Antwort erhalten');
  };
  const send = button('Fragen', () => run(async () => {
    if (busy || !question.value.trim()) return;
    const names = [...question.value.matchAll(/(?:^|\s)@([\p{L}\p{N}._-]+)/gu)].map((m) => m[1]!);
    const servers = names.length ? (await known()).filter((n) => names.some((x) => x.replace(/[.]+$/, '').toLowerCase() === n.toLowerCase())) : [];
    const kind = servers.length ? 'mcp' : mode.value;
    // nothing is sent before the user has agreed to every recipient
    if (!(await ensureConsent({ mode: kind, named: servers }))) return;
    busy = true;
    send.disabled = true;
    live.textContent = '';
    status('Der Assistent arbeitet …');
    startActivity();
    try {
      const attachment = await readAttachment();
      suggestions.hidden = true;
      draw(question.value);
      const turn = await pt['aiAsk']!(messages, question.value, about?.uuid, chatId, attachment, kind, servers);
      choose(null);
      await showTurn(turn);
      question.value = '';
    } catch (e) {
      endActivity('fail', 'Nicht beantwortet: ' + (e as Error).message);
      // the service has kept the question; the conversation continues under the same entry
      const [latest] = await pt['aiChats']!();
      if (latest?.unfinished) { chatId = latest.id; unfinished = question.value.trim(); drawResume(); await drawChats(); }
      draw();
      throw e;
    } finally { busy = false; send.disabled = false; live.hidden = true; live.textContent = ''; }
  }), { className: 'primary', disabled: !s.configured || busy });
  draw();
  drawForm();
  drawResume();
  question.onkeydown = (e) => {
    if (e.key === 'Escape') suggestions.hidden = true;
    if (e.key !== 'Enter' || e.shiftKey || e.isComposing) return;
    e.preventDefault();
    if (!suggestions.hidden) return (suggestions.firstElementChild as HTMLButtonElement).click();
    if (!send.disabled) send.click();
  };
  const composer = h('div', { className: 'composer' }, work, chip, h('label', { className: 'unlabelled' }, h('span', { className: 'unseen' }, 'Ihre Frage'), question), suggestions,
    h('div', { className: 'toolbar' }, h('label', { className: 'filebutton' }, attach, h('span', {}, '📎 Datei anhängen')), field('Art der Antwort', mode),
      h('span', { className: 'spacer' }), button('Abbrechen', () => run(() => pt['aiCancel']!())), send), webNote, mcpNote);
  const chat = h('section', { className: 'chat' }, h('h2', {}, 'Fragen zu Ihren Projekten'),
    h('div', { className: 'toolbar' }, chats, button('Neues Gespräch', () => run(async () => { await pt['aiDiscard']!(); reset(); choose(null); drawCalls(null); reports.replaceChildren(); draw(); drawResume(); drawForm(); drawPlan(); drawFile(); drawAbout(); drawUsage(); await drawChats(); })), remove,
      h('span', { className: 'spacer' }), infoButton, compact ? null : button('Eigenes Fenster', () => run(() => pt['aiWindow']!())),
      button('Delegations-Rücklauf einlesen', () => {
        if (!state.open) return status('Bitte zuerst das Projekt öffnen, aus dem delegiert wurde.');
        returnPanel(returns);
      })),
    info, returns, contextCard, log, live, resume, form, proposal, reports, outbox, download, composer,
    h('p', { className: 'muted small' }, 'Enter sendet, Umschalt+Enter macht eine neue Zeile. Der Assistent kann Wertänderungen vorschlagen, Projekte ergänzen und neue entwerfen; geschrieben wird erst, wenn Sie bestätigen. Prüfen Sie seine Antworten. Gespräche werden auf diesem Computer gespeichert und sind Teil der Gesamtsicherung.'));
  // a file dropped anywhere on the chat, or pasted into it (screenshot, copied picture or file)
  const take = (data: DataTransfer | null, e: Event) => {
    const file = data?.files[0] ?? [...(data?.items ?? [])].find((x) => x.kind === 'file')?.getAsFile();
    if (!file) return;
    e.preventDefault();
    choose(file);
    status('Anhang gewählt: ' + file.name);
  };
  chat.ondragover = (e) => e.preventDefault();
  chat.ondrop = (e) => take(e.dataTransfer, e);
  chat.onpaste = (e) => take(e.clipboardData, e);
  if (compact) {
    const missing = s.configured ? null : h('div', { className: 'card' }, h('p', {}, 'Noch ist kein Anbieter eingerichtet. Das geschieht in der Ansicht „Assistent“.'),
      location.hash === '#assistant' ? null : button('Zur Einrichtung', () => { state.view = viewIndex('assistant'); void state.render(); }));
    root.append(...(missing ? [missing] : []), chat);
    return;
  }
  // the setup is open above the chat only until a provider is stored
  root.append(...(s.configured ? [chat, h('section', {}, setup)] : [h('section', {}, setup), chat]), h('section', {}, servers), h('section', {}, evalPanel(!!s.configured, s.model ?? '')));
}
