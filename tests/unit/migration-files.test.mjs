// Files written by earlier program states (v0.9.2 and commit e8af226, fictitious demo data) must open without loss.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { copyFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { Repository } from '../../dist/service/repository.js';
import { readPtdb } from '../../dist/service/ptdb.js';
import { tempDir } from './helpers.mjs';

const fixtures = new URL('../fixtures/migration/', import.meta.url).pathname.replace(/^\/(\w:)/, '$1');

for (const version of ['v0.9.2', 'e8af226']) {
  test(`database and project file of ${version} open in the current version`, (t) => {
    const file = readPtdb(join(fixtures, version + '.ptdb'));
    const path = join(tempDir(t), 'p.db');
    copyFileSync(join(fixtures, version + '.db'), path);
    const repo = new Repository(path);
    try {
      const [info] = repo.list(), data = repo.data(info.uuid);
      assert.equal(info.name, 'Altbestand ' + version);
      const content = ({ rel: { statusLog, ...rel } = {}, ...d }) => ({ ...d, rel }); // migrated events carry new ids
      assert.deepEqual(content(data), content(file.data));
      assert.ok(data.rows.length > 0);
      if (version === 'e8af226') assert.deepEqual(data.rel.statusLog.map((e) => e.after), ['Neu', 'Fertig']);
    } finally { repo.close(); }
    assert.ok(readdirSync(join(path, '..')).some((f) => f.includes('.vor-migration-v1-')), 'a copy is kept before migrating');
  });
}
