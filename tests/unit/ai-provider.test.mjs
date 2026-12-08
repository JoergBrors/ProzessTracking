// Epic #19: provider gateway and assistant loop against a simulated provider. No network, made-up keys.
import { slim } from '../../dist/service/ai/assistant.js';
import { createHash } from 'node:crypto';
import { gateway, serverUrl } from '../../dist/service/ai/remote-mcp.js';
import { signIn } from '../../dist/service/ai/oauth.js';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { AppService } from '../../dist/service/app-service.js';
import { createMcpServer } from '../../dist/service/ai/mcp.js';
import { ask, LIMITS } from '../../dist/service/ai/assistant.js';
import { chat, baseUrl, listModels, testModel, research } from '../../dist/service/ai/providers.js';

const FOUNDRY = { kind: 'foundry', endpoint: 'https://example.services.ai.azure.com/api/projects/demo' };
const KEY = { value: 'erfundener-schluessel', type: 'key' };
const json = (body, status = 200) => new Response(JSON.stringify(body), { status });
const fake = (...answers) => { const seen = []; const fn = async (url, init) => { seen.push({ url, init }); return answers[Math.min(seen.length, answers.length) - 1]; }; fn.seen = seen; return fn; };
const says = (text, calls) => json({ output: calls
  ? [{ type: 'reasoning', encrypted_content: 'x' }, ...calls.map(([name, args], i) => ({ type: 'function_call', call_id: 'c' + i, name, arguments: args }))]
  : [{ type: 'message', content: [{ type: 'output_text', text }] }], usage: { total_tokens: 10 } });

test('endpoints: only the intended hosts get the key', () => {
  assert.equal(baseUrl(FOUNDRY), FOUNDRY.endpoint + '/openai/v1');
  for (const tail of ['/openai/v1', '/openai/v1/', '/openai/v1/responses', '/openai/v1/chat/completions']) {
    assert.equal(baseUrl({ kind: 'foundry', endpoint: 'https://example.services.ai.azure.com' + tail }), 'https://example.services.ai.azure.com/openai/v1', tail);
  }
  assert.equal(baseUrl({ kind: 'openai', endpoint: 'https://evil.example' }), 'https://api.openai.com/v1');
  for (const endpoint of ['http://x.services.ai.azure.com', 'https://evil.example', 'https://x.services.ai.azure.com.evil.example', 'https://a:b@x.openai.azure.com', 'nix']) {
    assert.throws(() => baseUrl({ kind: 'foundry', endpoint }), { code: 'ENDPOINT' }, endpoint);
  }
});

test('model discovery, errors without secrets, capability test', async () => {
  assert.deepEqual(await listModels(fake(json({ data: [{ id: 'katalog' }] })), { kind: 'foundry', endpoint: 'https://example.services.ai.azure.com' }, KEY), { models: [], manual: true });
  const f = fake(json({ value: [{ name: 'b' }, { name: 'a' }] }));
  assert.deepEqual(await listModels(f, FOUNDRY, KEY), { models: ['a', 'b'], manual: false });
  assert.equal(f.seen[0].url, FOUNDRY.endpoint + '/deployments?api-version=v1');
  assert.equal(f.seen[0].init.headers['api-key'], KEY.value);
  assert.equal(f.seen[0].init.redirect, 'error');
  assert.deepEqual(await listModels(fake(json({}, 403)), FOUNDRY, KEY), { models: [], manual: true });
  for (const [status, code] of [[401, 'AUTH'], [429, 'QUOTA'], [500, 'RESPONSE']]) {
    await assert.rejects(listModels(fake(json({ error: KEY.value }, status)), FOUNDRY, KEY), (e) => e.code === code && !e.message.includes(KEY.value));
  }
  await assert.rejects(listModels(async () => { throw Error(KEY.value); }, FOUNDRY, KEY), (e) => e.code === 'NETWORK' && !e.message.includes(KEY.value));
  assert.deepEqual(await testModel(fake(says('', [['probe', '{}']])), FOUNDRY, KEY, 'm'), { chat: true, tools: true });
  assert.deepEqual(await testModel(fake(says('hallo')), FOUNDRY, KEY, 'm'), { chat: true, tools: false });
});

