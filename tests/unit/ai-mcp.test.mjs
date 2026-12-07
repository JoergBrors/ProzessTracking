// Epic #19: capability inventory and the read-only MCP server.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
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
  for (const tool of TOOLS) {
    const args = { ...(tool.inputSchema.required.includes('project') ? { project: uuid } : {}), ...(tool.inputSchema.required.includes('object') ? { object: found.body.items[0].id } : {}) };
    assert.equal(call(tool.name, args).error, false, tool.name);
  }
  assert.equal(service.open(uuid).info.revision, before, 'reading changes nothing');
  assert.equal(call('project_get', { project: 'x' }).body.code, 'NOT_FOUND');
  assert.equal(call('project_get', { project: uuid, path: 'C:/x' }).body.code, 'INVALID_ARGUMENT');
  assert.equal(call('object_search', { project: uuid, limit: '5' }).body.code, 'INVALID_ARGUMENT');
  assert.equal(ask('tools/call', { name: 'remove' }).error.code, -32602);
  assert.ok(!JSON.stringify(TOOLS.map((x) => call(x.name, x.inputSchema.required.includes('project') ? { project: uuid, ...(x.name === 'object_get' ? { object: found.body.items[0].id } : {}) } : {}).body)).includes(dir.replaceAll('\\', '\\\\')), 'no local path in any answer');
});
