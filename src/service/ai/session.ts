// Calls of the assistant inside the data service. Nothing here runs unless the user has set up a provider and asks.
import type { AppService } from '../app-service.js';
import { ask } from './assistant.js';
import { createMcpServer } from './mcp.js';
import { listModels, testModel, type Fetch, type Message, type Profile, type Secret } from './providers.js';

type Connection = { profile: Profile; secret: Secret; model: string };

/** Stands in for a provider in tests of the user interface: calls one tool and repeats the project names. */
const fake: Fetch = async (url, init) => {
  const reply = (body: object) => new Response(JSON.stringify(body));
  if (!url.endsWith('/chat/completions')) return reply({ value: [{ name: 'test-modell' }] });
  const body = JSON.parse(String(init.body));
  const result = body.messages.find((m: any) => m.role === 'tool')?.content;
  const tool = body.tools?.[0]?.function.name;
  const message = result ? { content: 'Projekte: ' + JSON.parse(result).map((p: any) => p.name).join(', ') } : { content: '', tool_calls: [{ id: '1', function: { name: tool, arguments: '{}' } }] };
  return reply({ choices: [{ message }], usage: { total_tokens: 1 } });
};

export function createAssistant(service: AppService, version: string, simulated: boolean) {
  const fetcher: Fetch = simulated ? fake : (url, init) => fetch(url, init);
  const mcp = createMcpServer(service, version);
  let running: AbortController | null = null;
  return {
    models: (c: Connection) => listModels(fetcher, c.profile, c.secret, AbortSignal.timeout(30_000)),
    test: (c: Connection) => testModel(fetcher, c.profile, c.secret, c.model),
    async ask(c: Connection, history: Message[], question: string) {
      if (running) throw Error('Es läuft bereits eine Anfrage.');
      if (!c.model) throw Error('Bitte zuerst ein Modell eintragen.');
      if (!question.trim() || question.length > 4000 || !Array.isArray(history) || JSON.stringify(history).length > 500_000) throw Error('Die Frage ist leer oder der Verlauf zu lang. Bitte neu beginnen.');
      running = new AbortController();
      const timer = setTimeout(() => running?.abort(), 180_000);
      try {
        return await ask({ fetcher, ...c, mcp, signal: running.signal }, history, question.trim());
      } finally {
        clearTimeout(timer);
        running = null;
      }
    },
    cancel() { running?.abort(); },
  };
}
