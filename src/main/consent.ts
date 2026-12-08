// Consent to external transfers (ai-consent.json in the data folder: not in the database, backups or exports).
import { app, shell } from 'electron';
import { readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { grant, missing, POLICY_LINKS, providerRecipient, reportMail, searchRecipient, serverRecipient, type ConsentRecord, type Recipient } from '../service/ai/consent.js';
import { baseUrl, type Profile } from '../service/ai/providers.js';
import * as ai from './ai.js';
import * as servers from './mcp-servers.js';

export interface Request { mode?: string; named?: unknown; server?: unknown }
const file = () => join(app.getPath('userData'), 'ai-consent.json');
const read = (): ConsentRecord[] => { try { const list = JSON.parse(readFileSync(file(), 'utf8')); return Array.isArray(list) ? list : []; } catch { return []; } };

/** Derived here from the stored settings, never taken from the window. */
function needed(request: Request): Recipient[] {
  if (request.server !== undefined) {
    const s = servers.one(request.server);
    return [serverRecipient(s.name, s.url, false)];
  }
  const profile: Profile = ai.connection().profile;
  const provider = providerRecipient(profile.kind, baseUrl(profile));
  if (request.mode === 'web') return [provider, searchRecipient(provider)];
  if (request.mode !== 'mcp') return [provider];
  const chosen = servers.select(request.named);
  return [provider, ...chosen.servers.map((s) => serverRecipient(s.name, s.url, chosen.explicit))];
}
export const open = (request: Request) => missing(needed(request), read());
export function give(request: Request, declared: unknown) {
  if (declared !== true) throw Error('Ohne die Erklärung zu Daten Dritter wird nichts übertragen.');
  writeFileSync(file(), JSON.stringify(grant(needed(request), read(), new Date().toISOString())), { mode: 0o600 });
}
export function demand(request: Request) {
  if (open(request).length) throw Error('Ohne Ihre Datenschutz-Einwilligung wird nichts übertragen.');
}
export const records = () => read().map(({ name, at }) => ({ name, at }));
export const revoke = () => rmSync(file(), { force: true });
/** Opens the prepared report in the mail program; the application itself sends nothing. */
export async function report(answer: unknown, simulated: boolean) {
  const s = ai.status();
  const url = reportMail(answer, app.getVersion(), s.kind ?? '', s.model ?? '');
  if (!simulated) await shell.openExternal(url);
  return url;
}
export function openPolicy(key: unknown) {
  const url = POLICY_LINKS[String(key)];
  if (url) void shell.openExternal(url);
}
