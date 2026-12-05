// Child process of the crash test: keeps rewriting until killed.
import { AppService } from '../../dist/service/app-service.js';

const [dir, uuid] = process.argv.slice(2);
const service = new AppService(dir);
process.stdout.write('ready\n');
for (let i = 0; ; i++) {
  const { info, data } = service.open(uuid);
  service.renameFields(uuid, info.revision, data.headers.map((h) => h.split('~')[0] + '~' + i));
  await new Promise((r) => setImmediate(r));
}
