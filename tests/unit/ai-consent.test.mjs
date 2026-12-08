import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { grant, missing, NOTICE_VERSION, providerRecipient, reportMail, searchRecipient, serverRecipient } from '../../dist/service/ai/consent.js';
import { policyMarkdown } from '../../dist/renderer/privacy-text.js';

const provider = providerRecipient('openai', 'https://api.openai.com/v1');

test('consent is per recipient: another endpoint, search or server is asked again', () => {
  const records = grant([provider], [], '2026-12-08T00:00:00Z');
  assert.equal(missing([provider], records).length, 0);
  for (const other of [providerRecipient('foundry', 'https://x.services.ai.azure.com'), searchRecipient(provider), serverRecipient('S', 'https://s/mcp', false)]) assert.equal(missing([other], records).length, 1);
});

test('project content for a server needs more than the server alone; an older notice does not count', () => {
  const plain = serverRecipient('S', 'https://s/mcp', false), wide = serverRecipient('S', 'https://s/mcp', true);
  assert.equal(missing([wide], grant([plain], [], 'x')).length, 1);
  assert.equal(missing([plain], grant([wide], [], 'x')).length, 0);
  assert.equal(missing([provider], [{ id: provider.id, name: '', at: '', version: NOTICE_VERSION - 1 }]).length, 1);
});

test('the published privacy policy is the one shown in the application', () => {
  assert.equal(readFileSync(new URL('../../docs/privacy-policy.md', import.meta.url), 'utf8').replaceAll('\r\n', '\n'), policyMarkdown());
});

test('a report goes to the support address and carries only the start of the answer', () => {
  const url = new URL(reportMail('x'.repeat(600) + 'GEHEIM', '3.0.0', 'openai', 'm'));
  assert.equal(url.pathname, 'support@brors.net');
  assert.ok(url.searchParams.get('body').includes('[gekürzt]'));
  assert.ok(!url.searchParams.get('body').includes('GEHEIM'));
});
