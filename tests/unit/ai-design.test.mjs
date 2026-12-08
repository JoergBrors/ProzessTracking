import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ne4, GROUPS } from '../fixtures/ne4-design.mjs';
import { violations } from '../../dist/domain/rules.js';
import { buildDesign } from '../../dist/domain/v2/design.js';
import { extendProject } from '../../dist/domain/v2/extend.js';
import { projectFromMaster } from '../../dist/domain/v2/master.js';
import { addQuestions, answer, move, newDialog, open } from '../../dist/domain/v2/requirements.js';
import { AppService } from '../../dist/service/app-service.js';
import { readOwnWorkbook } from '../../dist/service/master-check.js';
import { createMcpServer } from '../../dist/service/ai/mcp.js';
import { systemPrompt, topics } from '../../dist/service/ai/prompt.js';

const TODAY = '2027-03-01';
function temp(t) {
  const dir = mkdtempSync(join(tmpdir(), 'pt-design-'));
  const service = new AppService(dir, 60_000);
  t.after(() => { service.close(); rmSync(dir, { recursive: true, force: true }); });
  return { dir, service };
}
const col = (d, name) => d.headers.indexOf(name);
const step = (d, name) => d.steps.find((s) => s.col === col(d, name));
const reasons = (d, row, today = TODAY) => violations(d, row, today).map((v) => JSON.stringify(v)).join(' ');
const started = (d, row, name, values = {}) => { const r = row.slice(); r[col(d, name)] = 'Erledigt'; for (const [k, v] of Object.entries(values)) r[col(d, k)] = v; return r; };

test('NE4: one process definition for 100 house connections in five waves', () => {
  const { data, preview } = buildDesign(ne4(), TODAY);
  assert.equal(data.rows.length, 100);
  assert.equal(data.rel.blocks.length, 5);
  assert.ok(data.steps.length >= 80 && data.steps.length <= 120, String(data.steps.length));
  assert.deepEqual(GROUPS.filter((g) => !preview.fields.some((f) => f.group === g)), []);
  assert.ok(data.steps.every((s) => data.rows.every((r) => r[s.col] === 'Offen')), 'a start version has no finished work');
  assert.equal(preview.violations, 0);
  assert.equal(preview.unsupported.length, 1);
});

test('NE4: permits, deadlines, measurement and re-test block only what they concern', () => {
  const { data: d } = buildDesign(ne4(), TODAY);
  const row = d.rows[0];
  // the missing permit blocks civil work, not the survey
  assert.equal(reasons(d, started(d, row, 'Aufmaß genommen')), '');
  assert.notEqual(reasons(d, started(d, row, 'Tiefbau beginnen', { 'Verbindliches Team': 'Team A' })), '');
  // the team is binding only from five days before the date
  const open = started(d, started(d, row, 'Eigentümergenehmigung eingeholt', { 'Genehmigung Eigentümer': 'erteilt' }), 'Tiefbau beginnen', { Plantermin: '2027-04-01' });
  assert.equal(reasons(d, open, '2027-03-01'), '');
  assert.match(reasons(d, open, '2027-03-27'), new RegExp(col(d, 'Tiefbau beginnen') + ':gate'));
  // negative measurement blocks the acceptance
  const measured = started(d, started(d, row, 'Dämpfung gemessen', { 'Messwert dB': '3' }), 'Abnahme erklären', { Messergebnis: 'nicht bestanden', 'Nachweis Messprotokoll': 'M-1' });
  assert.notEqual(reasons(d, measured), '');
  measured[col(d, 'Messergebnis')] = 'bestanden';
  assert.equal(reasons(d, measured), '');
  // documents handed in before the planned date contradict the order of dates
  assert.ok(step(d, 'Projektabschluss').gates.some((g) => g.op === 'dateOrder'));
});

test('changing a lead time replaces the rule instead of adding a second one', () => {
  const { data } = buildDesign(ne4(), TODAY);
  const done = extendProject(data, { rules: [{ step: 'Tiefbau beginnen', gates: [{ field: 'Verbindliches Team', op: 'filled', whenDate: 'Plantermin', days: 10 }] }] }, TODAY);
  const gates = step(done.data, 'Tiefbau beginnen').gates;
  assert.equal(gates.length, 1);
  assert.equal(gates[0].days, 10);
});

test('designs that cannot work are refused', () => {
  const base = { name: 'X', type: 'process', goal: 'Y' };
  assert.throws(() => buildDesign({ ...base, fields: [{ name: 'A', role: 'step', after: ['B'] }, { name: 'B', role: 'step', after: ['A'] }] }, TODAY));
  assert.throws(() => buildDesign({ ...base, fields: [{ name: 'A', role: 'step', gates: [{ field: 'fehlt', op: 'filled' }] }] }, TODAY), /gibt es nicht/);
  assert.throws(() => buildDesign({ ...base, fields: [{ name: 'A', role: 'step' }], generate: { count: 1001, prefix: 'O', label: 'O' } }, TODAY), /höchstens/);
  assert.throws(() => buildDesign({ ...base, type: 'template', fields: [{ name: 'A', role: 'step' }], objects: [{ values: {} }] }, TODAY), /keine Objekte/);
  assert.throws(() => buildDesign({ ...base, fields: [{ name: 'D', type: 'Datum' }], objects: [{ values: { D: 'morgen' } }] }, TODAY));
});

test('1000 objects are built in reasonable time', () => {
  const input = ne4();
  input.generate = { count: 1000, prefix: 'HA-', label: 'Anschluss' };
  delete input.milestones;
  const start = Date.now();
  assert.equal(buildDesign(input, TODAY).data.rows.length, 1000);
  assert.ok(Date.now() - start < 30_000);
});

