// Utility process entry: all database and file work happens here, off the UI thread.
import { AppService } from './app-service.js';

const port = process.parentPort;
let service: AppService | null = null;
let startupError = '';
try {
  service = new AppService(process.argv[2]!);
} catch (e) {
  startupError = (e as Error).message;
}

port.on('message', async ({ data: { id, method, args } }: { data: { id: number; method: string; args: unknown[] } }) => {
  try {
    if (!service) throw Error(startupError);
    const fn = (service as unknown as Record<string, (...a: unknown[]) => unknown>)[method];
    if (typeof fn !== 'function') throw Error('Unbekannte Funktion.');
    const result = await fn.apply(service, args);
    if (method === 'close') service = null;
    port.postMessage({ id, result });
  } catch (e) {
    port.postMessage({ id, error: (e as Error).message });
  }
});
