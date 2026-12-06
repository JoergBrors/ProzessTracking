// Pure rules for the Store release state machine (see docs/adr/0017-store-state-machine.md). No network, no I/O.
// Input: structured answers of the Store submission REST API (application, submission), not formatted CLI output.

/** Statuses of a pending submission that mean "Microsoft is working on it": we wait, we never touch it. */
export const IN_PROGRESS = ['PreProcessing', 'Certification', 'Release', 'PendingPublication', 'Publishing', 'CommitStarted'];
/** Statuses that need a human decision before anything else (an uncommitted draft, failed or cancelled work is not overwritten either). */
export const NEEDS_DECISION = ['CertificationFailed', 'PublishFailed', 'ReleaseFailed', 'PreProcessingFailed', 'CommitFailed', 'Canceled', 'PendingCommit'];
/** Warning codes that never stop a release. */
export const NON_FATAL_CODES = ['SalesUnsupportedWarning'];
export const EXPECTED_PUBLISH_MODE = 'Manual';

/** Store version a.b.c.d as numbers; null if malformed. */
export function parseVersion(v) {
  const m = /^(\d+)\.(\d+)\.(\d+)\.(\d+)$/.exec(String(v ?? ''));
  return m ? m.slice(1).map(Number) : null;
}
export function compareVersions(a, b) {
  const x = parseVersion(a), y = parseVersion(b);
  if (!x || !y) throw new Error(`Ungültige Version: ${!x ? a : b}`);
  for (let i = 0; i < 4; i++) if (x[i] !== y[i]) return x[i] < y[i] ? -1 : 1;
  return 0;
}
/** The package version electron-builder derives from an npm version: 0.9.0-rc.6 -> 0.9.0.0 (the pre-release part is dropped!). */
export function storeVersionOf(npmVersion) {
  const m = /^(\d+)\.(\d+)\.(\d+)/.exec(npmVersion);
  if (!m) throw new Error('Ungültige Version: ' + npmVersion);
  return `${m[1]}.${m[2]}.${m[3]}.0`;
}
/** Highest version among the packages of a submission. */
export function highestPackageVersion(submission) {
  const versions = (submission?.applicationPackages ?? []).map((p) => p.version).filter((v) => parseVersion(v));
  return versions.length ? versions.reduce((a, b) => (compareVersions(a, b) >= 0 ? a : b)) : null;
}

/** Warnings and errors from statusDetails, separated. Unknown warnings stay warnings; any error is fatal. */
export function splitDetails(statusDetails) {
  const errors = (statusDetails?.errors ?? []).map((e) => ({ code: e.code ?? '?', details: e.details ?? '' }));
  const warnings = (statusDetails?.warnings ?? []).map((w) => ({ code: w.code ?? '?', details: w.details ?? '' }));
  return { errors, warnings, fatalWarnings: warnings.filter((w) => !NON_FATAL_CODES.includes(w.code)).length, tolerated: warnings.filter((w) => NON_FATAL_CODES.includes(w.code)) };
}

/** Markets that are not available for sale (reported only, never changed). */
export function unavailableMarkets(submission) {
  const m = submission?.pricing?.marketSpecificPricings ?? {};
  return Object.entries(m).filter(([, v]) => v === 'NotAvailable').map(([k]) => k).sort();
}

/**
 * Decides what the pipeline may do.
 *   proceed  - nothing pending, version is higher, settings as expected: a new submission may be created (only if publishing is enabled)
 *   blocked  - a submission is in certification or being published: wait, not an error of the build
 *   decide   - a draft, failed or cancelled submission exists: a human decides, nothing is overwritten
 *   failed   - fatal precondition (version not higher, wrong publish mode, errors, no data)
 * state = { published: submission|null, pending: submission|null }, candidate = Store version of the package (a.b.c.0)
 */
export function decide(state, candidate, { expectedMode = EXPECTED_PUBLISH_MODE } = {}) {
  const reasons = [], notes = [];
  const { published, pending } = state;
  const publishedVersion = highestPackageVersion(published);
  let version = 'unknown';
  if (!parseVersion(candidate)) reasons.push(`Paketversion ungültig: ${candidate}`);
  else if (publishedVersion && compareVersions(candidate, publishedVersion) <= 0) {
    version = 'not-higher';
    reasons.push(`Paketversion ${candidate} ist nicht höher als die veröffentlichte ${publishedVersion}; der Store lehnt sie ab`);
  } else version = publishedVersion ? 'higher' : 'first';
  for (const s of [published, pending].filter(Boolean)) {
    const d = splitDetails(s.statusDetails);
    if (d.errors.length && s === published) reasons.push('Veröffentlichte Einreichung meldet Fehler');
    for (const w of d.tolerated) notes.push(`Warnung (nicht fatal): ${w.code}`);
    for (const w of d.warnings.filter((w) => !d.tolerated.includes(w))) notes.push(`Warnung: ${w.code} ${w.details}`.trim());
  }
  const mode = (pending ?? published)?.targetPublishMode;
  if (mode && mode !== expectedMode) reasons.push(`TargetPublishMode ist ${mode}, erwartet ${expectedMode}`);
  else if (!mode) notes.push('TargetPublishMode nicht erkennbar');
  let status;
  if (reasons.length) status = 'failed';
  else if (!pending) status = 'proceed';
  else if (IN_PROGRESS.includes(pending.status)) { status = 'blocked'; notes.push(`Einreichung ${pending.id} ist im Status ${pending.status}: warten, nichts ändern`); }
  else if (NEEDS_DECISION.includes(pending.status) || pending.status === 'None' || !pending.status) { status = 'decide'; notes.push(`Einreichung ${pending.id} hat Status ${pending.status ?? 'unbekannt'}: Entscheidung nötig, es wird nichts überschrieben`); }
  else { status = 'decide'; notes.push(`Unbekannter Status ${pending.status}: Entscheidung nötig`); }
  if (pending) {
    const d = splitDetails(pending.statusDetails);
    for (const e of d.errors) { notes.push(`Fehler in der offenen Einreichung: ${e.code} ${e.details}`.trim()); if (status !== 'failed') status = 'decide'; }
  }
  return { status, reasons, notes, version, publishedVersion, markets: unavailableMarkets(pending ?? published), mode: mode ?? null };
}
