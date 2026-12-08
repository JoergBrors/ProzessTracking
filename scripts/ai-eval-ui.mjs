// Local page for the model check. Listens only on this computer, needs the random token of the start address,
// and keeps the key in memory for the single request: nothing is stored or logged.
import { createServer } from 'node:http';
import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { EVAL_CASES, evaluate } from '../dist/service/ai/eval.js';
import { listModels } from '../dist/service/ai/providers.js';

const PAGE = `<!doctype html><html lang="de"><meta charset="utf-8"><title>Modellprüfung ProzessTracking</title>
<style>body{font:15px system-ui,sans-serif;max-width:70rem;margin:2rem auto;padding:0 1rem}label{display:block;margin:.6rem 0}input,select{display:block;width:100%;max-width:34rem;padding:.35rem}button{padding:.45rem .9rem;margin-right:.5rem}table{border-collapse:collapse;width:100%;margin-top:1rem}td,th{border:1px solid #999;padding:.3rem .5rem;text-align:left;vertical-align:top}</style>
<h1>Modellprüfung</h1>
<p>${EVAL_CASES.length} erfundene Aufträge gehen an den gewählten Anbieter. Es werden keine Projekte gelesen. Die Anfragen kosten wie normale Fragen. Der Schlüssel wird nicht gespeichert.</p>
<form autocomplete="off">
<label>Anbieter<select id="kind"><option value="foundry">Microsoft Foundry</option><option value="openai">OpenAI</option><option value="gemini">Google Gemini</option></select></label>
<label>Projekt-Endpunkt (nur Foundry)<input id="endpoint" placeholder="https://….services.ai.azure.com/api/projects/…"></label>
<label>Schlüssel<input id="key" type="password" autocomplete="off"></label>
<label>Modell oder Deployment<input id="model" list="models"></label><datalist id="models"></datalist>
<p><button type="button" id="load">Modelle abrufen</button><button type="submit" id="start">Prüfung starten</button></p>
</form>
<p id="status" role="status"></p>
<table><thead><tr><th>Modell<th>Prüffall<th>Ergebnis<th>Erwartet<th>Werkzeuge<th>Token Ein/Aus<th>Sekunden</tr></thead><tbody id="rows"></tbody></table>
<script>
const $ = (id) => document.getElementById(id);
const token = location.hash.slice(1);
async function call(path, extra) {
  const body = { kind: $('kind').value, endpoint: $('endpoint').value.trim(), key: $('key').value.trim(), ...extra };
  const response = await fetch(path, { method: 'POST', headers: { 'content-type': 'application/json', 'x-token': token }, body: JSON.stringify(body) });
  const result = await response.json();
  if (!response.ok) throw Error(result.error);
  return result;
}
$('load').onclick = async () => {
  try {
    $('status').textContent = 'Modelle werden abgerufen …';
    const found = await call('/models');
    $('models').replaceChildren(...found.models.map((m) => Object.assign(document.createElement('option'), { value: m })));
    if (found.models.length) { $('model').value = ''; $('model').focus(); }
    $('status').textContent = found.models.length ? found.models.length + ' Modelle zur Auswahl' : 'Nicht abfragbar: bitte den Namen eintragen.';
  } catch (e) { $('status').textContent = e.message; }
};
document.querySelector('form').onsubmit = async (event) => {
  event.preventDefault();
  const model = $('model').value.trim();
  if (!model || !$('key').value) return void ($('status').textContent = 'Bitte Schlüssel und Modell angeben.');
  $('start').disabled = true;
  let passed = 0;
  try {
    for (let i = 0; i < ${EVAL_CASES.length}; i++) {
      $('status').textContent = model + ': Prüffall ' + (i + 1) + ' von ${EVAL_CASES.length} läuft …';
      const r = await call('/run', { model, index: i });
      passed += r.passed ? 1 : 0;
      const row = document.createElement('tr');
      for (const text of [r.model, r.name, (r.passed ? 'bestanden' : 'nicht bestanden') + (r.problem ? ': ' + r.problem : ''), r.expected, r.tools || '–', r.input + ' / ' + r.output, r.seconds]) row.append(Object.assign(document.createElement('td'), { textContent: text }));
      $('rows').append(row);
    }
    $('status').textContent = model + ': ' + passed + ' von ${EVAL_CASES.length} bestanden';
  } catch (e) { $('status').textContent = e.message; }
  $('start').disabled = false;
};
</script></html>`;

export function startUi({ open = true } = {}) {
  const token = randomBytes(24).toString('hex');
  let host = '';
  const server = createServer(async (request, response) => {
    const send = (status, body, type = 'application/json') => { response.writeHead(status, { 'content-type': type + '; charset=utf-8', 'cache-control': 'no-store' }); response.end(body); };
    // a foreign host name would mean that another site reaches this server through the browser
    if (request.headers.host !== host) return send(403, '{"error":"abgelehnt"}');
    if (request.method === 'GET' && request.url === '/') return send(200, PAGE, 'text/html');
    if (request.method !== 'POST' || request.headers['x-token'] !== token) return send(403, '{"error":"abgelehnt"}');
    try {
      let text = '';
      for await (const chunk of request) { text += chunk; if (text.length > 20_000) throw Error('Anfrage zu groß'); }
      const input = JSON.parse(text);
      if (!['foundry', 'openai', 'gemini'].includes(input.kind) || !input.key) throw Error('Bitte Anbieter und Schlüssel angeben.');
      const profile = { kind: input.kind, endpoint: input.endpoint }, secret = { value: String(input.key), type: 'key' };
      const result = request.url === '/models' ? await listModels(fetch, profile, secret, AbortSignal.timeout(30_000))
        : await evaluate(fetch, profile, secret, String(input.model), Number(input.index), AbortSignal.timeout(300_000));
      send(200, JSON.stringify(result));
    } catch (e) { send(400, JSON.stringify({ error: e.message })); }
  });
  server.listen(0, '127.0.0.1', () => {
    host = '127.0.0.1:' + server.address().port;
    const address = `http://${host}/#${token}`;
    console.log(`Modellprüfung: ${address}\nBeenden mit Strg+C.`);
    if (!open) return;
    const [command, args] = process.platform === 'win32' ? ['cmd', ['/c', 'start', '""', address]] : [process.platform === 'darwin' ? 'open' : 'xdg-open', [address]];
    spawn(command, args, { stdio: 'ignore', detached: true }).on('error', () => {}).unref();
  });
  return server;
}
