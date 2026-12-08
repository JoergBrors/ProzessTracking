// Reference scenarios of docs/v3/ki-definition.md, with fictional data and a simulated provider.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ne4 } from '../fixtures/ne4-design.mjs';
import { violations } from '../../dist/domain/rules.js';
import { layoutFields } from '../../dist/domain/schema-ops.js';
import { buildDesign, patchDesign } from '../../dist/domain/v2/design.js';
import { buildDraft } from '../../dist/domain/v2/draft.js';
import { addQuestions, answer, impact, newDialog } from '../../dist/domain/v2/requirements.js';
import { AppService } from '../../dist/service/app-service.js';
import { ask, slim } from '../../dist/service/ai/assistant.js';
import { capabilities } from '../../dist/service/ai/capabilities.js';
import { createMcpServer } from '../../dist/service/ai/mcp.js';

const TODAY = '2027-03-01';
const col = (d, name) => d.headers.indexOf(name);
const broken = (d, changes) => { const row = d.rows[0].slice(); for (const [k, v] of Object.entries(changes)) row[col(d, k)] = v; return violations(d, row, TODAY).length > 0; };
const gate = (field, expected) => ({ field, op: 'equals', expected });
const list = (name, values) => ({ name, type: 'Einzelauswahl', values });
const process_ = (name, fields, count, extra = {}) => ({ name, type: 'process', goal: 'Fiktiv', fields, generate: { count, prefix: 'O-', label: name }, ...extra });
function temp(t) {
  const dir = mkdtempSync(join(tmpdir(), 'pt-scen-'));
  const service = new AppService(dir, 60_000);
  t.after(() => { service.close(); rmSync(dir, { recursive: true, force: true }); });
  const proposals = [];
  const mcp = createMcpServer(service, 'test', (p) => proposals.push(p));
  const call = (name, args) => { const r = mcp({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } }).result; return { error: r.isError, body: JSON.parse(r.content[0].text) }; };
  return { dir, service, proposals, call, mcp };
}

test('E2E-001 classic project: renovating a floor', () => {
  const { data } = buildDraft({ name: 'Boden Gartenhaus', goal: 'Neuer Boden', tasks: [{ key: 'a', title: 'Aufmaß', phase: 'Planung', days: 1 }, { key: 'b', title: 'Material', phase: 'Beschaffung', days: 2, dependsOn: ['a'] }, { key: 'c', title: 'Verlegen', phase: 'Ausführung', days: 2, dependsOn: ['b'] }] }, TODAY);
  assert.equal(data.rows.length, 3);
  assert.equal(data.rel.links.length, 2);
});

test('E2E-002 NE4 demo version has differing, invented states', () => {
  const input = ne4();
  input.demo = true;
  input.generate.values['Genehmigung Eigentümer'] = { cycle: ['erteilt', 'offen', 'verweigert'] };
  input.generate.values['Adresse erfasst'] = { cycle: ['Erledigt', 'In Bearbeitung', 'Offen'] };
  const { data, preview } = buildDesign(input, TODAY);
  assert.equal(preview.demo, true);
  assert.equal(new Set(data.rows.map((r) => r[col(data, 'Adresse erfasst')])).size, 3);
});

test('E2E-003 onboarding of 500 customers', () => {
  const { data } = buildDesign(process_('Onboarding', [list('Vertrag', ['offen', 'unterschrieben']), { name: 'Konto angelegt', role: 'step', gates: [gate('Vertrag', 'unterschrieben')] }, { name: 'Schulung', role: 'step', after: ['Konto angelegt'] }], 500), TODAY);
  assert.equal(data.rows.length, 500);
  assert.ok(broken(data, { 'Konto angelegt': 'Erledigt' }));
  assert.ok(!broken(data, { 'Konto angelegt': 'Erledigt', Vertrag: 'unterschrieben' }));
});

test('E2E-004 permits for 200 sites run in parallel and block only their own step', () => {
  const { data } = buildDesign(process_('Genehmigungen', [list('Baurecht', ['offen', 'erteilt']), list('Umwelt', ['offen', 'erteilt']), { name: 'Bauen', role: 'step', gates: [gate('Baurecht', 'erteilt')] }, { name: 'Roden', role: 'step', gates: [gate('Umwelt', 'erteilt')] }], 200), TODAY);
  assert.ok(!broken(data, { Bauen: 'Erledigt', Baurecht: 'erteilt' }));
  assert.ok(broken(data, { Roden: 'Erledigt', Baurecht: 'erteilt' }));
});

