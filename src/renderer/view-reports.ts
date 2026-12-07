// "Berichte": addressee profiles, Excel reports per profile and the risk list of the open project (V2).
import { riskLevel } from '../domain/v2/reporting.js';
import { emptyRelations, LEVELS, REPORT_LIMITS, SECTIONS, type Audience, type Relations, type Risk } from '../domain/v2/relations.js';
import { pt, reload, run, state } from './context.js';
import { button, field, h, select } from './dom.js';
import { tip } from './help.js';

const NONE = '';
const PRIVACY = 'Die Datei enthält die gewählten Daten unverschlüsselt und kann personenbezogene Angaben enthalten. Sie ist keine Zugriffsbeschränkung. Speichern?';

export function reportsView(root: HTMLElement) {
  const open = state.open!, { data } = open;
  const audiences: Audience[] = structuredClone(data.rel?.audiences ?? []);
  const risks: Risk[] = structuredClone(data.rel?.risks ?? []);
  const saved = new Set((data.rel?.audiences ?? []).map((a) => a.id));
  const blocks = data.rel?.blocks ?? [];

  root.append(h('p', { className: 'muted' }, 'Ein Profil legt fest, welche Abschnitte, Felder und Objekte ein Excel-Bericht enthält. Das begrenzt den Inhalt der Datei; es ist keine Zugriffsbeschränkung. ', tip('reports')));

  const audBox = h('div');
  const drawAud = () => {
    audBox.replaceChildren(...audiences.map((a, i) => h('fieldset', {}, h('legend', {}, 'Profil: ' + a.name),
      h('div', { className: 'toolbar' },
        field('Name des Profils', h('input', { type: 'text', value: a.name, maxLength: 80, 'aria-label': 'Name von Profil ' + (i + 1), onchange: (e: Event) => { a.name = (e.target as HTMLInputElement).value.trim(); } })),
        field('Umfang', select([[NONE, '– ganzes Projekt –'], ...blocks.map((b): [string, string] => [b.id, 'Themenblock ' + b.name])], a.block ?? NONE, {
          'aria-label': 'Umfang von Profil ' + (i + 1), onchange: (e: Event) => { const v = (e.target as HTMLSelectElement).value; if (v) a.block = v; else delete a.block; } }))),
      h('fieldset', {}, h('legend', {}, 'Abschnitte'), ...SECTIONS.map((s) => h('label', { className: 'check' },
        h('input', { type: 'checkbox', checked: a.sections.includes(s), 'aria-label': `${s} für Profil ${i + 1}`, onchange: (e: Event) => { a.sections = SECTIONS.filter((x) => (x === s ? (e.target as HTMLInputElement).checked : a.sections.includes(x))); } }), s))),
      h('fieldset', {}, h('legend', {}, 'Felder im Bericht (Objekt-ID und Name sind immer dabei)'), ...data.headers.map((name, col) => (col === data.id || col === data.label ? null : h('label', { className: 'check' },
        h('input', { type: 'checkbox', checked: a.fields.includes(col), 'aria-label': `${name} für Profil ${i + 1}`, onchange: (e: Event) => { a.fields = a.fields.filter((c) => c !== col); if ((e.target as HTMLInputElement).checked) a.fields.push(col); a.fields.sort((x, y) => x - y); } }), name)))),
      h('div', { className: 'toolbar' },
        saved.has(a.id) ? button('Bericht als Excel speichern …', () => run(async () => {
          if (!confirm(PRIVACY)) return;
          if (!(await pt['exportReport']!(open.uuid, a.id))) throw Error('Export abgebrochen.');
        }, '✓ Bericht gespeichert'), { 'aria-label': 'Bericht als Excel speichern für ' + a.name }) : h('span', { className: 'muted' }, 'Erst speichern, dann exportieren.'),
        button('Profil entfernen', () => { audiences.splice(i, 1); drawAud(); }, { 'aria-label': 'Profil entfernen ' + a.name })))));
  };
  root.append(h('section', { id: 'audiences' }, h('h2', {}, 'Adressaten und Berichte'), audBox,
    button('+ Profil', () => {
      if (audiences.length >= REPORT_LIMITS.audiences) throw Error('Zu viele Profile.');
      let n = audiences.length; let id: string; do id = 'A' + ++n; while (audiences.some((a) => a.id === id));
      audiences.push({ id, name: 'Neues Profil ' + n, sections: ['Kennzahlen', 'Objekte'], fields: [] });
      drawAud();
    })));

  const riskBox = h('div');
  const drawRisks = () => {
    riskBox.replaceChildren(...risks.map((k, i) => h('div', { className: 'toolbar' }, h('strong', {}, k.id),
      field('Risiko', h('input', { type: 'text', value: k.risk, maxLength: REPORT_LIMITS.text, 'aria-label': 'Risiko ' + k.id, onchange: (e: Event) => { k.risk = (e.target as HTMLInputElement).value; } })),
      field('Wahrscheinlichkeit', select(LEVELS.map((l): [string, string] => [l, l]), k.probability, { 'aria-label': 'Wahrscheinlichkeit von ' + k.id, onchange: (e: Event) => { k.probability = (e.target as HTMLSelectElement).value; drawRisks(); } })),
      field('Auswirkung', select(LEVELS.map((l): [string, string] => [l, l]), k.impact, { 'aria-label': 'Auswirkung von ' + k.id, onchange: (e: Event) => { k.impact = (e.target as HTMLSelectElement).value; drawRisks(); } })),
      h('span', { className: riskLevel(k) === 'hoch' ? 'pill bad' : 'pill' }, 'Stufe ' + riskLevel(k)),
      field('Maßnahme', h('input', { type: 'text', value: k.measure, maxLength: REPORT_LIMITS.text, 'aria-label': 'Maßnahme zu ' + k.id, onchange: (e: Event) => { k.measure = (e.target as HTMLInputElement).value; } })),
      field('Verantwortlich', h('input', { type: 'text', value: k.owner, maxLength: REPORT_LIMITS.text, 'aria-label': 'Verantwortlich für ' + k.id, onchange: (e: Event) => { k.owner = (e.target as HTMLInputElement).value; } })),
      button('Risiko entfernen', () => { risks.splice(i, 1); drawRisks(); }, { 'aria-label': 'Risiko entfernen ' + k.id }))));
  };
  root.append(h('section', { id: 'risks' }, h('h2', {}, 'Risiken'), riskBox,
    button('+ Risiko', () => {
      if (risks.length >= REPORT_LIMITS.risks) throw Error('Zu viele Risiken.');
      let n = risks.length; let id: string; do id = 'R' + ++n; while (risks.some((k) => k.id === id));
      risks.push({ id, risk: 'Neues Risiko', probability: 'Mittel', impact: 'Mittel', measure: '', owner: '' });
      drawRisks();
    })));
  drawAud(); drawRisks();

  const merged = (): Relations | null => {
    const rel: Relations = structuredClone(data.rel) ?? emptyRelations();
    if (audiences.length) rel.audiences = audiences; else delete rel.audiences;
    if (risks.length) rel.risks = risks; else delete rel.risks;
    return rel.blocks.length || rel.links.length || rel.plan || rel.agile || rel.audiences || rel.risks || rel.mgmt ? rel : null;
  };
  root.append(h('div', { className: 'toolbar' },
    button('Berichtseinstellungen speichern', () => run(async () => { await pt['setRelations']!(open.uuid, open.revision, merged()); await reload(); }, '✓ Berichtseinstellungen gespeichert'), { className: 'primary' })));
}
