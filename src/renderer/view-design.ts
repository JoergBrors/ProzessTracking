// Assistant: the requirements form and the preview of a generic design. Answers are checked and stored by the service.
import { pt, run, status } from './context.js';
import { button, h, select, table } from './dom.js';

export interface Question { id: string; question: string; category: string; background: string; type: string; options: string[]; default: string; priority: string; status: string; answer: string; showIf?: { question: string; equals: string[] } }
export interface Dialog { id: string; requirements: Question[] }

/** `done` sends the next message to the assistant once everything needed is stored. */
export function dialogForm(dialog: Dialog | null, done: () => void): HTMLElement {
  const holder = h('div');
  if (!dialog?.requirements.length) return holder;
  let current: Dialog = dialog;
  const draw = (open: boolean) => {
    const values = new Map<string, () => string>(), setters = new Map<string, (v: string) => void>(), rows = new Map<string, HTMLElement>(), errors = new Map<string, HTMLElement>(), suggested = new Set<string>();
    const shown = (q: Question) => !q.showIf || (values.get(q.showIf.question)?.() ?? '').split('\n').some((a) => q.showIf!.equals.includes(a));
    const refresh = () => current.requirements.forEach((q) => { rows.get(q.id)!.hidden = !shown(q); });
    const control = (q: Question): HTMLElement => {
      if (q.type === 'multi') {
        const boxes = q.options.map((o) => h('input', { type: 'checkbox', value: o, checked: q.answer.split('\n').includes(o) }));
        values.set(q.id, () => boxes.filter((b) => b.checked).map((b) => b.value).join('\n'));
        setters.set(q.id, (v) => boxes.forEach((b) => { b.checked = v.split('\n').includes(b.value); }));
        return h('div', { role: 'group', 'aria-label': q.question }, ...boxes.map((b) => h('label', { className: 'check' }, b, ' ' + b.value)));
      }
      if (q.type === 'daterange') {
        const [from, to] = [0, 1].map((i) => h('input', { type: 'date', value: q.answer.split('\n')[i] ?? '', 'aria-label': `${q.question}: ${i ? 'Ende' : 'Beginn'}` }));
        values.set(q.id, () => [from!.value, to!.value].filter(Boolean).join('\n'));
        setters.set(q.id, (v) => { [from!.value, to!.value] = [v.split('\n')[0] ?? '', v.split('\n')[1] ?? '']; });
        return h('div', { className: 'two' }, from!, to!);
      }
      const input = q.type === 'single' || q.type === 'yesno' ? select([['', 'offen'], ...(q.type === 'yesno' ? ['Ja', 'Nein'] : q.options).map((o): [string, string] => [o, o])], q.answer)
        : q.type === 'longtext' || q.type === 'list' ? h('textarea', { rows: 3, value: q.answer })
          : h('input', { type: q.type === 'date' ? 'date' : ['integer', 'decimal', 'duration', 'percent'].includes(q.type) ? 'number' : 'text', step: 'any', value: q.answer });
      input.setAttribute('aria-label', q.question);
      input.addEventListener('change', () => { suggested.delete(q.id); refresh(); });
      values.set(q.id, () => input.value.trim());
      setters.set(q.id, (v) => { input.value = v; });
      return input;
    };
    const categories = [...new Set(current.requirements.map((q) => q.category))];
    const groups = categories.map((c) => h('fieldset', {}, h('legend', {}, c), ...current.requirements.filter((q) => q.category === c).map((q) => {
      const error = h('p', { className: 'error', role: 'alert', hidden: q.status !== 'CONFLICTING' }, q.status === 'CONFLICTING' ? 'Widerspruch zu einer anderen Angabe: bitte prüfen.' : '');
      errors.set(q.id, error);
      const row = h('div', { className: 'question' }, h('p', {}, h('strong', {}, q.question), q.priority === 'REQUIRED' ? ' (Pflicht)' : ''),
        q.background ? h('p', { className: 'muted small' }, q.background) : null, control(q),
        q.default ? h('p', { className: 'muted small' }, 'Vorschlag: ' + q.default.replace(/\n/g, ', ')) : null, error);
      rows.set(q.id, row);
      return row;
    })));
    refresh();
    const left = current.requirements.filter((q) => q.status === 'OPEN' || q.status === 'CONFLICTING').length;
    const save = button('Antworten speichern und weiter', () => run(async () => {
      let failed = 0;
      for (const q of current.requirements) {
        if (!shown(q)) continue;
        const value = values.get(q.id)!();
        const error = errors.get(q.id)!;
        error.hidden = true;
        if (value === q.answer && q.status !== 'OPEN') continue;
        try {
          if (!value && q.priority === 'REQUIRED') throw Error('Diese Angabe wird gebraucht.');
          current = (await pt['aiAnswer']!(current.id, q.id, value, !value ? 'skip' : suggested.has(q.id) ? 'default' : 'answer')).dialog;
        } catch (e) { failed++; error.textContent = (e as Error).message; error.hidden = false; }
      }
      if (failed) return status(`${failed} Angaben bitte prüfen`);
      draw(false);
      done();
    }), { className: 'primary' });
    const suggest = button('Vorschläge übernehmen', () => {
      for (const q of current.requirements) if (q.default && !values.get(q.id)!()) { setters.get(q.id)!(q.default); suggested.add(q.id); }
      refresh();
    });
    const details = h('details', { className: 'card', open }, h('summary', {}, `Anforderungen: ${current.requirements.length - left} von ${current.requirements.length} geklärt`), ...groups,
      h('p', { className: 'muted' }, 'Leere freiwillige Angaben gelten als übersprungen. Sie können Antworten später ändern oder auch einfach im Gespräch antworten.'),
      h('div', { className: 'toolbar' }, save, suggest));
    holder.replaceChildren(details);
  };
  draw(dialog.requirements.some((q) => q.status === 'OPEN' || q.status === 'CONFLICTING'));
  return holder;
}

