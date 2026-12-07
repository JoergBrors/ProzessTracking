// Assistant: set up one provider, then ask questions about the projects. Read-only; the conversation is kept until the app closes.
import { pt, run, state, status } from './context.js';
import { button, field, h, select } from './dom.js';

type Message = { role: string; content: string };
let messages: Message[] = [];
const tools: string[] = [];
let busy = false;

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
          const list = await pt['aiModels']!();
          models.replaceChildren(...list.models.map((m: string) => h('option', { value: m })));
          const test = model.value ? await pt['aiTest']!() : null;
          result.textContent = (list.manual ? 'Die Modelle lassen sich nicht abfragen: bitte den Namen eintragen.' : list.models.length + ' Modelle gefunden: ' + list.models.slice(0, 10).join(', '))
            + (test ? ` · ${model.value} antwortet, Werkzeugaufrufe: ${test.tools ? 'ja' : 'nein (für den Assistenten ungeeignet)'}` : '');
        } catch (e) { result.textContent = ''; throw e; }
      })),
      s.configured ? button('Zugang entfernen', () => run(async () => { await pt['aiForget']!(); messages = []; tools.length = 0; await state.render(); }, '✓ Zugang entfernt')) : null),
    result);

  const log = h('div', { role: 'log', 'aria-label': 'Gespräch' });
  const draw = () => log.replaceChildren(...messages.filter((m) => (m.role === 'user' || m.role === 'assistant') && m.content)
    .map((m) => h('div', { className: 'card' }, h('strong', {}, m.role === 'user' ? 'Sie' : 'Assistent'), h('p', { className: 'pre' }, m.content))),
    tools.length ? h('p', { className: 'muted' }, 'Gelesen: ' + tools.join(', ')) : '');
  const question = h('textarea', { rows: 3, maxLength: 4000 });
  const send = button('Fragen', () => run(async () => {
    if (busy || !question.value.trim()) return;
    busy = true;
    send.disabled = true;
    status('Der Assistent arbeitet …');
    try {
      const turn = await pt['aiAsk']!(messages, question.value);
      messages = turn.messages;
      tools.push(...turn.used.map((u: { tool: string; ok: boolean }) => u.tool + (u.ok ? '' : ' (fehlgeschlagen)')));
      question.value = '';
      draw();
      status('✓ Antwort erhalten');
    } finally { busy = false; send.disabled = false; }
  }), { className: 'primary', disabled: !s.configured || busy });
  draw();
  root.append(h('section', {}, setup), h('section', {}, h('h2', {}, 'Fragen zu Ihren Projekten'),
    h('p', { className: 'muted' }, 'Der Assistent liest nur und ändert nichts. Prüfen Sie seine Antworten. Das Gespräch endet mit dem Schließen der App.'),
    log, field('Ihre Frage', question),
    h('div', { className: 'toolbar' }, send, button('Abbrechen', () => run(() => pt['aiCancel']!())), button('Neues Gespräch', () => { messages = []; tools.length = 0; draw(); }))));
}
