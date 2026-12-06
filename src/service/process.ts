// Utility process entry: all database and file work happens here, off the UI thread.
import { AppService } from './app-service.js';
import { migrateDataDir } from './datadir.js';
import { explain } from './errors.js';

const port = process.parentPort;
let service: AppService | null = null;
let startupError = '';
try {
  const [dataDir, formerDir, storeRoot] = process.argv.slice(2);
  if (formerDir) migrateDataDir(dataDir!, formerDir);
  service = new AppService(dataDir!, undefined, storeRoot || '');
} catch (e) {
  startupError = explain(e);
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
    port.postMessage({ id, error: explain(e) });
  }
});
