// Epic #19: provider gateway and assistant loop against a simulated provider. No network, made-up keys.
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