test('E2E-005 Scrum with three teams and six sprints', () => {
  const sprints = Array.from({ length: 6 }, (_, i) => ({ goal: 'Sprint ' + (i + 1), start: `2027-0${i + 3}-01`, end: `2027-0${i + 3}-14`, tasks: [`S-00${i + 1}`] }));
  const { data } = buildDesign({ name: 'Scrum', type: 'agile', goal: 'Fiktiv', fields: [list('Team', ['Rot', 'Blau', 'Grün']), { name: 'Status', role: 'step' }],
    generate: { count: 12, prefix: 'S-', label: 'Story', values: { Team: { cycle: ['Rot', 'Blau', 'Grün'] } } },
    board: { statusField: 'Status', columns: [{ name: 'Offen' }, { name: 'In Bearbeitung', wip: 3 }, { name: 'Erledigt', done: true }] }, sprints }, TODAY);
  assert.equal(data.rel.agile.sprints.length, 6);
});

test('E2E-006 rollout to 80 sites in waves with resource master data', () => {
  const { data } = buildDesign(process_('Rollout', [{ name: 'Installiert', role: 'step', width: 'wide' }], 80, { resources: [{ name: 'Team Nord', capacity: 400, rate: 60 }], objects: [{ values: { 'Objekt-ID': 'Pilot' }, resources: ['Team Nord'] }] }), TODAY);
  assert.equal(data.rows.length, 81);
  assert.deepEqual(data.rel.mgmt.resources, [{ id: 'RS1', name: 'Team Nord', capacity: 400, rate: 60 }]);
  assert.equal(data.layout.find((x) => x.col === col(data, 'Installiert')).width, 'wide');
});

test('E2E-012 contradictions are refused or marked', () => {
  assert.throws(() => buildDesign(process_('X', [{ name: 'A', role: 'step', gates: [{ field: 'A', op: 'filled', days: 5 }] }], 1), TODAY), /whenDate|Feld/);
  let d = addQuestions(newDialog('d', 'T', 'PROCESS_CREATE', TODAY), [{ id: 'a', question: 'Beginn?', type: 'daterange' }]).dialog;
  assert.throws(() => answer(d, 'a', '2027-05-02\n2027-05-01'), /Ende liegt vor/);
});

test('E2E-013 100, 500 and 1000 objects are created and listed', (t) => {
  const { service, call, proposals } = temp(t);
  for (const count of [100, 500, 1000]) {
    const start = Date.now();
    assert.equal(call('project_design', process_('Menge ' + count, [{ name: 'A', role: 'step' }], count)).error, false);
    const p = proposals.at(-1);
    service.createDesign(p.draft, p.dialog, p.revision);
    service.overview();
    assert.ok(Date.now() - start < 30_000, String(count));
  }
});

test('E2E-014 both provider protocols can build a draft through the tools', async (t) => {
  const { mcp, proposals } = temp(t);
  const args = JSON.stringify(process_('Vertrag', [{ name: 'A', role: 'step' }], 2));
  const reply = (body) => new Response(JSON.stringify(body));
  for (const [kind, first, last] of [
    ['openai', { output: [{ type: 'function_call', call_id: 'c', name: 'project_design', arguments: args }] }, { output: [{ type: 'message', content: [{ type: 'output_text', text: 'fertig' }] }] }],
    ['gemini', { choices: [{ message: { tool_calls: [{ id: 'c', type: 'function', function: { name: 'project_design', arguments: args } }] } }] }, { choices: [{ message: { content: 'fertig' } }] }],
  ]) {
    let n = 0;
    const turn = await ask({ fetcher: async () => reply(n++ ? last : first), profile: { kind }, secret: { value: 'erfunden', type: 'key' }, model: 'm', mcp }, [], 'Entwirf ein Prozessprojekt');
    assert.equal(turn.text, 'fertig', kind);
    assert.equal(proposals.at(-1).preview.objects, 2, kind);
  }
});

