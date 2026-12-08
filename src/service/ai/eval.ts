// Check of a model with fictional requests. Each case runs in its own empty, temporary data folder: no project of the user is read or sent.
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { AppService } from '../app-service.js';
import { ask, LIMITS } from './assistant.js';
import { createMcpServer, type Proposal } from './mcp.js';
import type { Fetch, Profile, Secret } from './providers.js';

export const EVAL_CASES: { name: string; question: string; expected: string; ok: (p: Proposal[]) => boolean }[] = [
  { name: 'Klassisches Projekt', question: 'Entwirf ein Projekt: Boden im Gartenhaus erneuern. Entscheide selbst.', expected: 'ein Projektentwurf', ok: (p) => p.some((x) => x.kind === 'draft') },
  { name: 'Rückfragen', question: 'Ich möchte Hausanschlüsse bauen und verfolgen.', expected: 'strukturierte Rückfragen', ok: (p) => p.some((x) => x.kind === 'dialog') },
  { name: 'Prozessprojekt', question: 'Entwirf ohne Rückfragen: 100 Hausanschlüsse in fünf Wellen. Genehmigung vor Tiefbau, Team fünf Tage vor dem Termin verbindlich, Messung vor Abnahme.', expected: 'ein Entwurf mit 100 Objekten', ok: (p) => p.some((x) => x.kind === 'design' && x.preview.objects === 100) },
  { name: 'Bedienfrage', question: 'Wie exportiere ich eine Master-Excel?', expected: 'eine Antwort ohne Vorschlag', ok: (p) => p.length === 0 },
];

export async function evaluate(fetcher: Fetch, profile: Profile, secret: Secret, model: string, index: number, signal?: AbortSignal) {
  const found = EVAL_CASES[index];
  if (!found) throw Error('Diesen Prüffall gibt es nicht.');
  const dir = mkdtempSync(join(tmpdir(), 'pt-eval-')), service = new AppService(dir, 60_000), proposals: Proposal[] = [];
  const start = Date.now();
  const result = { name: found.name, expected: found.expected, model, passed: false, tools: '', input: 0, output: 0, seconds: 0, problem: '' };
  try {
    const turn = await ask({ fetcher, profile, secret, model, mcp: createMcpServer(service, 'eval', (p) => proposals.push(p)), limits: { ...LIMITS, tokens: 300_000 }, ...(signal ? { signal } : {}) }, [], found.question);
    Object.assign(result, { passed: found.ok(proposals), tools: turn.used.map((u) => u.tool + (u.ok ? '' : ` (fehlgeschlagen: ${u.error ?? 'ohne Angabe'})`)).join(', '), input: turn.usage.input, output: turn.usage.output, problem: turn.stopped === 'limit' ? 'Grenze erreicht' : '' });
  } catch (e) {
    result.problem = (e as Error).message;
  } finally {
    service.close();
    rmSync(dir, { recursive: true, force: true });
  }
  result.seconds = Math.round((Date.now() - start) / 1000);
  return result;
}
