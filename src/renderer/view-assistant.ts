// Assistant: set up one provider, then ask about projects. Writing needs the user's confirmation; conversations are stored by the service.
import { openProject, pt, run, state, status } from './context.js';
import { button, field, h, select, table } from './dom.js';
import { markdown } from './markdown.js';
import { returnPanel } from './view-delegate.js';
import { officeText } from './xlsx-read.js';

type Message = { role: string; content: string };
let messages: Message[] = [];
const tools: string[] = [];
let busy = false;
type Plan = { id: string } & (
  | { kind: 'change'; project: string; name: string; lines: { object: string; field: string; before: string; after: string; ok: boolean; reason: string }[] }
  | { kind: 'extend'; project: string; name: string; lines: { kind: string; object: string; text: string }[] }
  | { kind: 'draft'; preview: { name: string; goal: string; tasks: { id: string; title: string; phase: string; days: string; after: string[]; resources: string[] }[]; risks: { risk: string; probability: string; impact: string; measure: string }[]; questions: string[]; assumptions: string[]; planning: { kind: string; object: string; text: string }[] } });
let plan: Plan | null = null;
let chatId = '';
let offered: { id: string; name: string; label: string } | null = null;
/** The project taken over in this conversation; follow-up questions are about it. */
let about: { uuid: string; name: string } | null = null;
const used = { input: 0, output: 0, requests: 0 };
const reset = () => { messages = []; tools.length = 0; plan = null; about = null; offered = null; chatId = ''; Object.assign(used, { input: 0, output: 0, requests: 0 }); };

