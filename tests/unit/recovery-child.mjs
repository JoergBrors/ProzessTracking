// Replaces the mirrored set (or only recovers it) and dies without cleanup before the given step.
import { mirrorName, mirrorSet, recoverMirror } from '../../dist/service/backup.js';

const [mode, localDir, target, uuid, step] = process.argv.slice(2);
const die = (at) => { if (at === step) process.exit(9); };
if (mode === 'replace') mirrorSet(localDir, target, 'A', uuid, die);
else recoverMirror(target, mirrorName('A', uuid), die);