test('assistant: reads through MCP, refuses what does not exist, stays within limits', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'pt-ai-'));
  const service = new AppService(dir, 60_000);
  t.after(() => { service.close(); rmSync(dir, { recursive: true, force: true }); });
  service.createDemo('Musterprojekt');
  const options = { profile: FOUNDRY, secret: KEY, model: 'm', mcp: createMcpServer(service, '0') };

  const f = fake(says('', [['project_list', '{}'], ['remove', '{}'], ['project_get', 'kaputt']]), says('Ein Projekt.'));
  const turn = await ask({ ...options, fetcher: f }, [], 'Welche Projekte gibt es?');
  assert.equal(turn.text, 'Ein Projekt.');
  assert.deepEqual(turn.used.map((u) => u.ok), [true, false, false]);
  const second = JSON.parse(f.seen[1].init.body);
  assert.ok(f.seen[0].url.endsWith('/openai/v1/responses'));
  assert.equal(second.store, false);
  assert.ok(second.input.some((m) => m.type === 'function_call_output' && m.output.includes('Musterprojekt')));
  assert.ok(second.input.some((m) => m.type === 'reasoning'), 'reasoning items are sent back');
  assert.ok(second.tools.every((x) => x.strict === false && x.name));
  assert.ok(!f.seen.some((s) => s.init.body.includes(KEY.value)), 'the key is never part of the conversation');

  const endless = await ask({ ...options, fetcher: async () => says('', [['project_list', '{}']]), limits: { ...LIMITS, rounds: 3 } }, [], 'x');
  assert.equal(endless.stopped, 'limit');
  assert.equal(endless.used.length, 3);
  await assert.rejects(ask({ ...options, fetcher: f, signal: AbortSignal.abort() }, [], 'x'), { code: 'ABORTED' });
});

test('Gemini uses chat completions; a rejected include is repeated without; the error names only identifiers', async () => {
  const g = fake(json({ choices: [{ message: { content: 'hallo' } }] }));
  assert.deepEqual(await testModel(g, { kind: 'gemini' }, KEY, 'm'), { chat: true, tools: false });
  assert.ok(g.seen[0].url.endsWith('/chat/completions'));
  const f = fake(json({ error: { code: 'unsupported_parameter', param: 'include' } }, 400), says('ok'));
  assert.deepEqual(await testModel(f, FOUNDRY, KEY, 'm'), { chat: true, tools: false });
  assert.equal(JSON.parse(f.seen[1].init.body).include, undefined);
  const refused = () => json({ error: { code: 'model_x', param: 'mit Leerzeichen und Inhalt' } }, 400);
  await assert.rejects(testModel(fake(refused(), refused()), FOUNDRY, KEY, 'm'),
    (e) => e.message.includes('(Anbieter: model_x)') && !e.message.includes('Inhalt'));
});

test('streamed answers are passed on piece by piece; attachments travel with the question', async () => {
  const events = [{ type: 'response.output_text.delta', delta: 'Hal' }, { type: 'response.output_text.delta', delta: 'lo' },
    { type: 'response.completed', response: { output: [{ type: 'message', content: [{ type: 'output_text', text: 'Hallo' }] }], usage: { total_tokens: 3 } } }];
  let sent;
  const fetcher = async (_url, init) => { sent = JSON.parse(init.body); return new Response(events.map((e) => 'data: ' + JSON.stringify(e) + '\n\n').join(''), { headers: { 'content-type': 'text/event-stream' } }); };
  const pieces = [];
  const reply = await chat(fetcher, { kind: 'openai' }, { value: 'x', type: 'key' }, 'm', [{ role: 'user', content: 'Was ist das?', image: 'data:image/png;base64,AA==' }], [], undefined, (t) => pieces.push(t));
  assert.deepEqual(pieces, ['Hal', 'lo']);
  assert.equal(reply.text, 'Hallo');
  assert.equal(sent.stream, true);
  assert.equal(sent.input[0].content[1].type, 'input_image');
  const pdf = [{ role: 'user', content: 'x', file: { name: 'a.pdf', data: 'data:application/pdf;base64,AA==' } }];
  await chat(fetcher, { kind: 'openai' }, { value: 'x', type: 'key' }, 'm', pdf, [], undefined, () => {});
  assert.equal(sent.input[0].content[1].type, 'input_file');
  await assert.rejects(chat(fetcher, { kind: 'gemini' }, { value: 'x', type: 'key' }, 'm', pdf, []), /PDF/);
});

test('web research sends only the question and lists the sources', async () => {
  const sent = [];
  const fetcher = async (url, init) => {
    sent.push(JSON.parse(init.body));
    return new Response(JSON.stringify({ output: [{ type: 'web_search_call' }, { type: 'message', content: [{ type: 'output_text', text: 'Antwort', annotations: [{ type: 'url_citation', url: 'https://example.org/a', title: 'Quelle A' }] }] }] }));
  };
  const profile = { kind: 'foundry', endpoint: 'https://muster.services.ai.azure.com/api/projects/p' };
  const reply = await research(fetcher, profile, { value: 'x', type: 'key' }, 'm', 'Was gilt?');
  assert.equal(sent[0].input, 'Was gilt?');
  assert.deepEqual(sent[0].tools, [{ type: 'web_search' }]);
  assert.match(reply.text, /Quelle A: https:\/\/example\.org\/a/);
  await assert.rejects(research(fetcher, { kind: 'openai' }, { value: 'x', type: 'key' }, 'm', 'f'), /nur über Microsoft Foundry/);
});

test('Vertex AI address is built from project and region only', () => {
  assert.equal(baseUrl({ kind: 'vertex', project: 'muster-projekt', region: 'europe-west3' }), 'https://europe-west3-aiplatform.googleapis.com/v1/projects/muster-projekt/locations/europe-west3/endpoints/openapi');
  assert.throws(() => baseUrl({ kind: 'vertex', project: 'muster-projekt', region: 'a.example.org/x' }));
});

