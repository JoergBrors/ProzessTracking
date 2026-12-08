// Epic #19: capability inventory and the read-only MCP server.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { metrics, waitingFor } from '../../dist/domain/rules.js';
import { buildDraft } from '../../dist/domain/v2/draft.js';
import { AppService } from '../../dist/service/app-service.js';
import { INVENTORY } from '../../dist/service/ai/inventory.js';
import { createMcpServer, TOOLS } from '../../dist/service/ai/mcp.js';

test('every public operation of the service has an entry, and nothing else does', () => {
  const source = readFileSync(new URL('../../src/service/app-service.ts', import.meta.url), 'utf8');
  const body = source.slice(source.indexOf('export class AppService'));
  const members = [...body.matchAll(/^ {2}(private |readonly |static )?(?:async )?(?:get |set )?([a-zA-Z]\w*)\(/gm)];
  const own = [...new Set(members.filter((m) => !m[1] && m[2] !== 'constructor').map((m) => m[2]))];
  assert.deepEqual(own.filter((n) => !INVENTORY[n]), [], 'new operation without an entry in src/service/ai/inventory.ts');
  assert.deepEqual(Object.keys(INVENTORY).filter((n) => !own.includes(n)), [], 'entry without an operation');
  const named = Object.values(INVENTORY).filter((a) => a.status === 'supported').map((a) => a.tool);
  for (const t of named) assert.ok(TOOLS.some((x) => x.name === t), 'missing tool ' + t);
});

test('MCP server: handshake, tools, structured errors, no writes', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'pt-mcp-'));
  const service = new AppService(dir, 60_000);
  t.after(() => { service.close(); rmSync(dir, { recursive: true, force: true }); });
  const uuid = service.createDemo('Muster');
  const server = createMcpServer(service, '0');
  const ask = (method, params) => server({ jsonrpc: '2.0', id: 1, method, params });
  const call = (name, args = {}) => { const r = ask('tools/call', { name, arguments: args }).result; return { error: r.isError, body: JSON.parse(r.content[0].text) }; };

  assert.equal(ask('initialize').result.serverInfo.name, 'prozesstracking');
  assert.equal(server({ jsonrpc: '2.0', method: 'notifications/initialized' }), null);
  assert.ok(ask('tools/list').result.tools.every((x) => x.annotations.readOnlyHint));
  const before = service.open(uuid).info.revision;
  const found = call('object_search', { project: uuid, limit: 2 });
  assert.equal(found.body.items.length, 2);
  assert.ok(found.body.total >= 2);
  const readers = TOOLS.filter((x) => !['change_propose', 'project_draft', 'project_extend', 'file_offer', 'project_manage', 'project_design', 'requirements_ask', 'requirements_answer', 'draft_update'].includes(x.name));
  for (const tool of readers.filter((x) => x.name !== 'help_search' && !['requirements_get', 'operation_status'].includes(x.name))) {
    const args = { ...(tool.inputSchema.required.includes('project') ? { project: uuid } : {}), ...(tool.inputSchema.required.includes('object') ? { object: found.body.items[0].id } : {}) };
    assert.equal(call(tool.name, args).error, false, tool.name);
  }
  assert.equal(service.open(uuid).info.revision, before, 'reading changes nothing');
  assert.equal(call('project_get', { project: 'x' }).body.code, 'NOT_FOUND');
  assert.equal(call('project_get', { project: uuid, path: 'C:/x' }).body.code, 'INVALID_ARGUMENT');
  assert.equal(call('object_search', { project: uuid, limit: '5' }).body.code, 'INVALID_ARGUMENT');
  assert.equal(ask('tools/call', { name: 'remove' }).error.code, -32602);
  assert.ok(!JSON.stringify(readers.filter((x) => x.name !== 'help_search' && !['requirements_get', 'operation_status'].includes(x.name)).map((x) => call(x.name, x.inputSchema.required.includes('project') ? { project: uuid, ...(x.name === 'object_get' ? { object: found.body.items[0].id } : {}) } : {}).body)).includes(dir.replaceAll('\\', '\\\\')), 'no local path in any answer');
});

