// Assistant: the requirements form and the preview of a generic design. Answers are checked and stored by the service.
import { pt, run, status } from './context.js';
import { button, h, select, table } from './dom.js';

export interface Question { id: string; question: string; category: string; background: string; type: string; options: string[]; default: string; priority: string; status: string; answer: string; showIf?: { question: string; equals: string[] }; columns?: string[]; affects?: string[]; history?: { answer: string }[] }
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
      const input = ['single', 'yesno', 'project', 'template', 'resource'].includes(q.type) ? select([['', 'offen'], ...(q.type === 'yesno' ? ['Ja', 'Nein'] : q.options).map((o): [string, string] => [o, o])], q.answer)
        : ['longtext', 'list', 'group'].includes(q.type) ? h('textarea', { rows: 3, value: q.answer, placeholder: q.columns ? 'je Zeile: ' + q.columns.join(' | ') : '' })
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
        q.default ? h('p', { className: 'muted small' }, 'Vorschlag: ' + q.default.replace(/\n/g, ', ')) : null,
        q.affects?.length ? h('p', { className: 'muted small' }, 'Umgesetzt durch: ' + q.affects.join(', ')) : null,
        q.history?.some((x) => x.answer) ? h('p', { className: 'muted small' }, 'Frühere Antworten: ' + q.history.filter((x) => x.answer).map((x) => x.answer.replace(/\n/g, ', ')).join(' → ')) : null, error);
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

const SVG = 'http://www.w3.org/2000/svg';
/** Steps in columns by their depth; a line leads from each predecessor to its successor. The table says the same in text. */
function graph(steps: DesignPreview['steps']): HTMLElement | null {
  const linked = steps.filter((s) => s.after.length || steps.some((x) => x.after.includes(s.name)));
  if (!linked.length) return null;
  const depth = new Map<string, number>();
  const of = (name: string): number => depth.get(name) ?? depth.set(name, 0).set(name, Math.max(0, ...(steps.find((s) => s.name === name)?.after ?? []).map((a) => of(a) + 1))).get(name)!;
  const rows: number[] = [], at = new Map<string, [number, number]>();
  for (const s of linked) { const x = of(s.name); at.set(s.name, [x * 220 + 4, (rows[x] = (rows[x] ?? -1) + 1) * 38 + 4]); }
  const make = (tag: string, attributes: Record<string, string | number>, content = '') => {
    const e = document.createElementNS(SVG, tag);
    for (const [k, v] of Object.entries(attributes)) e.setAttribute(k, String(v));
    e.textContent = content;
    return e;
  };
  const width = rows.length * 220, height = (Math.max(...rows.filter((n) => n !== undefined)) + 1) * 38 + 8;
  const svg = make('svg', { width, height, role: 'img', 'aria-label': 'Abhängigkeiten der Prozessschritte' });
  for (const s of linked) for (const a of s.after) { const [x1, y1] = at.get(a)!, [x2, y2] = at.get(s.name)!; svg.append(make('line', { x1: x1 + 190, y1: y1 + 15, x2, y2: y2 + 15, class: 'edge' })); }
  for (const s of linked) {
    const [x, y] = at.get(s.name)!, name = make('text', { x: x + 6, y: y + 19, class: 'node-text' }, s.name.length > 28 ? s.name.slice(0, 27) + '…' : s.name);
    name.append(make('title', {}, s.name));
    svg.append(make('rect', { x, y, width: 190, height: 30, rx: 4, class: 'node' }), name);
  }
  const box = h('div', { className: 'scroll', tabIndex: 0 });
  box.append(svg);
  return h('details', {}, h('summary', {}, 'Abhängigkeiten als Bild'), box);
}

