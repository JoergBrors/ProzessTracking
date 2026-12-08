// External MCP servers of the assistant (mcp.json in the data folder, not in backups). Tokens are protected like the provider key.
import { app, safeStorage, shell } from 'electron';
import { randomUUID } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { signIn } from '../service/ai/oauth.js';
import { mention, serverUrl, type RemoteServer } from '../service/ai/remote-mcp.js';

interface Stored { id: string; name: string; url: string; secret?: string }
const file = () => join(app.getPath('userData'), 'mcp.json');
const plain = () => !app.isPackaged && process.env['PT_AI_FAKE'] === '1' && process.platform !== 'win32';
const read = (): Stored[] => { try { return JSON.parse(readFileSync(file(), 'utf8')) as Stored[]; } catch { return []; } };
const write = (list: Stored[]) => writeFileSync(file(), JSON.stringify(list), { mode: 0o600 });
function seal(token: string): string {
  if (plain()) return Buffer.from(token).toString('base64');
  if (!safeStorage.isEncryptionAvailable()) throw Error('Das Betriebssystem bietet keinen geschützten Speicher. Das Token wird nicht gespeichert.');
  return safeStorage.encryptString(token).toString('base64');
}
function open(s: Stored): RemoteServer {
  if (!s.secret) return { name: s.name, url: s.url };
  const bytes = Buffer.from(s.secret, 'base64');
  try { return { name: s.name, url: s.url, token: plain() ? bytes.toString('utf8') : safeStorage.decryptString(bytes) }; } catch { return { name: s.name, url: s.url }; }
}
const find = (list: Stored[], id: unknown) => list.find((s) => s.id === id) ?? (() => { throw Error('Diesen Server gibt es nicht mehr.'); })();

/** Without tokens: for the window. */
export const list = () => read().map(({ id, name, url, secret }) => ({ id, name, url, signedIn: !!secret }));
export function add(input: any) {
  const url = serverUrl(input?.url), all = read(), token = String(input?.token ?? '').trim().slice(0, 8000);
  if (all.length >= 8) throw Error('Höchstens 8 Server.');
  if (all.some((s) => s.url === url)) throw Error('Dieser Server ist bereits eingetragen.');
  write([...all, { id: randomUUID(), name: String(input?.name ?? '').trim().slice(0, 60) || new URL(url).hostname, url, ...(token ? { secret: seal(token) } : {}) }]);
  return list();
}
export function remove(id: unknown) { write(read().filter((s) => s.id !== id)); return list(); }
export async function login(id: unknown) {
  const token = await signIn((url, init) => fetch(url, init), find(read(), id).url, (url) => shell.openExternal(url));
  const all = read();
  find(all, id).secret = seal(token);
  write(all);
  return list();
}
export const one = (id: unknown) => open(find(read(), id));
/** All servers, or the ones named with "@" in the question. */
export function select(named: unknown) {
  const wanted = Array.isArray(named) ? named.map(String) : [];
  const servers = read().filter((s) => !wanted.length || wanted.includes(mention(s.name))).map(open);
  return { servers, explicit: wanted.length > 0 };
}