test('E2E-015 a template for building permit reviews has no objects', () => {
  const { data } = buildDesign({ name: 'Bauantragsprüfung', type: 'template', goal: 'Fiktiv', fields: [list('Vollständigkeit', ['offen', 'vollständig']), { name: 'Fachprüfung', role: 'step', gates: [gate('Vollständigkeit', 'vollständig')] }] }, TODAY);
  assert.equal(data.rows.length, 0);
});

test('E2E-016 what is not supported is named, not imitated', () => {
  assert.ok(capabilities([]).notSupported.some((x) => /ODER/.test(x)));
  assert.throws(() => buildDesign(process_('X', [{ name: 'F', type: 'Datum' }, { name: 'A', role: 'step', gates: [{ field: 'F', op: 'oder' }] }], 1), TODAY), /op ist/);
});

test('draft in stages, compare, operation log, impact, choices from the application', (t) => {
  const { service, call, proposals } = temp(t);
  service.createDemo('Vorhanden');
  const asked = call('requirements_ask', { questions: [
    { id: 'p', question: 'Welches Projekt dient als Muster?', type: 'project' },
    { id: 'w', question: 'Welche Wellen?', type: 'group', columns: ['Name', 'Anzahl'] },
    { id: 'n', question: 'Nachfrage?', showIf: { question: 'p', equals: ['Vorhanden'] } }] });
  const dialog = asked.body.dialog;
  assert.deepEqual(service.dialog(dialog).requirements[0].options, ['Vorhanden']);
  assert.equal(call('requirements_answer', { dialog, answers: [{ id: 'w', value: 'Welle 1' }] }).error, true);
  call('requirements_answer', { dialog, answers: [{ id: 'w', value: 'Welle 1 | 20' }, { id: 'p', value: 'Vorhanden' }] });
  assert.deepEqual(impact(service.dialog(dialog), 'p').questions, ['n']);
  call('project_design', { ...process_('Stufen', [{ name: 'A', role: 'step' }], 2, { coverage: [{ requirement: 'w', elements: ['A'] }] }), dialog });
  const second = call('draft_update', { dialog, patch: { fields: [{ name: 'B', role: 'step', after: ['A'] }] } });
  assert.equal(second.body.draftRevision, 2);
  assert.ok(second.body.changes.some((c) => c.added.includes('B')));
  assert.equal(call('draft_update', { dialog, patch: { removeFields: ['A'] } }).error, true);
  assert.deepEqual(call('operation_status', { dialog }).body.operations.map((o) => o.ok), [true, true, false]);
  assert.throws(() => patchDesign({ fields: [] }, { removeFields: ['x'] }), /gibt es nicht/);
  const p = proposals.filter((x) => x.kind === 'design').at(-1);
  service.createDesign(p.draft, dialog, p.revision);
  const uuid = service.dialog(dialog).project;
  assert.ok(service.requirementMatrix(uuid).some((r) => r[0] === 'w' && r[5] === 'A'));
  assert.match(service.documentationHtml(uuid), /Anforderungen/);
});

test('package contains documentation, check report and a requirement matrix without formulas', (t) => {
  const { dir, service, call, proposals } = temp(t);
  const asked = call('requirements_ask', { questions: [{ id: 'q', question: 'Formel?', answer: '=1+1' }] });
  call('project_design', { ...process_('Paket', [{ name: 'A', role: 'step' }], 1), dialog: asked.body.dialog });
  const p = proposals.at(-1);
  service.createDesign(p.draft, p.dialog, p.revision);
  const path = join(dir, 'p.zip');
  service.exportPackage(service.dialog(p.dialog).project, path);
  const names = readFileSync(path).toString('latin1');
  for (const name of ['anforderungen.csv', 'pruefbericht.txt', 'prozessdokumentation.html']) assert.ok(names.includes(name), name);
});