/** `redraw` renders this view again; the side panel passes its own. */
export async function assistantView(root: HTMLElement, redraw: () => unknown = () => state.render()) {
  const s = await pt['aiStatus']!();
  const kind = select([['foundry', 'Microsoft Foundry'], ['openai', 'OpenAI'], ['gemini', 'Google Gemini'], ['vertex', 'Google Vertex AI']], s.kind ?? 'foundry');
  const endpoint = h('input', { type: 'url', value: s.endpoint ?? '', placeholder: 'https://<name>.services.ai.azure.com/api/projects/<projekt>' });
  const type = select([['key', 'API-Schlüssel'], ['token', 'Entra-ID-Zugriffstoken (läuft ab)']], s.type ?? 'key');
  const project = h('input', { type: 'text', value: s.project ?? '' });
  const key = h('input', { type: 'password', autocomplete: 'off', placeholder: s.configured ? 'gespeichert' : '' });
  const model = h('input', { type: 'text', value: s.model ?? '' });
  model.setAttribute('list', 'ai-models');
  const models = h('datalist', { id: 'ai-models' });
  const consent = h('input', { type: 'checkbox', checked: !!s.configured });
  const result = h('p', { className: 'muted', role: 'status' });
  const strong = h('input', { type: 'text', value: s.strong ?? '' }), vision = h('input', { type: 'text', value: s.vision ?? '' });
  const cloud = h('input', { type: 'text', value: s.kind === 'vertex' ? s.project ?? '' : '' }), region = h('input', { type: 'text', value: s.region ?? '', placeholder: 'europe-west3' });
  const vertex = [field('Google-Cloud-Projekt-ID', cloud), field('Region', region)];
  const foundry = [field('Projekt-Endpunkt', endpoint), field('Art der Anmeldung', type)], openai = field('OpenAI-Projekt-ID (optional)', project);
  const show = () => { foundry.forEach((f) => { f.hidden = kind.value !== 'foundry'; }); openai.hidden = kind.value !== 'openai'; vertex.forEach((f) => { f.hidden = kind.value !== 'vertex'; }); };
  kind.onchange = show;
  show();
  const save = () => pt['aiSave']!({ kind: kind.value, endpoint: endpoint.value, type: type.value, project: kind.value === 'vertex' ? cloud.value : project.value, region: region.value, strong: strong.value, vision: vision.value, key: key.value, model: model.value, consent: consent.checked });
  const setup = h('details', { className: 'group', open: !s.configured }, h('summary', {}, 'Anbieter einrichten'),
    h('p', {}, 'Beim Fragen werden Ihre Frage, der Gesprächsverlauf und die dafür gelesenen Projektdaten an den gewählten Anbieter übertragen. Dabei können Kosten entstehen.'),
    h('div', { className: 'two' }, field('Anbieter', kind), ...foundry, openai, ...vertex, field('Schlüssel', key), field('Modell oder Deployment', model), field('Modell für gründliche Antworten (optional)', strong), field('Modell für Bilder und PDF (optional)', vision)), models,
    h('label', {}, consent, ' Ich stimme dieser Übertragung zu.'),
    h('div', { className: 'toolbar' },
      button('Speichern', () => run(async () => { await save(); await redraw(); }, '✓ Anbieter gespeichert'), { className: 'primary' }),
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
      s.configured ? button('Zugang entfernen', () => run(async () => { await pt['aiForget']!(); reset(); await redraw(); }, '✓ Zugang entfernt')) : null),
    result);

  const log = h('div', { role: 'log', 'aria-label': 'Gespräch' });
  const draw = () => log.replaceChildren(...messages.filter((m) => (m.role === 'user' || m.role === 'assistant') && m.content)
    .map((m) => h('div', { className: 'card' }, h('strong', {}, m.role === 'user' ? 'Sie' : 'Assistent'), m.role === 'user' ? h('p', { className: 'pre' }, m.content) : markdown(m.content))),
    tools.length ? h('p', { className: 'muted' }, 'Gelesen: ' + tools.join(', ')) : '');
  const proposal = h('div');
  const context = h('p', { className: 'muted' });
  const drawAbout = () => { context.textContent = about ? 'Das Gespräch bezieht sich auf das Projekt „' + about.name + '“.' : ''; };
  // prices are the user's own entry per model: providers do not report them with an answer
  const priceKey = 'pt.ai.price.' + (s.model ?? '');
  const stored = (() => { try { return JSON.parse(localStorage.getItem(priceKey) ?? '{}'); } catch { return {}; } })();
  const price = (value: unknown) => h('input', { type: 'number', min: '0', step: 'any', value: String(value ?? '') });
  const priceIn = price(stored.input), priceOut = price(stored.output);
  const figures = h('p', { role: 'status' });
  const drawUsage = () => {
    const n = (v: number) => v.toLocaleString('de-DE');
    const cost = priceIn.value && priceOut.value ? (used.input * Number(priceIn.value) + used.output * Number(priceOut.value)) / 1e6 : null;
    figures.textContent = `Dieses Gespräch: ${n(used.requests)} Anfragen an den Anbieter, ${n(used.input)} Eingabe- und ${n(used.output)} Ausgabe-Token. `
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
    if (id) {
      const found = await pt['aiChat']!(id);
      chatId = id; messages = found.messages; about = found.about; plan = found.plan; Object.assign(used, found.usage);
    } else await pt['aiDiscard']!();
    await redraw();
  });
  const remove = button('Gespräch löschen', () => run(async () => {
    await pt['aiChatDelete']!(chatId);
    await pt['aiDiscard']!();
    reset();
    await redraw();
  }, '✓ Gespräch gelöscht'), { disabled: true });
  await drawChats();
  const question = h('textarea', { rows: 3, maxLength: 4000 });
  const attach = h('input', { type: 'file', accept: '.png,.jpg,.jpeg,.webp,.pdf,.docx,.xlsx,.pptx,.txt,.md,.csv' });
  const readAttachment = async () => {
    const f = attach.files?.[0];
    if (!f) return undefined;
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
      reader.readAsDataURL(pdf ? new Blob([f], { type: 'application/pdf' }) : f);
    });
    return pdf ? { name: f.name, pdf: data } : { name: f.name, image: data };
  };
  // the answer while it is being written
  const live = h('p', { className: 'card pre', hidden: true });
  pt.onAiText((text) => { live.hidden = false; live.textContent += text; });
  const mode = select([['', 'Standard'], ['deep', 'Gründlich (zweites Modell)'], ['web', 'Im Internet suchen (nur Foundry)']], '');
  const webNote = h('p', { className: 'muted', hidden: true }, 'Nur Ihre Frage wird gesendet, ohne Verlauf und Projektdaten. Die Websuche kann zusätzliche Kosten verursachen, und die Anfrage kann die Azure-Compliance-Grenze verlassen.');
  mode.onchange = () => { webNote.hidden = mode.value !== 'web'; };
  // drag and drop or paste a file instead of choosing it
  const take = (files: FileList | undefined | null, e: Event) => {
    if (!files?.length) return;
    e.preventDefault();
    const one = new DataTransfer();
    one.items.add(files[0]!);
    attach.files = one.files;
    status('Anhang gewählt: ' + files[0]!.name);
  };
  question.ondragover = (e) => e.preventDefault();
  question.ondrop = (e) => take(e.dataTransfer?.files, e);
  question.onpaste = (e) => take(e.clipboardData?.files, e);
  const returns = h('div');
  const send = button('Fragen', () => run(async () => {
    if (busy || !question.value.trim()) return;
    busy = true;
    send.disabled = true;
    live.textContent = '';
    status('Der Assistent arbeitet …');
    try {
      const turn = await pt['aiAsk']!(messages, question.value, about?.uuid, chatId, await readAttachment(), mode.value);
      attach.value = '';
      chatId = turn.chat;
      used.input += turn.usage.input; used.output += turn.usage.output; used.requests += turn.usage.requests;
      drawUsage();
      messages = turn.messages;
      plan = turn.plan;
      offered = turn.file;
      drawFile();
      drawPlan();
      tools.push(...turn.used.map((u: { tool: string; ok: boolean }) => u.tool + (u.ok ? '' : ' (fehlgeschlagen)')));
      question.value = '';
      draw();
      await drawChats();
      status('✓ Antwort erhalten');
    } finally { busy = false; send.disabled = false; live.hidden = true; live.textContent = ''; }
  }), { className: 'primary', disabled: !s.configured || busy });
  draw();
  root.append(h('section', {}, setup), h('section', {}, h('h2', {}, 'Fragen zu Ihren Projekten'),
    h('p', { className: 'muted' }, 'Der Assistent kann Wertänderungen vorschlagen, Projekte ergänzen und neue entwerfen; geschrieben wird erst, wenn Sie bestätigen. Prüfen Sie seine Antworten. Gespräche werden auf diesem Computer gespeichert und sind Teil der Gesamtsicherung.'),
    h('div', { className: 'toolbar' }, chats, remove), context, log, live, proposal, download, field('Ihre Frage', question), field('Anhang (Bild, PDF, Office oder Text, optional)', attach), field('Art der Antwort', mode), webNote,
    h('div', { className: 'toolbar' }, send, button('Abbrechen', () => run(() => pt['aiCancel']!())), button('Neues Gespräch', () => run(async () => { await pt['aiDiscard']!(); reset(); draw(); drawPlan(); drawFile(); drawAbout(); drawUsage(); await drawChats(); })), infoButton, location.hash === '#assistant' ? null : button('Eigenes Fenster', () => run(() => pt['aiWindow']!())),
      button('Delegations-Rücklauf einlesen', () => {
        if (!state.open) return status('Bitte zuerst das Projekt öffnen, aus dem delegiert wurde.');
        returnPanel(returns);
      })), returns, info));
}