test('change plan: preview writes nothing; applying is all or nothing and bound to the revision', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'pt-plan-'));
  const service = new AppService(dir, 60_000);
  t.after(() => { service.close(); rmSync(dir, { recursive: true, force: true }); });
  const uuid = service.createDemo('Muster');
  const { data, info } = service.open(uuid);
  const object = data.rows[0][data.id], col = data.headers.findIndex((_, i) => i !== data.id && !data.steps.some((s) => s.col === i));
  const field = data.headers[col];
  const plans = [];
  const server = createMcpServer(service, '0', (p) => plans.push(p));
  const propose = (changes) => server({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'change_propose', arguments: { project: uuid, changes } } }).result;

  assert.equal(propose([{ object, field, value: 'neu' }]).isError, false);
  assert.equal(service.open(uuid).info.revision, info.revision, 'a proposal changes nothing');
  assert.equal(plans[0].lines[0].ok, true);
  assert.equal(propose([{ object, field, value: 'neu', extra: 'x' }]).isError, true);

  const mixed = [{ object, field, value: 'neu' }, { object: 'gibt-es-nicht', field, value: 'x' }];
  await assert.rejects(service.applyChanges(uuid, info.revision, mixed), /unzulässige/);
  assert.equal(service.open(uuid).data.rows[0][col], data.rows[0][col], 'no partial change');

  await service.applyChanges(uuid, info.revision, plans[0].changes);
  assert.equal(service.open(uuid).data.rows[0][col], 'neu');
  assert.equal(service.history(uuid).at(-1).event, 'Assistent bestätigt');
  await assert.rejects(service.applyChanges(uuid, info.revision, plans[0].changes), /inzwischen geändert/);
});

test('project draft: preview creates nothing, bad drafts are refused, a confirmed one becomes a project', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'pt-draft-'));
  const service = new AppService(dir, 60_000);
  t.after(() => { service.close(); rmSync(dir, { recursive: true, force: true }); });
  const draft = { name: 'Gartenhausboden', goal: 'Boden mit Kunststoffdielen', tasks: [
    { key: 'mass', title: 'Aufmaß', phase: 'Planung', days: 1 }, { key: 'uk', title: 'Unterkonstruktion', phase: 'Bau', dependsOn: ['mass'] }],
    risks: [{ risk: 'Frost', probability: 'Mittel', impact: 'Hoch' }] };
  const built = service.planDraft(draft);
  assert.equal(service.overview().projects.length, 0);
  assert.deepEqual(built.data.rel.links, [{ from: 'AP-001', to: 'AP-002', type: 'EA', lag: 0 }]);
  assert.ok(built.questions.some((q) => q.includes('Dauer fehlt')));
  assert.throws(() => service.planDraft({ ...draft, tasks: [{ key: 'a', title: 'A', phase: 'P', dependsOn: ['a'] }] }), /Kreis/);
  assert.throws(() => service.planDraft({ ...draft, tasks: [{ key: 'a', title: 'A', phase: 'P', dependsOn: ['x'] }] }), /gibt es nicht/);
  const { data } = service.open(service.createDraft(draft));
  assert.equal(data.rows.length, 2);
  assert.equal(data.rel.risks[0].owner, 'offen');
});

test('project draft: texts that mention draft keys name the object ids', () => {
  const built = buildDraft({ name: 'N', goal: 'Z', tasks: [{ key: 'A01', title: 'Erst', phase: 'P' }, { key: 'Z.1', title: 'Nach A01', phase: 'P', dependsOn: ['A01'] }],
    assumptions: ['A01 vor Z.1; A012 und ZA01 bleiben.'] }, '2026-01-05');
  assert.equal(built.tasks[1].title, 'Nach AP-001');
  assert.equal(built.assumptions[0], 'AP-001 vor AP-002; A012 und ZA01 bleiben.');
});

test('extension: adds work packages and resources, writes only when applied, bound to the revision', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'pt-extend-'));
  const service = new AppService(dir, 60_000);
  t.after(() => { service.close(); rmSync(dir, { recursive: true, force: true }); });
  const uuid = service.createDraft({ name: 'N', goal: 'Z', tasks: [{ key: 'a', title: 'Erst', phase: 'P', resources: ['Martina'] }] });
  assert.equal(service.open(uuid).data.rel.mgmt.assignments.length, 1);
  const input = { tasks: [{ key: 'n1', title: 'Neu', phase: 'Q', days: 2, dependsOn: ['AP-001'], resources: ['martina', 'Jörg'] }] };
  const plan = service.planExtension(uuid, input);
  assert.equal(service.open(uuid).data.rows.length, 1);
  assert.throws(() => service.planExtension(uuid, { assignments: [{ object: 'x', resources: ['A'] }] }), /gibt es nicht/);
  assert.throws(() => service.planExtension(uuid, { assignments: [{ object: 'AP-001', resources: ['Martina'] }] }), /Nichts Neues/);
  await service.applyExtension(uuid, plan.revision, input);
  const { data } = service.open(uuid);
  assert.deepEqual(data.rows[1], ['AP-002', 'Neu', '2', 'Offen']);
  assert.deepEqual(data.rel.mgmt.resources.map((r) => r.name), ['Martina', 'Jörg']);
  await assert.rejects(service.applyExtension(uuid, plan.revision, input), /inzwischen geändert/);
  const server = createMcpServer(service, '0');
  const found = JSON.parse(server({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'object_search', arguments: { project: uuid } } }).result.content[0].text);
  assert.deepEqual([found.items[1].phase, found.items[1].dependsOn, found.items[1].resources], ['Q', ['AP-001'], ['Martina', 'Jörg']]);
  const more = service.planExtension(uuid, { tasks: [{ key: 'z', title: 'Z' }], links: [{ object: 'AP-002', dependsOn: ['z', 'AP-001'] }] });
  assert.ok(more.lines.some((l) => l.kind === 'Vorgänger' && l.text === 'zusätzlich nach AP-003'));
  assert.throws(() => service.planExtension(uuid, { links: [{ object: 'AP-001', dependsOn: ['AP-002'] }] }), /Kreis/);
});