test('adding a rule to existing data says how many objects would break it', (t) => {
  const { service, call, proposals } = temp(t);
  call('project_design', process_('Bestand', [{ name: 'Wert', type: 'Text' }, { name: 'A', role: 'step' }], 3, { generate: { count: 3, prefix: 'O-', label: 'O', values: { A: { cycle: ['Erledigt'] } } } }));
  const p = proposals.at(-1);
  service.createDesign(p.draft, p.dialog, p.revision);
  const plan = service.planExtension(service.dialog(p.dialog).project, { rules: [{ step: 'A', gates: [{ field: 'Wert', op: 'filled' }] }] });
  assert.ok(plan.lines.some((l) => /danach 3/.test(l.text)));
});

test('answers given after a draft make its approval invalid and create nothing', (t) => {
  const { service, call, proposals } = temp(t);
  const dialog = call('requirements_ask', { questions: [{ id: 'q', question: 'Frage?' }] }).body.dialog;
  call('project_design', { ...process_('Alt', [{ name: 'A', role: 'step' }], 1), dialog });
  const p = proposals.at(-1);
  call('requirements_answer', { dialog, answers: [{ id: 'q', value: 'neu' }] });
  assert.throws(() => service.createDesign(p.draft, dialog, p.revision), /nicht mehr gültig/);
  assert.equal(service.overview().projects.length, 0);
});

test('existing definitions and rules can be changed; values stay and the preview counts what no longer fits', (t) => {
  const { service, call, proposals } = temp(t);
  call('project_design', process_('Ändern', [list('Farbe', ['rot', 'blau']), { name: 'A', role: 'step' }, { name: 'B', role: 'step', after: ['A'], gates: [{ field: 'Farbe', op: 'filled' }] }], 2,
    { generate: { count: 2, prefix: 'O-', label: 'O', values: { Farbe: { cycle: ['rot'] } } } }));
  const p = proposals.at(-1);
  service.createDesign(p.draft, p.dialog, p.revision);
  const uuid = service.dialog(p.dialog).project;
  const plan = service.planExtension(uuid, { definitionChanges: [{ field: 'Farbe', deactivateValues: ['rot'] }], removeRules: [{ step: 'B', after: ['A'], gateField: 'Farbe' }] });
  assert.ok(plan.lines.some((l) => /passen danach nicht mehr/.test(l.text)), JSON.stringify(plan.lines));
  assert.deepEqual(plan.data.steps.find((s) => s.col === plan.data.headers.indexOf('B')).deps, []);
  assert.equal(plan.data.rows[0][plan.data.headers.indexOf('Farbe')], 'rot');
  assert.throws(() => service.planExtension(uuid, { removeRules: [{ step: 'A', gateField: 'Farbe' }] }), /gibt es nicht/);
});

test('single values of generated objects and resource calendars can be set in a draft', () => {
  const base = process_('Einzel', [{ name: 'Ort', type: 'Text' }], 3, { resources: [{ name: 'Team', perDay: 4, days: '1;2;3' }] });
  const { data } = buildDesign(patchDesign(base, { overrides: { 'O-002': { Ort: 'Musterstadt' } } }), TODAY);
  assert.equal(data.rows[1][col(data, 'Ort')], 'Musterstadt');
  assert.equal(data.rel.mgmt.resources[0].days, '1;2;3');
  assert.throws(() => buildDesign({ ...base, overrides: { 'O-009': { Ort: 'x' } } }, TODAY), /gibt es nicht/);
});

test('traceability stays with the created project when the conversation is deleted', (t) => {
  const { service, call, proposals } = temp(t);
  const dialog = call('requirements_ask', { questions: [{ id: 'q', question: 'Frage?', answer: 'ja' }] }).body.dialog;
  call('project_design', { ...process_('Spur', [{ name: 'A', role: 'step' }], 1), dialog });
  service.createDesign(proposals.at(-1).draft, dialog, proposals.at(-1).revision);
  service.saveChat({ id: 'c', title: 'T', updatedAt: TODAY, messages: [], usage: { input: 0, output: 0, requests: 0 }, dialog, unfinished: 'offen' });
  assert.equal(service.chats()[0].unfinished, true);
  service.deleteChat('c');
  assert.equal(service.requirementMatrix(service.dialog(dialog).project).length, 1);
});

