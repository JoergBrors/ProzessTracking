// Optional check with a real model. Needs your own key in the environment; nothing is stored and only fictional prompts are sent.
// PT_AI_KIND=foundry|openai|gemini PT_AI_ENDPOINT=... PT_AI_KEY=... PT_AI_MODEL=... node scripts/ai-eval.mjs
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { AppService } from '../dist/service/app-service.js';
import { ask, LIMITS } from '../dist/service/ai/assistant.js';
import { createMcpServer } from '../dist/service/ai/mcp.js';

const { PT_AI_KIND: kind, PT_AI_ENDPOINT: endpoint, PT_AI_KEY: key, PT_AI_MODEL: model } = process.env;
if (!kind || !key || !model) { console.error('PT_AI_KIND, PT_AI_KEY und PT_AI_MODEL setzen (bei Foundry auch PT_AI_ENDPOINT).'); process.exit(2); }
const CASES = [
  ['Klassisch', 'Entwirf ein Projekt: Boden im Gartenhaus erneuern. Entscheide selbst.', (p) => p.some((x) => x.kind === 'draft')],
  ['Rückfragen', 'Ich möchte Hausanschlüsse bauen und verfolgen.', (p) => p.some((x) => x.kind === 'dialog')],
  ['Prozess', 'Entwirf ohne Rückfragen: 100 Hausanschlüsse in fünf Wellen. Genehmigung vor Tiefbau, Team fünf Tage vor dem Termin verbindlich, Messung vor Abnahme.', (p) => p.some((x) => x.kind === 'design' && x.preview.objects === 100)],
  ['Hilfe', 'Wie exportiere ich eine Master-Excel?', (p) => p.length === 0],
];
let failed = 0;
for (const [name, question, ok] of CASES) {
  const dir = mkdtempSync(join(tmpdir(), 'pt-eval-')), service = new AppService(dir, 60_000), proposals = [];
  try {
    const turn = await ask({ fetcher: fetch, profile: { kind, endpoint }, secret: { value: key, type: 'key' }, model, mcp: createMcpServer(service, 'eval', (p) => proposals.push(p)), limits: { ...LIMITS, tokens: 300_000 } }, [], question);
    const passed = ok(proposals);
    failed += passed ? 0 : 1;
    console.log(`${passed ? 'OK ' : 'NEIN'} ${name}: ${turn.used.map((u) => u.tool + (u.ok ? '' : '!')).join(', ')} (${turn.usage.input}/${turn.usage.output} Token)`);
  } catch (e) {
    failed++;
    console.log(`FEHLER ${name}: ${e.message}`);
  } finally { service.close(); rmSync(dir, { recursive: true, force: true }); }
}
process.exit(failed ? 1 : 0);