export interface DesignPreview {
  name: string; type: string; goal: string; objects: number; demo: boolean; headers: string[]; sample: string[][]; violations: number;
  fields: { name: string; group: string; type: string; mandatory: boolean; values: string; help: string }[];
  steps: { name: string; group: string; required: boolean; after: string[]; gates: string[] }[];
  planning: { kind: string; object: string; text: string }[]; risks: { risk: string; probability: string; impact: string }[];
  assumptions: string[]; questions: string[]; unsupported: string[]; coverage: { requirement: string; elements: string[] }[];
}
const TYPES: Record<string, string> = { classic: 'Klassisches Projekt', process: 'Prozessprojekt', agile: 'Agiles Projekt', hybrid: 'Hybrides Projekt', template: 'Vorlage' };

export function designPreview(p: DesignPreview, revision: number, actions: HTMLElement): HTMLElement {
  const notes = (title: string, items: string[]) => (items.length ? [h('h4', {}, title), h('ul', {}, ...items.map((x) => h('li', {}, x)))] : []);
  const part = (title: string, head: string[], rows: string[][], open = false) => (rows.length ? h('details', { open }, h('summary', {}, `${title} (${rows.length})`), table(head, rows, title)) : null);
  return h('div', { className: 'card' }, h('h3', {}, `Projektentwurf: ${p.name}`),
    h('p', {}, `${TYPES[p.type] ?? p.type} · ${p.objects} Objekte · ${p.fields.length} Felder · ${p.steps.length} Prozessschritte · Entwurfsrevision ${revision}`),
    h('p', {}, p.goal),
    p.demo ? h('p', { className: 'muted' }, 'Demoversion: Alle Werte sind erfunden.') : null,
    ...notes('Nicht umsetzbar', p.unsupported),
    part('Prozessschritte', ['Gruppe', 'Schritt', 'Pflicht', 'Erst nach', 'Bedingungen'], p.steps.map((s) => [s.group || '–', s.name, s.required ? 'ja' : 'nein', s.after.join(', ') || '–', s.gates.join('; ') || '–']), true),
    part('Felder', ['Gruppe', 'Feld', 'Typ', 'Pflicht', 'Werte', 'Hilfe'], p.fields.map((f) => [f.group || '–', f.name, f.type, f.mandatory ? 'ja' : '', f.values, f.help])),
    part('Objekte (die ersten)', p.headers, p.sample),
    part('Meilensteine, Kosten und Board', ['Art', 'Objekt', 'Angabe'], p.planning.map((l) => [l.kind, l.object || '–', l.text])),
    part('Risiken', ['Risiko', 'Wahrscheinlichkeit', 'Auswirkung'], p.risks.map((r) => [r.risk, r.probability, r.impact])),
    part('Abgedeckte Anforderungen', ['Anforderung', 'Umgesetzt durch'], p.coverage.map((c) => [c.requirement, c.elements.join(', ')])),
    ...notes('Offene Fragen', p.questions), ...notes('Annahmen', p.assumptions),
    p.violations ? h('p', { className: 'muted' }, `${p.violations} vorhandene Werte verletzen die Regeln und werden nach der Anlage als Hinweise gezeigt.`) : null,
    h('p', { className: 'muted' }, 'Noch ist nichts angelegt. Zum Ändern schreiben Sie, was anders sein soll.'),
    actions);
}