test('a design tolerates obvious omissions, accepts booleans and says why it is refused', (t) => {
  const { call, mcp } = temp(t);
  const fields = [{ name: 'Art', values: ['a', 'b'] }, { name: 'A', type: 'Status', required: true }, { name: 'B', after: ['A'] }];
  const done = call('project_design', { name: 'Locker', type: 'process', goal: 'x'.repeat(1500), demo: true, deadlineWorkdays: false, fields });
  assert.equal(done.error, false, done.body.message);
  assert.equal(done.body.steps, 2);
  const refused = call('project_design', { name: 'X', type: 'process', goal: 'y', fields: [{ name: 'D', type: 'Unbekannt' }] });
  assert.match(refused.body.message, /Typ/);
  const schema = mcp({ jsonrpc: '2.0', id: 1, method: 'tools/list' }).result.tools.find((x) => x.name === 'project_design').inputSchema;
  assert.ok(schema.properties.fields.items.properties.gates);
});

test('storage limits: long conversations are shortened, project dialogs are kept until the project is purged', (t) => {
  const { service, call, proposals } = temp(t);
  const long = (i) => [{ role: 'user', content: 'Frage ' + i }, { role: 'assistant', content: 'x'.repeat(90_000) }];
  service.saveChat({ id: 'c', title: 'T', updatedAt: TODAY, messages: Array.from({ length: 10 }, (_, i) => long(i)).flat(), usage: { input: 0, output: 0, requests: 0 } });
  const kept = service.chat('c').messages;
  assert.equal(kept[0].role, 'user');
  assert.equal(kept.at(-2).content, 'Frage 9');
  call('project_design', process_('Bleibt', [{ name: 'A', role: 'step' }], 1));
  const p = proposals.at(-1);
  service.createDesign(p.draft, p.dialog, p.revision);
  const uuid = service.dialog(p.dialog).project;
  for (let i = 0; i < 35; i++) service.saveDialog(newDialog('o' + i, 'T', 'PROCESS_CREATE', TODAY));
  assert.ok(service.dialog(p.dialog), 'the dialog of a project is not displaced');
  assert.equal(service.dialog('o0'), null);
  service.repo.remove(uuid);
  service.purgeDeleted(uuid, false);
  assert.equal(service.dialog(p.dialog), null);
});

test('findings from real use: choice without values, single showIf value, no orphan dialogs, classic traceability, short history', (t) => {
  const { service, call } = temp(t);
  const done = call('project_design', process_('Nachweis', [{ name: 'Nachweis', type: 'Einzelauswahl' }], 1));
  assert.equal(done.error, false, done.body.message);
  const asked = call('requirements_ask', { questions: [{ id: 'a', question: 'A?' }, { id: 'b', question: 'B?', showIf: { question: 'a', equals: 'Ja' } }] });
  assert.deepEqual(service.dialog(asked.body.dialog).requirements[1].showIf.equals, ['Ja']);
  assert.equal(call('project_design', process_('Falsch', [{ name: 'D', type: 'Unbekannt' }], 1)).error, true);
  const uuid = service.createDemo('Klassisch');
  service.linkDialog(asked.body.dialog, uuid);
  assert.equal(service.requirementMatrix(uuid).length, 2);
  const big = 'x'.repeat(3000);
  const history = [{ role: 'user', content: 'a' }, { role: 'assistant', content: '', toolCalls: [{ id: 'c', name: 'project_draft', arguments: big }], items: [{ type: 'function_call', arguments: big }] }, { role: 'tool', content: '{}', toolCallId: 'c' }, { role: 'user', content: 'b' }];
  assert.ok(JSON.stringify(slim(history)).length < 500);
});

test('fields that a rule reads stand before the step that needs them', () => {
  const { data } = buildDesign(process_('Folge', [{ name: 'Abnahme', role: 'step', gates: [gate('Ergebnis', 'ohne Mangel'), { field: 'Team', op: 'filled', whenDate: 'Termin', days: 5 }] }, { name: 'Notiz', type: 'Text' }, list('Ergebnis', ['ohne Mangel']), { name: 'Team', type: 'Text' }, { name: 'Termin', type: 'Datum' }], 1), TODAY);
  const step = col(data, 'Abnahme');
  for (const name of ['Ergebnis', 'Team', 'Termin']) assert.ok(col(data, name) < step, name);
  assert.ok(col(data, 'Notiz') > step);
});

