// Sign-in at an MCP server: OAuth 2.1 with PKCE, dynamic client registration and a redirect to this computer only.
import { createHash, randomBytes } from 'node:crypto';
import { createServer } from 'node:http';
import type { Fetch } from './providers.js';
import { serverUrl } from './remote-mcp.js';

async function json(fetcher: Fetch, url: string, init: RequestInit = {}): Promise<any> {
  const response = await fetcher(serverUrl(url), { ...init, redirect: 'error', signal: AbortSignal.timeout(30_000) });
  if (!response.ok) throw Error('Anmeldung nicht möglich: Status ' + response.status + '.');
  return response.json();
}

/** `open` shows the sign-in page in the user's browser. Returns the access token. */
export async function signIn(fetcher: Fetch, server: string, open: (url: string) => unknown, timeout = 180_000): Promise<string> {
  const resource = serverUrl(server);
  const probe = await fetcher(resource, { method: 'POST', redirect: 'error', headers: { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream' }, body: '{"jsonrpc":"2.0","id":1,"method":"ping"}', signal: AbortSignal.timeout(30_000) });
  const metadata = /resource_metadata="([^"]+)"/.exec(probe.headers.get('www-authenticate') ?? '')?.[1];
  if (probe.status !== 401 || !metadata) throw Error('Dieser Server bietet keine Anmeldung an. Er braucht keine, oder tragen Sie ein Token ein.');
  const issuer = new URL(serverUrl((await json(fetcher, metadata)).authorization_servers?.[0]));
  const config = await json(fetcher, `${issuer.origin}/.well-known/oauth-authorization-server${issuer.pathname.replace(/\/$/, '')}`);
  if (!config.registration_endpoint) throw Error('Der Anmeldedienst erlaubt keine automatische Registrierung. Bitte ein Token eintragen.');

  const verifier = randomBytes(32).toString('base64url'), state = randomBytes(16).toString('base64url');
  let done: (code: string) => void, failed: (e: Error) => void;
  const code = new Promise<string>((yes, no) => { done = yes; failed = no; });
  code.catch(() => {}); // awaited below
  const listener = createServer((request, response) => {
    const url = new URL(request.url ?? '/', 'http://127.0.0.1');
    if (url.pathname !== '/callback' || url.searchParams.get('state') !== state) { response.writeHead(404).end(); return; }
    const got = url.searchParams.get('code');
    response.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' }).end(got ? 'Angemeldet. Sie können dieses Fenster schließen.' : 'Die Anmeldung wurde nicht abgeschlossen.');
    if (got) done(got); else failed(Error('Die Anmeldung wurde abgelehnt.'));
  });
  await new Promise<void>((ready) => listener.listen(0, '127.0.0.1', ready));
  const timer = setTimeout(() => failed(Error('Die Anmeldung hat zu lange gedauert.')), timeout);
  try {
    const redirect = `http://127.0.0.1:${(listener.address() as { port: number }).port}/callback`;
    const client = await json(fetcher, config.registration_endpoint, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ client_name: 'ProzessTracking', redirect_uris: [redirect], grant_types: ['authorization_code'], response_types: ['code'], token_endpoint_auth_method: 'none' }),
    });
    const page = new URL(serverUrl(config.authorization_endpoint));
    for (const [k, v] of Object.entries({
      response_type: 'code', client_id: String(client.client_id), redirect_uri: redirect, state, resource,
      code_challenge: createHash('sha256').update(verifier).digest('base64url'), code_challenge_method: 'S256',
      ...(config.scopes_supported?.includes('mcp') ? { scope: 'mcp' } : {}),
    })) page.searchParams.set(k, v);
    await open(page.href);
    const token = await json(fetcher, config.token_endpoint, {
      method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ grant_type: 'authorization_code', code: await code, redirect_uri: redirect, client_id: String(client.client_id), code_verifier: verifier, resource, ...(client.client_secret ? { client_secret: String(client.client_secret) } : {}) }).toString(),
    });
    if (typeof token.access_token !== 'string') throw Error('Der Anmeldedienst hat kein Zugriffstoken geliefert.');
    return token.access_token;
  } finally {
    clearTimeout(timer);
    listener.close();
    listener.closeAllConnections();
  }
}