/** Changes of the draft without the assistant; every change is a new, checked revision. */
function editor(p: DesignPreview, draft: Record<string, any>, change: (patch: object) => void): HTMLElement {
  const name = h('input', { value: p.name }), aim = h('textarea', { rows: 2, value: p.goal });
  const chosen = select([['', '–'], ...p.fields.map((f): [string, string] => [f.name, f.name])], '');
  const detail = h('div');
  chosen.addEventListener('change', () => {
    const f = (draft['fields'] as any[]).find((x) => x.name === chosen.value);
    const step = p.steps.find((s) => s.name === chosen.value), shown = p.fields.find((x) => x.name === chosen.value);
    if (!shown) return detail.replaceChildren();
    const lines = (v: string) => v.split(',').map((x) => x.trim()).filter(Boolean);
    if (step) {
      const required = h('input', { type: 'checkbox', checked: step.required });
      const after = h('input', { value: step.after.join(', ') });
      const gates: any[] = (f?.gates ?? []).map((g: object) => ({ ...g }));
      const days = gates.filter((g) => g.whenDate !== undefined).map((g) => {
        const input = h('input', { type: 'number', min: '0', value: String(g.days) });
        input.addEventListener('change', () => { g.days = Number(input.value); });
        return h('label', {}, `Tage vor ${g.whenDate}, ab denen ${g.field} geprüft wird`, input);
      });
      const drop = gates.map((g) => h('input', { type: 'checkbox' }));
      return detail.replaceChildren(h('label', { className: 'check' }, required, ' Pflichtschritt'), h('label', {}, 'Erst nach (Schritte, mit Komma getrennt)', after), ...days,
        ...gates.map((_, i) => h('label', { className: 'check' }, drop[i]!, ` Bedingung entfernen: ${step.gates[i]}`)),
        button('Regeln als neue Revision prüfen', () => change({ fields: [{ name: chosen.value, role: 'step', required: required.checked, after: lines(after.value), gates: gates.filter((_, i) => !drop[i]!.checked) }] })));
    }
    const type = select([['', 'ohne Typ'], ...['Text', 'Langtext', 'Zahl', 'Währung', 'Prozent', 'Datum', 'Ja/Nein', 'Einzelauswahl', 'Mehrfachauswahl', 'URL', 'E-Mail'].map((t): [string, string] => [t, t])], f?.type ?? '');
    const mandatory = h('input', { type: 'checkbox', checked: shown.mandatory }), values = h('input', { value: (f?.values ?? []).join(', ') }), help = h('textarea', { rows: 2, value: shown.help });
    detail.replaceChildren(h('label', {}, 'Feldtyp', type), h('label', { className: 'check' }, mandatory, ' Pflichtfeld'), h('label', {}, 'Auswahlwerte (mit Komma getrennt)', values), h('label', {}, 'Hilfetext', help),
      button('Feld als neue Revision prüfen', () => change({ fields: [{ name: chosen.value, type: type.value || undefined, mandatory: mandatory.checked, values: lines(values.value), help: help.value }] })));
  });
  const fresh = h('input'), role = select([['data', 'Datenfeld'], ['step', 'Prozessschritt']], 'data');
  const steps = select([['', '–'], ...p.steps.map((s): [string, string] => [s.name, s.name])], ''), source = select([['', '–'], ...p.fields.map((f): [string, string] => [f.name, f.name])], '');
  const op = select([['filled', 'ist ausgefüllt'], ['equals', 'ist gleich'], ['done', 'ist erledigt'], ['positive', 'ist größer 0']], 'filled'), expected = h('input');
  const date = select([['', 'immer'], ...p.fields.filter((f) => f.type === 'Datum').map((f): [string, string] => [f.name, 'vor ' + f.name])], ''), days = h('input', { type: 'number', min: '0', value: '5' });
  const additions = h('details', {}, h('summary', {}, 'Neues Feld oder neue Bedingung'),
    h('label', {}, 'Name des neuen Felds', fresh), h('label', {}, 'Art', role),
    h('div', { className: 'toolbar' }, button('Feld hinzufügen', () => {
      if (!fresh.value.trim() || p.headers.includes(fresh.value.trim())) return status('Bitte einen neuen Namen angeben');
      change({ fields: [{ name: fresh.value.trim(), role: role.value }] });
    })),
    h('label', {}, 'Schritt mit der Bedingung', steps), h('label', {}, 'Geprüftes Feld', source), h('label', {}, 'Bedingung', op), h('label', {}, 'Erwarteter Wert', expected),
    h('label', {}, 'Gilt', date), h('label', {}, 'Tage davor', days),
    h('div', { className: 'toolbar' }, button('Bedingung hinzufügen', () => {
      if (!steps.value || !source.value) return status('Bitte Schritt und Feld wählen');
      const former = (draft['fields'] as any[]).find((x) => x.name === steps.value)?.gates ?? [];
      const gate = { field: source.value, op: op.value, ...(op.value === 'equals' ? { expected: expected.value } : {}), ...(date.value ? { whenDate: date.value, days: Number(days.value) } : {}) };
      change({ fields: [{ name: steps.value, role: 'step', gates: [...former, gate] }] });
    })));
  const object = h('input'), field = select([['', '–'], ...p.headers.map((x): [string, string] => [x, x])], ''), value = h('input');
  return h('details', {}, h('summary', {}, 'Entwurf bearbeiten'),
    h('label', {}, 'Projektname', name), h('label', {}, 'Ziel', aim),
    h('div', { className: 'toolbar' }, button('Änderungen als neue Revision prüfen', () => change({ name: name.value, goal: aim.value }))),
    h('label', {}, 'Feld oder Schritt', chosen), detail,
    h('div', { className: 'toolbar' }, button('Aus dem Entwurf entfernen', () => { if (chosen.value) change({ removeFields: [chosen.value] }); })),
    additions,
    h('label', {}, 'Objekt-ID', object), h('label', {}, 'Feld des Objekts', field), h('label', {}, 'Wert des Objekts', value),
    h('div', { className: 'toolbar' }, button('Wert als neue Revision prüfen', () => {
      if (!object.value.trim() || !field.value) return status('Bitte Objekt-ID und Feld angeben');
      const all = draft['overrides'] ?? {};
      change({ overrides: { ...all, [object.value.trim()]: { ...all[object.value.trim()], [field.value]: value.value } } });
    })));
}

export function designPreview(p: DesignPreview, revision: number, actions: HTMLElement, changes: { kind: string; added: string[]; removed: string[] }[] = [], change?: (patch: object) => void, draft: Record<string, any> = {}): HTMLElement {
  const notes = (title: string, items: string[]) => (items.length ? [h('h4', {}, title), h('ul', {}, ...items.map((x) => h('li', {}, x)))] : []);
  const part = (title: string, head: string[], rows: string[][], open = false) => (rows.length ? h('details', { open }, h('summary', {}, `${title} (${rows.length})`), table(head, rows, title)) : null);
  return h('div', { className: 'card' }, h('h3', {}, `Projektentwurf: ${p.name}`),
    h('p', {}, `${TYPES[p.type] ?? p.type} · ${p.objects} Objekte · ${p.fields.length} Felder · ${p.steps.length} Prozessschritte · Entwurfsrevision ${revision}`),
    h('p', {}, p.goal),
    p.demo ? h('p', { className: 'muted' }, 'Demoversion: Alle Werte sind erfunden.') : null,
    ...notes('Nicht umsetzbar', p.unsupported),
    changes.length ? part('Änderungen zur vorigen Revision', ['Bereich', 'Neu', 'Entfallen'], changes.map((c) => [c.kind, c.added.join(', ') || '–', c.removed.join(', ') || '–']), true) : null,
    graph(p.steps),
    change ? editor(p, draft, change) : null,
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
