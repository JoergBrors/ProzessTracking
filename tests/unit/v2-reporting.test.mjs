import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { reportOf, riskLevel, riskScore, scopeOf } from '../../dist/domain/v2/reporting.js';
import { validateRelations } from '../../dist/domain/v2/relations.js';
import { AppService } from '../../dist/service/app-service.js';
import { tempDir } from './helpers.mjs';

const base = { v: 1, blocks: [{ id: 'b1', name: 'Nord' }], blockOf: { 'NE4-001': 'b1', 'NE4-002': 'b1' }, links: [] };
const risk = (over = {}) => ({ id: 'R1', risk: 'Lieferverzug', probability: 'Mittel', impact: 'Hoch', measure: 'Früh bestellen', owner: 'PL', ...over });
const aud = (over = {}) => ({ id: 'A1', name: 'Management', sections: ['Kennzahlen', 'Risiken'], fields: [], ...over });
const bad = (rel, re) => assert.throws(() => validateRelations({ ...base, ...rel }, ['NE4-001', 'NE4-002'], 5), re);

test('Berichtseinstellungen werden geprüft', () => {
  assert.doesNotThrow(() => validateRelations({ ...base, audiences: [aud({ fields: [1, 2], block: 'b1' })], risks: [risk()] }, ['NE4-001', 'NE4-002'], 5));
  bad({ audiences: [aud({ sections: ['Geheim'] })] }, /Ansichten/);
  bad({ audiences: [aud({ fields: [9] })] }, /Felder/);
  bad({ audiences: [aud({ fields: [1, 1] })] }, /Felder/);
  bad({ audiences: [aud({ block: 'nix' })] }, /Themenblock/);
  bad({ audiences: [aud(), aud({ id: 'A2' })] }, /mehrfach/);
  bad({ audiences: [aud({ name: ' ' })] }, /Profil/);
  bad({ risks: [risk({ probability: 'Sehr hoch' })] }, /Niedrig, Mittel oder Hoch/);
  bad({ risks: [risk(), risk()] }, /mehrfach/);
  bad({ risks: [risk({ risk: '' })] }, /Risiko/);
});

test('Risikostufe', () => {
  assert.deepEqual([riskScore(risk()), riskLevel(risk())], [6, 'hoch']);
  assert.equal(riskLevel(risk({ probability: 'Niedrig', impact: 'Niedrig' })), 'niedrig');
  assert.equal(riskLevel(risk({ probability: 'Mittel', impact: 'Mittel' })), 'mittel');
});

test('Bericht enthält nur gewählte Abschnitte, Felder und Objekte des Themenblocks (Datenminimierung)', (t) => {
  const service = new AppService(tempDir());
  t.after(() => { try { service.close(); } catch { /* closed */ } });
  const uuid = service.createExample('b');
  const audiences = [aud({ id: 'A1', sections: ['Kennzahlen', 'Objekte', 'Risiken'], fields: [1], block: 'b1' })];
  service.setRelations(uuid, service.repo.info(uuid).revision, { ...base, audiences, risks: [risk(), risk({ id: 'R2', probability: 'Niedrig', impact: 'Niedrig' })] });
  const data = service.repo.data(uuid);
  assert.deepEqual([...scopeOf(data, audiences[0])].sort(), ['NE4-001', 'NE4-002']);
  const sheets = reportOf(data, audiences[0], 'Demo', '2027-01-04');
  assert.deepEqual(sheets.map((s) => s.name), ['Übersicht', 'Objekte', 'Risiken']);
  const objects = sheets[1].rows;
  assert.deepEqual(objects[0], ['Objekt-ID', 'Fortschritt (%)', 'Status', 'Straße']);
  assert.equal(objects.length, 3, 'header and two objects of the block');
  const text = JSON.stringify(sheets);
  assert.ok(!text.includes('Bemerkungen') && !text.includes('Teamzuordnung'), 'fields that were not chosen are not in the file');
  assert.ok(!text.includes('NE4-003'), 'objects outside the block are not in the file');
  assert.equal(sheets[2].rows[1][0], 'R1', 'highest risk first');
  assert.match(JSON.stringify(sheets[0].rows), /keine Zugriffsbeschränkung/);
  // no sections: only the overview
  assert.deepEqual(reportOf(data, { ...audiences[0], sections: [] }, 'Demo', '2027-01-04').map((s) => s.name), ['Übersicht']);
});

test('Dienst: Bericht schreiben, Portfolio über alle aktiven Projekte', (t) => {
  const dir = tempDir(), service = new AppService(dir);
  t.after(() => { try { service.close(); } catch { /* closed */ } });
  const a = service.createExample('b'), b = service.createExample('a');
  service.setRelations(a, service.repo.info(a).revision, { ...base, audiences: [aud()], risks: [risk()] });
  const out = join(dir, 'bericht.xlsx');
  service.exportReport(a, 'A1', out);
  const text = readFileSync(out).toString('utf8');
  assert.ok(text.includes('Lieferverzug') && text.includes('Management'));
  assert.throws(() => service.exportReport(a, 'A9', out), /Profil/);
  const rows = service.portfolio();
  assert.equal(rows.length, 2);
  assert.equal(rows.find((r) => r.uuid === a).highRisks, 1);
  assert.equal(rows.find((r) => r.uuid === b).highRisks, 0);
  service.archive(b, true);
  assert.equal(service.portfolio().length, 1, 'archived projects are not part of the portfolio');
  const file = join(dir, 'portfolio.xlsx');
  service.exportPortfolio(file);
  assert.ok(readFileSync(file).toString('utf8').includes('Fortschritt Ø'));
});
