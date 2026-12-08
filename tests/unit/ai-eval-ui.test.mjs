// The local page of the model check must not answer other sites or requests without the token.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { request } from 'node:http';
import { startUi } from '../../scripts/ai-eval-ui.mjs';

test('model check page: only the own host and the token of the start address', async (t) => {
  const server = startUi({ open: false });
  t.after(() => server.close());
  await new Promise((done) => server.once('listening', done));
  const port = server.address().port;
  const call = (options, body) => new Promise((done) => {
    const r = request({ host: '127.0.0.1', port, ...options }, (res) => { let text = ''; res.on('data', (c) => { text += c; }); res.on('end', () => done({ status: res.statusCode, text })); });
    r.end(body);
  });
  const page = await call({ path: '/' });
  assert.equal(page.status, 200);
  assert.match(page.text, /type="password"/);
  assert.equal((await call({ path: '/', headers: { host: 'fremd.example' } })).status, 403);
  assert.equal((await call({ path: '/run', method: 'POST' }, '{}')).status, 403);
  assert.equal((await call({ path: '/run', method: 'POST', headers: { 'x-token': 'geraten' } }, '{}')).status, 403);
});
