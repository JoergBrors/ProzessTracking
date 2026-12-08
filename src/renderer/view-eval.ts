// Assistant: check a chosen model with a few fictional requests, to compare models before relying on one.
import { pt, run, status } from './context.js';
import { button, field, h, table } from './dom.js';
import { ensureConsent } from './consent.js';

const CASES = 4;
interface Result { name: string; expected: string; model: string; passed: boolean; tools: string; input: number; output: number; seconds: number; problem: string }
const results: Result[] = [];

export function evalPanel(configured: boolean, current: string): HTMLElement {
  const models = h('datalist', { id: 'ai-eval-models' });
  const model = h('input', { value: current });
  model.setAttribute('list', 'ai-eval-models');
  const out = h('div'), progress = h('p', { role: 'status' });
  let stop = false;
  const draw = () => out.replaceChildren(...(results.length ? [table(['Modell', 'Prüffall', 'Ergebnis', 'Erwartet', 'Werkzeuge', 'Token Ein/Aus', 'Sekunden'],
    results.map((r) => [r.model, r.name, r.passed ? 'bestanden' : 'nicht bestanden' + (r.problem ? ': ' + r.problem : ''), r.expected, r.tools || '–', `${r.input} / ${r.output}`, String(r.seconds)]), 'Ergebnisse der Modellprüfung')] : []));
  const start = button('Prüfung starten', () => run(async () => {
    const chosen = model.value.trim();
    if (!chosen) return status('Bitte ein Modell angeben');
    if (!(await ensureConsent({}))) return;
    start.disabled = true;
    stop = false;
    try {
      for (let i = 0; i < CASES && !stop; i++) {
        progress.textContent = `${chosen}: Prüffall ${i + 1} von ${CASES} läuft …`;
        const r: Result = await pt['aiEval']!(chosen, i);
        // a repeated check of the same model replaces its former line
        const at = results.findIndex((x) => x.model === r.model && x.name === r.name);
        if (at < 0) results.push(r); else results[at] = r;
        draw();
      }
      const mine = results.filter((x) => x.model === chosen);
      progress.textContent = `${chosen}: ${mine.filter((x) => x.passed).length} von ${mine.length} Prüffällen bestanden`;
    } finally { start.disabled = false; }
  }), { className: 'primary', disabled: !configured });
  const list = button('Modelle abrufen', () => run(async () => {
    if (!(await ensureConsent({}))) return;
    const found = await pt['aiModels']!();
    models.replaceChildren(...found.models.map((m: string) => h('option', { value: m })));
    progress.textContent = found.models.length ? `${found.models.length} Modelle zur Auswahl` : 'Die Modelle lassen sich nicht abfragen: bitte den Namen eintragen.';
    // an emptied field shows the whole list
    if (found.models.length) { model.value = ''; model.focus(); }
  }), { disabled: !configured });
  draw();
  return h('details', { className: 'group' }, h('summary', {}, 'Modell prüfen'),
    h('p', { className: 'muted' }, 'Vier erfundene Aufträge gehen an den eingerichteten Anbieter. Ihre Projekte werden dabei weder gelesen noch gesendet, und nichts wird angelegt. Die Anfragen kosten wie normale Fragen, der Prozessentwurf am meisten.'),
    field('Modell für die Prüfung', model), models,
    h('div', { className: 'toolbar' }, list, start, button('Prüfung abbrechen', () => run(async () => { stop = true; await pt['aiCancel']!(); }))),
    progress, out);
}
