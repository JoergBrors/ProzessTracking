// Store preflight: read-only. Writes a decision (proceed | blocked | decide | failed) to GITHUB_OUTPUT and the job summary.
// Exit code: 0 for proceed, blocked and decide (blocked is a waiting state, not a failed build); 1 for failed or unusable answers.
// Environment: STORE_PRODUCT_ID, AZURE_AD_TENANT_ID, AZURE_AD_APPLICATION_CLIENT_ID, AZURE_AD_APPLICATION_SECRET; argument: the Store version of the package.
import { appendFileSync, writeFileSync } from 'node:fs';
import { fetchState, getToken } from './api.mjs';
import { decide } from './state.mjs';

const e = process.env;
const candidate = process.argv[2];
const out = (k, v) => e['GITHUB_OUTPUT'] && appendFileSync(e['GITHUB_OUTPUT'], `${k}=${v}\n`);
const summary = (t) => e['GITHUB_STEP_SUMMARY'] && appendFileSync(e['GITHUB_STEP_SUMMARY'], t + '\n');
try {
  for (const k of ['STORE_PRODUCT_ID', 'AZURE_AD_TENANT_ID', 'AZURE_AD_APPLICATION_CLIENT_ID', 'AZURE_AD_APPLICATION_SECRET']) if (!e[k]) throw new Error(`${k} fehlt`);
  const token = await getToken({ tenant: e['AZURE_AD_TENANT_ID'], client: e['AZURE_AD_APPLICATION_CLIENT_ID'], secret: e['AZURE_AD_APPLICATION_SECRET'] }, fetch, { onRetry: (i, err) => console.log(`::warning::Temporärer Fehler, Versuch ${i}: ${err.message}`) });
  const state = await fetchState(e['STORE_PRODUCT_ID'], token, fetch, { onRetry: (i, err) => console.log(`::warning::Temporärer Fehler, Versuch ${i}: ${err.message}`) });
  const d = decide(state, candidate);
  writeFileSync(e['RUNNER_TEMP'] ? e['RUNNER_TEMP'] + '/store-state.json' : 'store-state.json', JSON.stringify({ decision: d, published: state.published, pending: state.pending }, null, 2));
  out('status', d.status); out('published_version', d.publishedVersion ?? '');
  const lines = [`### Store preflight: ${d.status}`, `Paketversion ${candidate}, veröffentlicht ${d.publishedVersion ?? 'keine'} (${d.version}), TargetPublishMode ${d.mode ?? '?'}`,
    state.pending ? `Offene Einreichung: Status ${state.pending.status}` : 'Keine offene Einreichung',
    ...d.reasons.map((r) => '- Fehler: ' + r), ...d.notes.map((n) => '- ' + n),
    d.markets.length ? `Nicht verfügbare Märkte (NotAvailable, nur gemeldet, nichts geändert): ${d.markets.length}: ${d.markets.join(', ')}` : ''].filter(Boolean);
  summary(lines.join('\n')); console.log(lines.join('\n'));
  if (d.status === 'blocked') console.log('::notice::Zertifizierung läuft: Veröffentlichung ist blockiert, der Build ist in Ordnung.');
  if (d.status === 'decide') console.log('::warning::Offene Einreichung braucht eine Entscheidung; es wird nichts überschrieben.');
  process.exit(d.status === 'failed' ? 1 : 0);
} catch (err) {
  console.error('::error::Store preflight: ' + err.message); summary('### Store preflight: Fehler\n' + err.message); out('status', 'failed'); process.exit(1);
}
