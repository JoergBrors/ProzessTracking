// Assistant settings. The key is encrypted by the operating system, kept in the main process and never handed to the window.
// It lives in ai.json in the data folder: not in the database, so not in backups, exports or the master workbook.
import { app, safeStorage } from 'electron';
import { readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { baseUrl, type Profile, type ProviderKind, type Secret } from '../service/ai/providers.js';

interface Stored { profile: Profile; model: string; strong?: string; vision?: string; type: Secret['type']; secret: string }
const file = () => join(app.getPath('userData'), 'ai.json');
// Tests on build machines have no keychain to unlock.
const plain = () => !app.isPackaged && process.env['PT_AI_FAKE'] === '1' && process.platform !== 'win32';

function read(): Stored | null {
  try { return JSON.parse(readFileSync(file(), 'utf8')) as Stored; } catch { return null; }
}
const text = (v: unknown, max: number) => String(v ?? '').trim().slice(0, max);

export function status() {
  const s = read();
  return s ? { configured: true, kind: s.profile.kind, endpoint: s.profile.endpoint ?? '', project: s.profile.project ?? '', type: s.type, model: s.model, strong: s.strong ?? '', vision: s.vision ?? '', region: s.profile.region ?? '' } : { configured: false };
}

export function save(input: any) {
  const kind = input?.kind as ProviderKind;
  if (!['foundry', 'openai', 'gemini', 'vertex'].includes(kind)) throw Error('Bitte einen Anbieter wählen.');
  if (input.consent !== true) throw Error('Bitte der Übertragung an den Anbieter zustimmen.');
  const profile: Profile = { kind, ...(kind === 'foundry' ? { endpoint: text(input.endpoint, 300) } : {}), ...(kind === 'openai' && text(input.project, 100) ? { project: text(input.project, 100) } : {}), ...(kind === 'vertex' ? { project: text(input.project, 100), region: text(input.region, 40) } : {}) };
  const target = baseUrl(profile), before = read(), key = text(input.key, 8000);
  const type: Secret['type'] = kind === 'vertex' || (kind === 'foundry' && input.type === 'token') ? 'token' : 'key';
  let secret = '';
  if (key) {
    if (!plain() && !safeStorage.isEncryptionAvailable()) throw Error('Das Betriebssystem bietet keinen geschützten Speicher. Der Schlüssel wird nicht gespeichert.');
    secret = plain() ? Buffer.from(key).toString('base64') : safeStorage.encryptString(key).toString('base64');
  } else if (before && baseUrl(before.profile) === target && before.type === type) secret = before.secret;
  // a stored key is never sent to a host it was not entered for
  else throw Error('Bitte den Schlüssel eingeben.');
  writeFileSync(file(), JSON.stringify({ profile, model: text(input.model, 200), strong: text(input.strong, 200), vision: text(input.vision, 200), type, secret } satisfies Stored), { mode: 0o600 });
  return status();
}

export function forget() {
  rmSync(file(), { force: true });
  return status();
}

/** Profile, key and model for one call of the service. */
export function connection(): { profile: Profile; secret: Secret; model: string; strong: string; vision: string } {
  const s = read();
  if (!s) throw Error('Der Assistent ist noch nicht eingerichtet.');
  const bytes = Buffer.from(s.secret, 'base64');
  let value: string;
  try { value = plain() ? bytes.toString('utf8') : safeStorage.decryptString(bytes); } catch { throw Error('Der gespeicherte Schlüssel ist nicht lesbar. Bitte neu eingeben.'); }
  return { profile: s.profile, secret: { value, type: s.type }, model: s.model, strong: s.strong ?? '', vision: s.vision ?? '' };
}
