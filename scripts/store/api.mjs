// Read-only client for the Microsoft Store submission REST API (manage.devcenter.microsoft.com v1.0).
// Only GET requests and the token request. Retries are bounded and only for temporary errors.
const HOST = 'https://manage.devcenter.microsoft.com';
export const TEMPORARY = [408, 429, 500, 502, 503, 504];

export async function withRetry(fn, { attempts = 4, delayMs = 2000, sleep = (ms) => new Promise((r) => setTimeout(r, ms)), onRetry = () => {} } = {}) {
  let last;
  for (let i = 1; i <= attempts; i++) {
    try { return await fn(i); } catch (e) {
      last = e;
      const temporary = e.temporary === true || (e.status && TEMPORARY.includes(e.status)) || e.name === 'TimeoutError' || e.cause?.code === 'ECONNRESET';
      if (!temporary || i === attempts) throw e;
      onRetry(i, e);
      await sleep(delayMs * 2 ** (i - 1));
    }
  }
  throw last;
}

async function call(fetchFn, url, init) {
  const res = await fetchFn(url, { ...init, signal: AbortSignal.timeout(60000) });
  if (!res.ok) { const e = new Error(`HTTP ${res.status} für ${init?.method ?? 'GET'} ${new URL(url).pathname.replace(/\/\d{10,}/g, '/<id>')}`); e.status = res.status; throw e; }
  return res.json();
}

export async function getToken({ tenant, client, secret }, fetchFn = fetch, retry = {}) {
  return withRetry(async () => {
    const body = new URLSearchParams({ grant_type: 'client_credentials', client_id: client, client_secret: secret, resource: HOST });
    const j = await call(fetchFn, `https://login.microsoftonline.com/${tenant}/oauth2/token`, { method: 'POST', body });
    if (!j.access_token) throw new Error('Kein Token erhalten');
    return j.access_token;
  }, retry);
}

/** Application, last published and pending submission as structured JSON. Nothing is changed. */
export async function fetchState(productId, token, fetchFn = fetch, retry = {}) {
  const get = (path) => withRetry(() => call(fetchFn, HOST + path, { headers: { Authorization: 'Bearer ' + token } }), retry);
  const app = await get(`/v1.0/my/applications/${productId}`);
  const load = async (ref) => (ref?.id ? get(`/v1.0/my/applications/${productId}/submissions/${ref.id}`) : null);
  const published = await load(app.lastPublishedApplicationSubmission);
  const pending = await load(app.pendingApplicationSubmission);
  return { app: { id: app.id, primaryName: app.primaryName }, published, pending };
}