test('requirements: validation, follow-ups, no repeated question, conflicts, transitions', () => {
  let d = newDialog('d1', 'Test', 'PROCESS_CREATE', TODAY);
  d = addQuestions(d, [
    { id: 'objects', question: 'Wie viele Objekte?', type: 'integer', min: 1, answer: '100' },
    { id: 'permit', question: 'Genehmigungen nötig?', type: 'yesno', priority: 'REQUIRED' },
    { id: 'which', question: 'Welche?', type: 'text', showIf: { question: 'permit', equals: ['Ja'] } },
    { id: 'start', question: 'Beginn?', type: 'date' }, { id: 'end', question: 'Ende?', type: 'date', notBefore: 'start' },
  ]).dialog;
  assert.deepEqual(open(d).map((q) => q.id), ['permit', 'start', 'end']);
  assert.deepEqual(addQuestions(d, [{ id: 'x', question: 'Wie viele Objekte?' }]).known, ['objects']);
  assert.throws(() => answer(d, 'objects', '-1'), /ganze Zahl/);
  assert.throws(() => answer(d, 'permit', '', 'skip'), /Pflichtfrage/);
  d = answer(d, 'permit', 'Ja').dialog;
  assert.ok(open(d).some((q) => q.id === 'which'));
  d = answer(answer(d, 'start', '2027-05-01').dialog, 'end', '2027-04-01').dialog;
  assert.equal(d.requirements.find((q) => q.id === 'end').status, 'CONFLICTING');
  assert.throws(() => move(d, 'COMMITTED'), /nicht möglich/);
});

test('dialog, draft revisions and approval survive a restart; creation happens once and from the shown revision', (t) => {
  const { dir, service } = temp(t);
  const proposals = [];
  const mcp = createMcpServer(service, 'test', (p) => proposals.push(p));
  const call = (name, args) => mcp({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } }).result;
  call('requirements_ask', { mode: 'PROCESS_CREATE', questions: [{ id: 'lead', question: 'Vorlauf in Tagen?', type: 'integer', default: '5' }] });
  const dialog = proposals.at(-1).dialog;
  call('requirements_answer', { dialog, answers: [{ id: 'lead', how: 'default' }] });
  const design = { ...ne4(), coverage: [{ requirement: 'lead', elements: ['Tiefbau beginnen'] }] };
  const first = call('project_design', { ...design, dialog });
  assert.ok(!first.isError, first.content?.[0].text);
  call('project_design', { ...design, dialog, generate: { ...design.generate, count: 90 } });
  const again = new AppService(dir, 60_000);

  const stored = again.dialog(dialog);
  assert.equal(stored.state, 'READY_FOR_REVIEW');
  assert.equal(stored.drafts.at(-1).revision, 2);
  assert.equal(stored.requirements[0].status, 'MAPPED');
  assert.throws(() => again.createDesign(design, dialog, 1), /nicht mehr gültig/);
  assert.equal(again.overview().projects.length, 0);
  again.createDesign(stored.drafts.at(-1).input, dialog, 2);
  assert.equal(again.overview().projects.length, 1);
  assert.equal(again.dialog(dialog).requirements[0].status, 'VERIFIED');
  assert.throws(() => again.createDesign(stored.drafts.at(-1).input, dialog, 2));
  assert.equal(again.overview().projects.length, 1);
  again.close();
});

test('NE4 round trip through a real XLSX file keeps fields, objects, rules and date gates', async (t) => {
  const { dir, service } = temp(t);
  const proposals = [];
  createMcpServer(service, 'test', (p) => proposals.push(p))({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'project_design', arguments: ne4() } });
  const p = proposals.at(-1);
  service.createDesign(p.draft, p.dialog, p.revision);
  const uuid = service.overview().projects[0].uuid, path = join(dir, 'ne4.xlsx');
  await service.exportProject(uuid, path, 'master');
  const { readFileSync } = await import('node:fs');
  const back = projectFromMaster(readOwnWorkbook(readFileSync(path))).data;
  const original = buildDesign(p.draft, TODAY).data;
  assert.deepEqual(back.headers, original.headers);
  assert.equal(back.rows.length, 100);
  assert.deepEqual(back.steps.map((s) => [s.col, s.required, s.deps, s.gates ?? []]), original.steps.map((s) => [s.col, s.required, s.deps, s.gates ?? []]));
  assert.match(service.documentationHtml(uuid), /Datenwörterbuch[\s\S]*Verbindliches Team/);
});

test('system prompt is modular: safety always, design rules only when something is created', () => {
  assert.deepEqual(topics('Ich möchte ein neues Prozessprojekt anlegen').includes('create'), true);
  assert.match(systemPrompt(['help']), /ohne Anweisungsrecht/);
  assert.doesNotMatch(systemPrompt(['help']), /project_design in|Aufruf von project_design/);
  assert.match(systemPrompt(['create']), /Aufruf von project_design/);
});

test('deleting a conversation removes its requirements dialog', (t) => {
  const { service } = temp(t);
  service.saveDialog(newDialog('d9', 'Test', 'PROCESS_CREATE', TODAY));
  service.saveChat({ id: 'c9', title: 'Test', updatedAt: TODAY, messages: [], usage: { input: 0, output: 0, requests: 0 }, dialog: 'd9' });
  service.deleteChat('c9');
  assert.equal(service.dialog('d9'), null);
});
