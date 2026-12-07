// Assistant: set up one provider, then ask questions about the projects. Read-only; the conversation is kept until the app closes.
import { openProject, pt, run, state, status } from './context.js';
import { button, field, h, select, table } from './dom.js';
import { markdown } from './markdown.js';

type Message = { role: string; content: string };
let messages: Message[] = [];
const tools: string[] = [];
let busy = false;
type Plan = { id: string } & (
  | { kind: 'change'; project: string; name: string; lines: { object: string; field: string; before: string; after: string; ok: boolean; reason: string }[] }
  | { kind: 'draft'; preview: { name: string; goal: string; tasks: { id: string; title: string; phase: string; days: string; after: string[] }[]; risks: { risk: string; probability: string; impact: string; measure: string }[]; questions: string[]; assumptions: string[] } });
let plan: Plan | null = null;

export async function assistantView(root: HTMLElement) {
  const s = await pt['aiStatus']!();
  const kind = select([['foundry', 'Microsoft Foundry'], ['openai', 'OpenAI'], ['gemini', 'Google Gemini']], s.kind ?? 'foundry');
  const endpoint = h('input', { type: 'url', value: s.endpoint ?? '', placeholder: 'https://<name>.services.ai.azure.com/api/projects/<projekt>' });
  const type = select([['key', 'API-Schlüssel'], ['token', 'Entra-ID-Zugriffstoken (läuft ab)']], s.type ?? 'key');
  const project = h('input', { type: 'text', value: s.project ?? '' });
  const key = h('input', { type: 'password', autocomplete: 'off', placeholder: s.configured ? 'gespeichert' : '' });
  const model = h('input', { type: 'text', value: s.model ?? '' });
  model.setAttribute('list', 'ai-models');
  const models = h('datalist', { id: 'ai-models' });
  const consent = h('input', { type: 'checkbox', checked: !!s.configured });
  const result = h('p', { className: 'muted', role: 'status' });
  const foundry = [field('Projekt-Endpunkt', endpoint), field('Art der Anmeldung', type)], openai = field('OpenAI-Projekt-ID (optional)', project);
  const show = () => { foundry.forEach((f) => { f.hidden = kind.value !== 'foundry'; }); openai.hidden = kind.value !== 'openai'; };
  kind.onchange = show;
  show();
  const save = () => pt['aiSave']!({ kind: kind.value, endpoint: endpoint.value, type: type.value, project: project.value, key: key.value, model: model.value, consent: consent.checked });
  const setup = h('details', { className: 'group', open: !s.configured }, h('summary', {}, 'Anbieter einrichten'),
    h('p', {}, 'Beim Fragen werden Ihre Frage, der Gesprächsverlauf und die dafür gelesenen Projektdaten an den gewählten Anbieter übertragen. Dabei können Kosten entstehen.'),
    h('div', { className: 'two' }, field('Anbieter', kind), ...foundry, openai, field('Schlüssel', key), field('Modell oder Deployment', model)), models,
    h('label', {}, consent, ' Ich stimme dieser Übertragung zu.'),
    h('div', { className: 'toolbar' },
      button('Speichern', () => run(async () => { await save(); await state.render(); }, '✓ Anbieter gespeichert'), { className: 'primary' }),
      button('Verbindung prüfen', () => run(async () => {
        result.textContent = 'Prüfen …';
        try {
          await save();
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
          result.textContent = note + (test ? ` · ${model.value} antwortet, Werkzeugaufrufe: ${test.tools ? 'ja' : 'nein (für den Assistenten ungeeignet)'}` : '');
        } catch (e) { result.textContent = ''; throw e; }
      })),
      s.configured ? button('Zugang entfernen', () => run(async () => { await pt['aiForget']!(); messages = []; tools.length = 0; plan = null; await state.render(); }, '✓ Zugang entfernt')) : null),
    result);

  const log = h('div', { role: 'log', 'aria-label': 'Gespräch' });
  const draw = () => log.replaceChildren(...messages.filter((m) => (m.role === 'user' || m.role === 'assistant') && m.content)
    .map((m) => h('div', { className: 'card' }, h('strong', {}, m.role === 'user' ? 'Sie' : 'Assistent'), m.role === 'user' ? h('p', { className: 'pre' }, m.content) : markdown(m.content))),
    tools.length ? h('p', { className: 'muted' }, 'Gelesen: ' + tools.join(', ')) : '');
  const proposal = h('div');
  const drawPlan = () => {
    if (!plan) return proposal.replaceChildren();
    const p = plan;
    const close = () => { plan = null; drawPlan(); };
    const discard = () => button('Verwerfen', () => run(async () => { await pt['aiDiscard']!(); close(); }));
    if (p.kind === 'draft') {
      const d = p.preview, notes = (title: string, items: string[]) => (items.length ? [h('h4', {}, title), h('ul', {}, ...items.map((x) => h('li', {}, x)))] : []);
      return proposal.replaceChildren(h('div', { className: 'card' }, h('h3', {}, 'Projektentwurf: ' + d.name), h('p', {}, d.goal),
        table(['ID', 'Phase', 'Arbeitspaket', 'Tage', 'Nach'], d.tasks.map((t) => [t.id, t.phase, t.title, t.days || 'offen', t.after.join(', ') || '–']), 'Projektentwurf'),
        ...(d.risks.length ? [h('h4', {}, 'Risiken'), table(['Risiko', 'Wahrscheinlichkeit', 'Auswirkung', 'Maßnahme'], d.risks.map((r) => [r.risk, r.probability, r.impact, r.measure || '–']), 'Risiken des Entwurfs')] : []),
        ...notes('Offene Fragen', d.questions), ...notes('Annahmen', d.assumptions),
        h('p', { className: 'muted' }, 'Noch ist nichts angelegt. Zum Ändern schreiben Sie, was anders sein soll.'),
        h('div', { className: 'toolbar' },
          button('Projekt anlegen', () => run(async () => {
            try {
              const { created } = await pt['aiApply']!(p.id);
              await openProject(created);
            } finally { close(); }
          }, '✓ Projekt angelegt'), { className: 'primary' }),
          discard())));
    }
    const possible = p.lines.every((l) => l.ok);
    proposal.replaceChildren(h('div', { className: 'card' }, h('h3', {}, 'Vorgeschlagene Änderungen: ' + p.name),
      table(['Objekt', 'Feld', 'Bisher', 'Neu', 'Prüfung'], p.lines.map((l) => [l.object, l.field, l.before || '–', l.after || '–', l.ok ? 'zulässig' : l.reason]), 'Vorgeschlagene Änderungen'),
      h('p', { className: 'muted' }, possible ? 'Noch ist nichts geändert. Vor dem Übernehmen wird gesichert; übernommen wird alles oder nichts.' : 'Der Vorschlag ist nicht zulässig und kann nicht übernommen werden.'),
      h('div', { className: 'toolbar' },
        button('Änderungen übernehmen', () => run(async () => {
          try {
            await pt['aiApply']!(p.id);
            if (state.open?.uuid === p.project) await openProject(p.project);
          } finally { close(); }
        }, '✓ Änderungen übernommen'), { className: 'primary', disabled: !possible }),
        discard())));
  };
  drawPlan();
  const question = h('textarea', { rows: 3, maxLength: 4000 });
  const send = button('Fragen', () => run(async () => {
    if (busy || !question.value.trim()) return;
    busy = true;
    send.disabled = true;
    status('Der Assistent arbeitet …');
    try {
      const turn = await pt['aiAsk']!(messages, question.value);
      messages = turn.messages;
      plan = turn.plan;
      drawPlan();
      tools.push(...turn.used.map((u: { tool: string; ok: boolean }) => u.tool + (u.ok ? '' : ' (fehlgeschlagen)')));
      question.value = '';
      draw();
      status('✓ Antwort erhalten');
    } finally { busy = false; send.disabled = false; }
  }), { className: 'primary', disabled: !s.configured || busy });
  draw();
  root.append(h('section', {}, setup), h('section', {}, h('h2', {}, 'Fragen zu Ihren Projekten'),
    h('p', { className: 'muted' }, 'Der Assistent kann Wertänderungen vorschlagen und neue Projekte entwerfen; geschrieben wird erst, wenn Sie bestätigen. Prüfen Sie seine Antworten. Das Gespräch endet mit dem Schließen der App.'),
    log, proposal, field('Ihre Frage', question),
    h('div', { className: 'toolbar' }, send, button('Abbrechen', () => run(() => pt['aiCancel']!())), button('Neues Gespräch', () => { messages = []; tools.length = 0; plan = null; draw(); drawPlan(); }))));
}