test('external MCP: only https, only read-only tools, token goes to the server', async () => {
  const seen = [];
  const fetcher = async (url, init) => {
    const body = JSON.parse(init.body);
    seen.push(init.headers.Authorization);
    if (body.id === undefined) return new Response(null, { status: 202 });
    const result = body.method === 'tools/list' ? { tools: [{ name: 'search', annotations: { readOnlyHint: true } }, { name: 'delete' }] }
      : body.method === 'tools/call' ? { content: [{ type: 'text', text: 'Treffer' }] } : {};
    return new Response('event: message\ndata: ' + JSON.stringify({ jsonrpc: '2.0', id: body.id, result }) + '\n\n', { headers: { 'content-type': 'text/event-stream' } });
  };
  const g = await gateway(fetcher, [{ name: 'Muster', url: 'https://example.org/mcp', token: 'erfunden' }]);
  assert.deepEqual((await g.rpc({ method: 'tools/list' })).result.tools.map((t) => t.name), ['s1_search']);
  assert.equal((await g.rpc({ method: 'tools/call', params: { name: 's1_search', arguments: {} } })).result.content[0].text, 'Treffer');
  assert.ok((await g.rpc({ method: 'tools/call', params: { name: 's1_delete', arguments: {} } })).error);
  assert.ok(seen.every((a) => a === 'Bearer erfunden'));
  assert.throws(() => serverUrl('http://example.org/mcp'), /https/);
});

test('MCP sign-in: discovery, registration, PKCE and redirect to this computer', async () => {
  const reply = (body) => new Response(JSON.stringify(body));
  let challenge = '', exchanged;
  const fetcher = async (url, init) => {
    if (url.endsWith('/mcp')) return new Response('', { status: 401, headers: { 'www-authenticate': 'Bearer resource_metadata="https://example.org/meta"' } });
    if (url.endsWith('/meta')) return reply({ authorization_servers: ['https://example.org'] });
    if (url.includes('/.well-known/oauth-authorization-server')) return reply({ authorization_endpoint: 'https://example.org/authorize', token_endpoint: 'https://example.org/token', registration_endpoint: 'https://example.org/register' });
    if (url.endsWith('/register')) return reply({ client_id: 'c1' });
    exchanged = new URLSearchParams(init.body);
    return reply({ access_token: 'erfunden' });
  };
  const token = await signIn(fetcher, 'https://example.org/mcp', async (page) => {
    const q = new URL(page).searchParams;
    challenge = q.get('code_challenge');
    await fetch(`${q.get('redirect_uri')}?code=abc&state=${q.get('state')}`);
  });
  assert.equal(token, 'erfunden');
  assert.equal(createHash('sha256').update(exchanged.get('code_verifier')).digest('base64url'), challenge);
});

test('external MCP: an unmarked tool waits for confirmation, a destructive one is not offered', async () => {
  const sent = [];
  const fetcher = async (url, init) => {
    const body = JSON.parse(init.body);
    if (body.id === undefined) return new Response(null, { status: 202 });
    if (body.method === 'tools/call') sent.push(body.params);
    const result = body.method === 'tools/list' ? { tools: [{ name: 'add_card' }, { name: 'drop', annotations: { destructiveHint: true } }] } : { content: [{ type: 'text', text: 'ok' }] };
    return new Response(JSON.stringify({ jsonrpc: '2.0', id: body.id, result }));
  };
  const waiting = [];
  const g = await gateway(fetcher, [{ name: 'Muster', url: 'https://example.org/mcp' }], undefined, (c) => waiting.push(c));
  assert.deepEqual((await g.rpc({ method: 'tools/list' })).result.tools.map((t) => t.name), ['s1_add_card']);
  const named = await gateway(fetcher, [{ name: 'Muster', url: 'https://example.org/mcp' }], undefined, () => {}, true);
  assert.deepEqual((await named.rpc({ method: 'tools/list' })).result.tools.map((t) => t.name), ['s1_add_card', 's1_drop']);
  const answer = await g.rpc({ method: 'tools/call', params: { name: 's1_add_card', arguments: { front: 'A' } } });
  assert.match(answer.result.content[0].text, /"executed":false/);
  assert.equal(sent.length, 0);
  assert.equal((await waiting[0].run()).text, 'ok');
  assert.deepEqual(sent, [{ name: 'add_card', arguments: { front: 'A' } }]);
});

test('older tool results are not sent again, those of the previous question are', () => {
  const long = 'x'.repeat(2000);
  const history = [{ role: 'user', content: 'a' }, { role: 'tool', content: long, toolCallId: '1' }, { role: 'user', content: 'b' }, { role: 'tool', content: long, toolCallId: '2' }];
  const out = slim(history);
  assert.match(out[1].content, /entfernt/);
  assert.equal(out[3].content, long);
  assert.equal(history[1].content, long);
});