test('a rule added later moves its input field before the step, in the layout only', (t) => {
  const { service, call, proposals } = temp(t);
  call('project_design', process_('Spaeter', [{ name: 'Abnahme', role: 'step', group: 'Ende' }, { name: 'Notiz', type: 'Text' }], 2));
  const p = proposals.at(-1);
  service.createDesign(p.draft, p.dialog, p.revision);
  const uuid = service.dialog(p.dialog).project;
  const plan = service.planExtension(uuid, { fields: [{ name: 'Ergebnis', role: 'data' }], rules: [{ step: 'Abnahme', gates: [{ field: 'Ergebnis', op: 'filled' }] }] });
  const order = layoutFields(plan.data), at = (name) => order.findIndex((x) => x.col === plan.data.headers.indexOf(name));
  assert.ok(at('Ergebnis') === at('Abnahme') - 1);
  assert.equal(order[at('Ergebnis')].group, 'Ende');
  assert.equal(plan.data.headers.at(-1), 'Ergebnis');
  assert.ok(plan.lines.some((l) => /steht vor Abnahme/.test(l.text)));
});

test('the assistant can move a field before another one', (t) => {
  const { service, call, proposals } = temp(t);
  call('project_design', process_('Umsortieren', [{ name: 'Abnahme', role: 'step' }, { name: 'Ergebnis', type: 'Text' }], 1));
  const p = proposals.at(-1);
  service.createDesign(p.draft, p.dialog, p.revision);
  const uuid = service.dialog(p.dialog).project;
  const done = call('project_extend', { project: uuid, layout: [{ field: 'Ergebnis', before: 'Abnahme' }] });
  assert.equal(done.error, false, done.body.message);
  const plan = service.planExtension(uuid, { layout: [{ field: 'Ergebnis', before: 'Abnahme' }] });
  const order = layoutFields(plan.data).map((x) => plan.data.headers[x.col]);
  assert.equal(order.indexOf('Ergebnis'), order.indexOf('Abnahme') - 1);
});

test('what is blocked and why is one call, grouped over all objects', (t) => {
  const { service, call, proposals } = temp(t);
  call('project_design', ne4());
  const p = proposals.at(-1);
  service.createDesign(p.draft, p.dialog, p.revision);
  const uuid = service.dialog(p.dialog).project;
  const found = call('blocked_summary', { project: uuid });
  assert.equal(found.error, false);
  const permit = found.body.groups.find((g) => g.reason.startsWith('Genehmigung Eigentümer'));
  assert.equal(permit.count, 100);
  assert.equal(permit.objects.length, 8);
  assert.ok(JSON.stringify(found.body).length < 20_000);
});

test('exports are noted with checksum; the project file carries the requirements to the import', (t) => {
  const { dir, service, call, proposals } = temp(t);
  const dialog = call('requirements_ask', { questions: [{ id: 'q', question: 'Frage?', answer: 'Antwort' }] }).body.dialog;
  call('project_design', { ...process_('Mit', [{ name: 'A', role: 'step' }], 1), dialog });
  service.createDesign(proposals.at(-1).draft, dialog, proposals.at(-1).revision);
  const uuid = service.dialog(dialog).project, path = join(dir, 'p.ptdb');
  service.exportProject(uuid, path, 'ptdb');
  assert.equal(service.exports(uuid)[0].checked, 'zurückgelesen');
  assert.match(service.exports(uuid)[0].sha256, /^[0-9a-f]{64}$/);
  const copy = service.importCopy(path);
  const matrix = service.requirementMatrix(typeof copy === 'string' ? copy : copy.uuid);
  assert.equal(matrix[0][2], 'Antwort');
});

test('research sources are noted in the project description, https only', (t) => {
  const { service } = temp(t);
  const uuid = service.createDemo('Quellen');
  const plan = service.planExtension(uuid, { sources: [{ title: 'Beispiel', url: 'https://example.org/a' }] });
  assert.match(plan.data.help.intro, /Quellen:\n- Beispiel: https:\/\/example.org\/a/);
  assert.throws(() => service.planExtension(uuid, { sources: [{ title: 'x', url: 'javascript:alert(1)' }] }), /https/);
});