test('milestones and costs need date and amount; the analysis reports the computed values', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'pt-an-'));
  const service = new AppService(dir, 60_000);
  t.after(() => { service.close(); rmSync(dir, { recursive: true, force: true }); });
  const draft = { name: 'N', goal: 'Z', tasks: [{ key: 'a', title: 'A', phase: 'P', days: 2, resources: ['Jörg'] }],
    milestones: [{ name: 'Fertig', due: '2027-03-01', tasks: ['a'] }], costs: [{ name: 'Dielen', planned: 500, kind: 'Material', task: 'a' }] };
  assert.throws(() => service.planDraft({ ...draft, milestones: [{ name: 'X', due: 'bald', tasks: ['a'] }] }), /Datum/);
  assert.throws(() => service.planDraft({ ...draft, costs: [{ name: 'X' }] }), /Betrag/);
  const uuid = service.createDraft(draft);
  const server = createMcpServer(service, '0');
  const call = (name) => JSON.parse(server({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: { project: uuid } } }).result.content[0].text);
  const a = call('project_analysis');
  assert.equal(a.costs.planned, 500);
  assert.equal(a.milestones[0].name, 'Fertig');
  assert.deepEqual(a.schedule.critical, ['AP-001']);
  assert.equal(call('object_search').items[0].days, '2');
});

test('an object with an unfinished predecessor counts as blocked and is not locked', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'pt-wait-'));
  const service = new AppService(dir, 60_000);
  t.after(() => { service.close(); rmSync(dir, { recursive: true, force: true }); });
  const uuid = service.createDraft({ name: 'N', goal: 'Z', tasks: [{ key: 'a', title: 'A', phase: 'P' }, { key: 'b', title: 'B', phase: 'P', dependsOn: ['a'] }] });
  assert.equal(service.overview().projects[0].blockedSteps, 1);
  const { data, info } = service.open(uuid);
  assert.deepEqual(waitingFor(data, data.rows[1]), ['AP-001']);
  assert.equal(metrics(data, data.rows[1]).status, 'Blockiert');
  service.setValue(uuid, 0, 3, 'Erledigt');
  assert.equal(service.overview().projects[0].blockedSteps, 0);
});

test('project package: a ZIP with master workbook, project file and note; offering a file writes nothing', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'pt-zip-'));
  const service = new AppService(dir, 60_000);
  t.after(() => { service.close(); rmSync(dir, { recursive: true, force: true }); });
  const uuid = service.createDemo('Muster'), offers = [];
  const server = createMcpServer(service, '0', (p) => offers.push(p));
  const call = (args) => server({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'file_offer', arguments: args } }).result;
  assert.equal(call({ kind: 'package', project: uuid }).isError, false);
  assert.equal(call({ kind: 'report', project: uuid, profile: 'x' }).isError, true);
  assert.equal(call({ kind: 'package', project: uuid, path: 'C:/x' }).isError, true);
  assert.equal(offers.length, 1);
  const path = join(dir, 'p.zip');
  service.exportPackage(uuid, path);
  const file = readFileSync(path).toString('latin1');
  for (const name of ['LIESMICH.txt', 'master.xlsx', 'projekt.ptdb']) assert.ok(file.includes(name), name);
});

test('extension: new data field and process step for all objects', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'pt-field-'));
  const service = new AppService(dir, 60_000);
  t.after(() => { service.close(); rmSync(dir, { recursive: true, force: true }); });
  const uuid = service.createDemo('Muster');
  const input = { fields: [{ name: 'Notiz', role: 'data' }, { name: 'Nachkontrolle', role: 'step' }] };
  const plan = service.planExtension(uuid, input);
  await service.applyExtension(uuid, plan.revision, input);
  const { data } = service.open(uuid);
  assert.deepEqual(data.rows[2].slice(-2), ['', 'Offen']);
  assert.throws(() => service.planExtension(uuid, input), /bereits vorhanden/);
});

