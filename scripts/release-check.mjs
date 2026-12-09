// Before a tag v* is pushed: `npm run release:check`. It stops the known mistakes; it changes nothing.
//   1. the reference images are current (they only come from the CI runners, see the workflow "Prepare release", tag p<version>)
//   2. the tag for the version in package.json does not exist yet (a used number is never reused silently)
//   3. the working tree is clean and on main
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { checkStamp } from './visual-baseline.mjs';

const git = (...args) => execFileSync('git', args, { encoding: 'utf8' }).trim();
const version = JSON.parse(readFileSync('package.json', 'utf8')).version;
const problems = [];

const stamp = checkStamp();
if (!stamp.ok) problems.push(stamp.message);
if (git('tag', '-l', 'v' + version)) problems.push(`Der Tag v${version} existiert schon lokal.`);
if (git('ls-remote', '--tags', 'origin', 'v' + version)) problems.push(`Der Tag v${version} existiert schon auf GitHub.`);
if (git('status', '--porcelain')) problems.push('Es gibt nicht committete Änderungen.');
if (git('rev-parse', '--abbrev-ref', 'HEAD') !== 'main') problems.push('Der Tag gehört auf main.');

if (problems.length) {
  console.error('Nicht bereit für v' + version + ':\n- ' + problems.join('\n- '));
  process.exit(1);
}
console.log('Bereit für v' + version + ': Referenzbilder aktuell, Tag frei, Arbeitsbaum sauber, Branch main.');
