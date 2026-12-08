// Utility process entry: all database and file work happens here, off the UI thread.
import { createAssistant } from './ai/session.js';
import { AppService } from './app-service.js';
import { migrateDataDir } from './datadir.js';
import { explain } from './errors.js';

const port = process.parentPort;
let service: AppService | null = null;
let startupError = '';
let assistant: ReturnType<typeof createAssistant> | null = null;
try {
  const [dataDir, formerDir, store, version, ai] = process.argv.slice(2);
  if (formerDir) migrateDataDir(dataDir!, formerDir);
  service = new AppService(dataDir!, undefined, store === 'store');
  assistant = createAssistant(service, version ?? '', ai === 'fake', (text) => port.postMessage({ event: 'ai-text', text }), (step) => port.postMessage({ event: 'ai-step', text: step }));
} catch (e) {
  startupError = explain(e);
}

port.on('message', async ({ data: { id, method, args } }: { data: { id: number; method: string; args: unknown[] } }) => {
  try {
    if (!service) throw Error(startupError);
    const target = (method.startsWith('ai:') ? assistant : service) as unknown as Record<string, (...a: unknown[]) => unknown>;
    const fn = target[method.replace(/^ai:/, '')];
    if (typeof fn !== 'function') throw Error('Unbekannte Funktion.');
    const result = await fn.apply(target, args);
    if (method === 'close') service = null;
    port.postMessage({ id, result });
  } catch (e) {
    port.postMessage({ id, error: explain(e) });
  }
});