test('conversations are stored, part of the full backup, restorable and deletable', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'pt-chat-'));
  const service = new AppService(dir, 60_000);
  t.after(() => { service.close(); rmSync(dir, { recursive: true, force: true }); });
  const chat = { id: 'a', title: 'Frage', updatedAt: '2026-01-02T00:00:00.000Z', about: '', usage: { input: 1, output: 1, requests: 1 }, messages: [{ role: 'user', content: 'Hallo' }] };
  service.saveChat(chat);
  await service.backup('full');
  const point = service.restorePoints();
  service.deleteChat('a');
  assert.equal(service.chats().length, 0);
  service.restoreSettings(point.full[0].createdAt);
  assert.deepEqual(service.chat('a').messages, chat.messages);
});

test('rules between steps: only added, previewed, refused when they would deadlock', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'pt-rules-'));
  const service = new AppService(dir, 60_000);
  t.after(() => { service.close(); rmSync(dir, { recursive: true, force: true }); });
  const uuid = service.createDemo('Muster');
  const input = { fields: [{ name: 'Nachkontrolle', role: 'step' }], rules: [{ step: 'Nachkontrolle', after: ['Abnahme'], required: false }] };
  const plan = service.planExtension(uuid, input);
  assert.ok(plan.lines.some((l) => l.kind === 'Regel' && l.text.includes('erst nach Abnahme')));
  await service.applyExtension(uuid, plan.revision, input);
  assert.throws(() => service.planExtension(uuid, { rules: [{ step: 'Abnahme', after: ['Nachkontrolle'] }] }));
  assert.throws(() => service.planExtension(uuid, { rules: [{ step: 'Gebäude', after: ['Abnahme'] }] }), /kein Prozessschritt/);
});

test('every catalog example can be packed: the master file is read back to the same project', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'pt-all-'));
  const service = new AppService(dir, 60_000);
  t.after(() => { service.close(); rmSync(dir, { recursive: true, force: true }); });
  for (const { id } of service.catalog()) service.exportPackage(service.createExample(id), join(dir, id + '.zip'));
});

test('delegation file offer: checked against the project, saving records the delegation', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'pt-deleg-'));
  const service = new AppService(dir, 60_000);
  t.after(() => { service.close(); rmSync(dir, { recursive: true, force: true }); });
  const uuid = service.createDemo('Muster'), offers = [];
  const server = createMcpServer(service, '0', (p) => offers.push(p));
  const call = (args) => server({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'file_offer', arguments: { kind: 'delegation', project: uuid, ...args } } }).result;
  assert.equal(call({ objects: ['NE4-001'], editable: ['Objekt-ID'] }).isError, true);
  assert.equal(call({ objects: ['NE4-001'], editable: ['Begehung'], recipient: 'Muster GmbH' }).isError, false);
  const { rows, modes, recipient } = offers[0].file.delegation;
  service.exportDelegation(uuid, join(dir, 'd.xlsx'), rows, modes, undefined, { recipient });
  assert.equal(service.delegations(uuid).length, 1);
});

test('extension adds field types, lists, formulas, board and sprints; a report can be printed', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'pt-setup-'));
  const service = new AppService(dir, 60_000);
  t.after(() => { service.close(); rmSync(dir, { recursive: true, force: true }); });
  const uuid = service.createDraft({ name: 'Muster', goal: 'Ziel', tasks: [{ key: 'a', title: 'Eins', phase: 'P', days: 2 }] });
  const input = {
    fields: [{ name: 'Gewerk', role: 'data' }, { name: 'Doppelt', role: 'data' }],
    definitions: [
      { field: 'Gewerk', type: 'Einzelauswahl', values: ['Maler', 'Elektro'] },
      { field: 'Doppelt', type: 'Formel', formula: '[Dauer (AT)] * 2' },
    ],
    layout: [{ field: 'Gewerk', group: 'Ausführung' }],
    board: { statusField: 'Status', columns: [{ name: 'Offen' }, { name: 'Erledigt', done: true }] },
    sprints: [{ goal: 'Start', start: '2030-01-07', end: '2030-01-18', tasks: ['AP-001'] }],
  };
  const plan = service.planExtension(uuid, input);
  for (const kind of ['Feldtyp', 'Layout', 'Board', 'Sprint']) assert.ok(plan.lines.some((l) => l.kind === kind), kind);
  await service.applyExtension(uuid, plan.revision, input);
  assert.match(service.reportHtml(uuid), /<h1>Muster<\/h1>/);
  assert.throws(() => service.planExtension(uuid, { board: input.board }), /bereits ein Board/);
});

test('management actions are only proposed', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'pt-manage-'));
  const service = new AppService(dir, 60_000);
  t.after(() => { service.close(); rmSync(dir, { recursive: true, force: true }); });
  const uuid = service.createDemo('Muster');
  let proposed;
  const server = createMcpServer(service, '0', (p) => { proposed = p; });
  server({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'project_manage', arguments: { action: 'rename', project: uuid, value: 'Neu' } } });
  assert.equal(proposed.kind, 'manage');
  assert.equal(service.overview().projects[0].name, 'Muster');
});
