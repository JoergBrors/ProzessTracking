// Read-only: certification status of the Store submissions (REST, GET only). Exit 0 unless the Store cannot be read.
import { appendFileSync } from 'node:fs';
import { fetchState, getToken } from './api.mjs';
import { IN_PROGRESS, highestPackageVersion, splitDetails } from './state.mjs';

export function describe(sub, label) {
  if (!sub) return `${label}: keine`;
  const d = splitDetails(sub.statusDetails);
  const phase = IN_PROGRESS.includes(sub.status) ? 'in Bearbeitung' : sub.status === 'Published' ? 'veröffentlicht' : 'Entscheidung nötig';
  return [`${label}: Status ${sub.status} (${phase}), Version ${highestPackageVersion(sub) ?? '?'}, TargetPublishMode ${sub.targetPublishMode ?? '?'}`,
    ...d.errors.map((e) => `  Fehler: ${e.code} ${e.details}`.trimEnd()), ...d.warnings.map((w) => `  Warnung${d.tolerated.includes(w) ? ' (nicht fatal)' : ''}: ${w.code}`)].join('\n');
}

if (process.argv[1]?.endsWith('status.mjs')) {
  const e = process.env;
  try {
    for (const k of ['STORE_PRODUCT_ID', 'AZURE_AD_TENANT_ID', 'AZURE_AD_APPLICATION_CLIENT_ID', 'AZURE_AD_APPLICATION_SECRET']) if (!e[k]) throw new Error(`${k} fehlt`);
    const onRetry = (i, err) => console.log(`::warning::Temporärer Fehler, Versuch ${i}: ${err.message}`);
    const token = await getToken({ tenant: e['AZURE_AD_TENANT_ID'], client: e['AZURE_AD_APPLICATION_CLIENT_ID'], secret: e['AZURE_AD_APPLICATION_SECRET'] }, fetch, { onRetry });
    const s = await fetchState(e['STORE_PRODUCT_ID'], token, fetch, { onRetry });
    const text = ['### Store: Zertifizierungsstatus (nur gelesen)', describe(s.published, 'Veröffentlicht'), describe(s.pending, 'Offene Einreichung')].join('\n');
    console.log(text);
    if (e['GITHUB_STEP_SUMMARY']) appendFileSync(e['GITHUB_STEP_SUMMARY'], '```\n' + text + '\n```\n');
  } catch (err) { console.error('::error::Store-Status: ' + err.message); process.exit(1); }
}
