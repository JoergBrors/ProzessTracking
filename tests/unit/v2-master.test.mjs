import assert from 'node:assert/strict';
import { existsSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { checkMaster } from '../../dist/domain/v2/contract.js';
import { masterSheets, skippedProfiles } from '../../dist/domain/v2/master.js';
import { AppService } from '../../dist/service/app-service.js';
import { readBack } from '../../dist/service/xlsx.js';
import { tempDir } from './helpers.mjs';

test('Demo B bringt V2-Felddefinitionen mit und erfüllt den Excel-Vertrag', (t) => {
  const dir = tempDir();
  const service = new AppService(dir);
  t.after(() => { try { service.close(); } catch { /* closed */ } });
  const uuid = service.createExample('b');
  const info = service.repo.info(uuid), data = service.repo.data(uuid);
  assert.ok(data.defs, 'Demo B hat Felddefinitionen');
  const sheets = masterSheets(data, { id: uuid, name: info.name, revision: info.revision });
  assert.deepEqual(checkMaster(sheets).filter((f) => f.severity === 'error'), []);
  assert.equal(sheets['Arbeitspakete'].length, 51);
  assert.equal(sheets['Nummernkreise'][1][4], '50');

  const path = join(dir, 'master.xlsx');
  service.exportProject(uuid, path, 'master');
  assert.ok(existsSync(path));
  assert.ok(readFileSync(path).length > 1000);
  rmSync(path);
});

test('Export der Mastervorlage wird abgewiesen, wenn der Vertrag verletzt ist', (t) => {
  const dir = tempDir();
  const service = new AppService(dir);
  t.after(() => { try { service.close(); } catch { /* closed */ } });
  const uuid = service.createExample('b');
  const data = service.repo.data(uuid);
  data.defs.fields.find((f) => f.type === 'Zahl').type = 'Unbekannt';
  const sheets = masterSheets(data, { id: uuid, name: 'x', revision: 1 });
  assert.ok(checkMaster(sheets).some((f) => f.code === 'field-type'));
});

test('Import: Export und Import ergeben dasselbe Projekt (Werte, Definitionen, Schritte, Layout)', (t) => {
  const dir = tempDir();
  const service = new AppService(dir);
  t.after(() => { try { service.close(); } catch { /* closed */ } });
  const uuid = service.createExample('b');
  const data = service.repo.data(uuid);
  const sheets = masterSheets(data, { id: uuid, name: 'Kopie', revision: 1 });
  const copy = service.importMaster('', sheets);
  const back = service.repo.data(copy);
  assert.equal(service.repo.info(copy).name, 'Kopie');
  assert.deepEqual(back.rows, data.rows);
  assert.deepEqual(back.headers, data.headers);
  // List ids are not part of the workbook (lists are named there), so compare by list name; counter names are not either.
  const byName = (d) => JSON.stringify({ ...d, counters: d.counters.map((c) => ({ ...c, name: '' })), lists: d.lists.map((l) => l.name), fields: d.fields.map((f) => ({ ...f, list: d.lists.find((l) => l.id === f.list)?.name })),
    entries: d.entries.map((e) => ({ ...e, list: d.lists.find((l) => l.id === e.list)?.name })) });
  assert.equal(byName(back.defs), byName(data.defs));
  assert.deepEqual(back.steps.map((s) => ({ col: s.col, required: s.required, deps: [...s.deps].sort(), kind: s.kind })),
    data.steps.map((s) => ({ col: s.col, required: s.required, deps: [...s.deps].sort(), kind: s.kind })));
  assert.deepEqual(back.layout, data.layout);
});

test('Import: Vertragsverletzung und fremde Form werden abgewiesen, es entsteht kein Projekt', (t) => {
  const dir = tempDir();
  const service = new AppService(dir);
  t.after(() => { try { service.close(); } catch { /* closed */ } });
  const uuid = service.createExample('b');
  const before = service.overview().projects.length;
  const sheets = masterSheets(service.repo.data(uuid), { id: uuid, name: 'x', revision: 1 });
  sheets['Arbeitspakete'][1][4] = 'BA 9';
  assert.throws(() => service.importMaster('', sheets), /Vertrag/);
  assert.throws(() => service.importMaster('', { Projekt: 'kein Array' }), /Ungültige Mastervorlage/);
  assert.throws(() => service.importMaster('', [1]), /Ungültige Mastervorlage/);
  assert.equal(service.overview().projects.length, before);
});

test('Mastervorlage: Struktur (Themenblöcke und Abhängigkeiten) geht hin und zurück', (t) => {
  const service = new AppService(tempDir());
  t.after(() => { try { service.close(); } catch { /* closed */ } });
  const uuid = service.createExample('b');
  const rel = { v: 1, blocks: [{ id: 'b1', name: 'Straße 1' }, { id: 'b2', name: 'Montage', parent: 'b1' }], blockOf: { 'NE4-001': 'b2', 'NE4-002': 'b1' },
    links: [{ from: 'NE4-001', to: 'NE4-002', type: 'EA', lag: 2 }, { from: 'NE4-002', to: 'NE4-003', type: 'AA', lag: -1 }] };
  service.setRelations(uuid, service.repo.info(uuid).revision, rel);
  const data = service.repo.data(uuid);
  const sheets = masterSheets(data, { id: uuid, name: 'Mit Struktur', revision: 1 });
  assert.deepEqual(checkMaster(sheets).filter((f) => f.severity === 'error'), []);
  assert.equal(sheets['Abhängigkeiten'].length, 3);
  const copy = service.importMaster('', sheets);
  assert.deepEqual(service.repo.data(copy).rel, rel);
  // The checker catches a cycle and an unknown object in the blocks.
  const broken = { ...sheets, 'Abhängigkeiten': [...sheets['Abhängigkeiten'], ['NE4-003', 'NE4-001', 'EA', '0']] };
  assert.ok(checkMaster(broken).some((f) => f.code === 'cycle'));
  const blocks = { ...sheets, 'Themenblöcke': [sheets['Themenblöcke'][0], ['b1', 'Straße 1', '', 'NE4-001; NE4-777']] };
  assert.ok(checkMaster(blocks).some((f) => f.code === 'block-object'));
});

test('Mastervorlage: Meilensteine mit Soll und berechneter Prognose', (t) => {
  const service = new AppService(tempDir());
  t.after(() => { try { service.close(); } catch { /* closed */ } });
  const uuid = service.createExample('b');
  const data = service.repo.data(uuid);
  const dur = data.headers.indexOf('Bemerkungen'); // any free text column serves as duration column here
  const rows = data.rows.map((r, i) => r.map((v, c) => (c === dur ? (i === 1 ? '0' : '2') : v)));
  const rel = { v: 1, blocks: [], blockOf: {}, links: [{ from: 'NE4-001', to: 'NE4-002', type: 'EA', lag: 0 }],
    plan: { start: '2027-01-04', durationCol: dur, dateCol: data.headers.indexOf('Montagetermin'), defaultDays: 1, workdays: [1, 2, 3, 4, 5], holidays: [] } };
  const sheets = masterSheets({ ...data, rows, rel }, { id: uuid, name: 'Plan', revision: 1 });
  const ms = sheets['Meilensteine'];
  assert.equal(ms.length, 2);
  assert.deepEqual([ms[1][0], ms[1][3]], ['NE4-002', '2027-01-06']);
  assert.deepEqual(checkMaster(sheets).filter((f) => f.severity === 'error'), []);
});

test('Mastervorlage: Sprints, Board und Zuordnung gehen hin und zurück; Methode Agil', (t) => {
  const service = new AppService(tempDir());
  t.after(() => { try { service.close(); } catch { /* closed */ } });
  const uuid = service.createExample('b');
  const col = service.repo.data(uuid).headers.indexOf('Begehung');
  const rel = { v: 1, blocks: [], blockOf: {}, links: [], agile: {
    sprints: [{ id: 'S1', goal: 'Login', start: '2027-01-04', end: '2027-01-15' }, { id: 'S2', goal: '', start: '2027-01-18', end: '2027-01-29' }],
    sprintOf: { 'NE4-001': 'S1', 'NE4-002': 'S2' },
    board: { statusCol: col, columns: [{ name: 'Offen' }, { name: 'In Bearbeitung', wip: 3 }, { name: 'Erledigt', done: true }] } } };
  service.setRelations(uuid, service.repo.info(uuid).revision, rel);
  const sheets = masterSheets(service.repo.data(uuid), { id: uuid, name: 'Agil', revision: 1 });
  assert.equal(sheets['Projekt'][1][2], 'Agil');
  assert.deepEqual(checkMaster(sheets).filter((f) => f.severity === 'error'), []);
  const copy = service.importMaster('', sheets);
  assert.deepEqual(service.repo.data(copy).rel.agile, rel.agile);
  const broken = { ...sheets, 'Sprints': [...sheets['Sprints'], ['S3', '', '2027-01-20', '2027-02-05']] };
  assert.ok(checkMaster(broken).some((f) => f.code === 'sprint-overlap'));
  const wip = { ...sheets, 'Kanban': [['Spalte', 'WIP-Limit'], ['Offen', '0']] };
  assert.ok(checkMaster(wip).some((f) => f.code === 'wip-limit'));
});

test('Mastervorlage: Adressaten und Risiken gehen hin und zurück; unbekannter Scope wird nicht erweitert', (t) => {
  const service = new AppService(tempDir());
  t.after(() => { try { service.close(); } catch { /* closed */ } });
  const uuid = service.createExample('b');
  const rel = { v: 1, blocks: [{ id: 'b1', name: 'Nord' }], blockOf: { 'NE4-001': 'b1' }, links: [],
    audiences: [{ id: 'A1', name: 'Management', sections: ['Kennzahlen', 'Risiken'], fields: [1, 2], block: 'b1' }, { id: 'A2', name: 'PMO', sections: ['Kennzahlen', 'Objekte'], fields: [] }],
    risks: [{ id: 'R1', risk: 'Lieferverzug', probability: 'Mittel', impact: 'Hoch', measure: 'Früh bestellen', owner: 'PL' }] };
  service.setRelations(uuid, service.repo.info(uuid).revision, rel);
  const sheets = masterSheets(service.repo.data(uuid), { id: uuid, name: 'Berichte', revision: 1 });
  assert.deepEqual(checkMaster(sheets).filter((f) => f.severity === 'error'), []);
  assert.equal(sheets['Adressaten'][1][2], 'Themenblock=b1; Felder=Straße|Hausnummer');
  const copy = service.repo.data(service.importMaster('', sheets)).rel;
  assert.deepEqual(copy.audiences, rel.audiences);
  assert.deepEqual(copy.risks, rel.risks);
  // A scope the app does not understand must not turn into "whole project": the profile is skipped and the checker warns.
  const odd = { ...sheets, 'Adressaten': [sheets['Adressaten'][0], ['Backend', 'Kennzahlen', 'Backend-Team']] };
  assert.ok(checkMaster(odd).some((f) => f.code === 'audience-scope' && f.severity === 'warn'));
  assert.equal(service.repo.data(service.importMaster('', odd)).rel?.audiences, undefined);
  const wrong = { ...sheets, 'Risiken': [sheets['Risiken'][0], ['R1', 'x', 'Sehr hoch', 'Hoch', '', '']] };
  assert.ok(checkMaster(wrong).some((f) => f.code === 'risk-level'));
});

test('Mastervorlage: Planungskalender (Start, Spalten, Arbeitstage, Feiertage) geht hin und zurück und wird geprüft', (t) => {
  const service = new AppService(tempDir());
  t.after(() => { try { service.close(); } catch { /* closed */ } });
  const uuid = service.createExample('b');
  const h = service.repo.data(uuid).headers;
  const plan = { start: '2027-01-04', durationCol: h.indexOf('Bemerkungen'), dateCol: h.indexOf('Montagetermin'), defaultDays: 2, workdays: [1, 2, 3, 4, 6], holidays: ['2027-01-06', '2027-05-01'] };
  const rel = { v: 1, blocks: [], blockOf: {}, links: [{ from: 'NE4-001', to: 'NE4-002', type: 'EA', lag: 0 }], plan };
  service.setRelations(uuid, service.repo.info(uuid).revision, rel);
  const sheets = masterSheets(service.repo.data(uuid), { id: uuid, name: 'Plan', revision: 1 });
  assert.equal(sheets['Planung'][5][1], 'Mo;Di;Mi;Do;Sa');
  assert.deepEqual(checkMaster(sheets).filter((f) => f.severity === 'error'), []);
  assert.deepEqual(service.repo.data(service.importMaster('', sheets)).rel, rel);
  // no duration/date column: empty cells come back as null
  const bare = { ...rel, plan: { ...plan, durationCol: null, dateCol: null, holidays: [] } };
  service.setRelations(uuid, service.repo.info(uuid).revision, bare);
  const s2 = masterSheets(service.repo.data(uuid), { id: uuid, name: 'Plan', revision: 1 });
  assert.deepEqual(service.repo.data(service.importMaster('', s2)).rel.plan, bare.plan);
  const code = (sh) => checkMaster(sh).map((f) => f.code);
  const set = (key, value) => ({ ...sheets, 'Planung': sheets['Planung'].map((r) => (r[0] === key ? [key, value] : r)) });
  assert.ok(code(set('Projektstart', '2027-02-30')).includes('plan-start'));
  assert.ok(code(set('Dauerfeld', 'Gibt es nicht')).includes('plan-field'));
  assert.ok(code(set('Standarddauer', 'x')).includes('plan-default'));
  assert.ok(code(set('Arbeitstage', 'Mo;Mo')).includes('plan-workdays'));
  assert.ok(code(set('Arbeitstage', 'Montag')).includes('plan-workdays'));
  assert.ok(code({ ...sheets, 'Feiertage': [['Datum'], ['2027-01-06'], ['2027-01-06']] }).includes('duplicate-id'));
  assert.ok(code({ ...sheets, 'Feiertage': [['Datum'], ['bald']] }).includes('holiday-date'));
});

test('Mastervorlage: Profil-IDs bleiben erhalten; Dateien ohne ID-Spalte und übersprungene Profile', (t) => {
  const service = new AppService(tempDir());
  t.after(() => { try { service.close(); } catch { /* closed */ } });
  const uuid = service.createExample('b');
  const rel = { v: 1, blocks: [], blockOf: {}, links: [],
    audiences: [{ id: 'A3', name: 'Management', sections: ['Kennzahlen'], fields: [] }, { id: 'A7', name: 'PMO', sections: ['Objekte'], fields: [] }] };
  service.setRelations(uuid, service.repo.info(uuid).revision, rel);
  const sheets = masterSheets(service.repo.data(uuid), { id: uuid, name: 'P', revision: 1 });
  assert.deepEqual(sheets['Adressaten'][0], ['Profil', 'Ansichten', 'Scope', 'ID']);
  assert.deepEqual(service.repo.data(service.importMaster('', sheets)).rel.audiences.map((a) => a.id), ['A3', 'A7']);
  // old files have no ID column: still valid, IDs are assigned
  const old = { ...sheets, 'Adressaten': sheets['Adressaten'].map((r) => r.slice(0, 3)) };
  assert.deepEqual(checkMaster(old).filter((f) => f.severity === 'error'), []);
  assert.deepEqual(service.repo.data(service.importMaster('', old)).rel.audiences.map((a) => a.id), ['A1', 'A2']);
  // duplicate or malformed IDs are rejected; an ID that is free keeps the others stable
  const dup = { ...sheets, 'Adressaten': [sheets['Adressaten'][0], ['X', 'Kennzahlen', 'Projekt', 'A1'], ['Y', 'Kennzahlen', 'Projekt', 'A1']] };
  assert.ok(checkMaster(dup).some((f) => f.severity === 'error'));
  const bad = { ...sheets, 'Adressaten': [sheets['Adressaten'][0], ['X', 'Kennzahlen', 'Projekt', 'xyz']] };
  assert.ok(checkMaster(bad).some((f) => f.code === 'audience-id'));
  const mixed = { ...sheets, 'Adressaten': [sheets['Adressaten'][0], ['Fremd', 'Kennzahlen', 'Backend-Team', 'A1'], ['Ok', 'Kennzahlen', 'Projekt', '']] };
  assert.deepEqual(skippedProfiles(mixed), ['Fremd']);
  assert.deepEqual(service.repo.data(service.importMaster('', mixed)).rel.audiences.map((a) => [a.id, a.name]), [['A1', 'Ok']]);
});

// F04: the full number-range state survives the master workbook, so that no number is issued twice after a restore.
test('Mastervorlage: Nummernkreis-Zustand (Name, Jahr, Reservierungen, verbrauchte und geschlossene Nummern) geht verlustfrei hin und zurück', async (t) => {
  const service = new AppService(tempDir());
  t.after(() => { try { service.close(); } catch { /* closed */ } });
  const uuid = service.createExample('b');
  const modes = service.repo.data(uuid).headers.map((h) => (h === 'Straße' ? 'write' : 'read'));
  const out = join(tempDir(), 'r.xlsx');
  service.exportDelegation(uuid, out, [0], modes, { count: 5, delegation: 'Team Nord' });
  service.exportDelegation(uuid, out, [0], modes, { count: 3, delegation: 'Team Süd' });
  const data = service.repo.data(uuid);
  const counter = data.defs.counters[0];
  const customised = { ...counter, name: 'Objektnummern', year: 2026, reservations: [
    { ...counter.reservations[0], used: [51, 53], year: 2026, closed: true }, { ...counter.reservations[1], year: 2026 }] };
  service.setDefinitions(uuid, service.repo.info(uuid).revision, { ...data.defs, counters: [customised] });
  const sheets = masterSheets(service.repo.data(uuid), { id: uuid, name: 'Nummern', revision: 1 });
  assert.deepEqual(checkMaster(sheets).filter((f) => f.severity === 'error'), []);
  const copy = service.repo.data(service.importMaster('', sheets)).defs.counters[0];
  assert.deepEqual(copy, customised);
  // the restored counter does not issue a used or reserved number again
  const copyId = service.overview().projects.find((p) => p.uuid !== uuid).uuid;
  service.addObject(copyId, service.repo.info(copyId).revision, '', 'Neu');
  const rows = service.repo.data(copyId).rows;
  assert.equal(rows[rows.length - 1][0], 'NE4-059');
  // broken state is refused by the contract
  const bad = { ...sheets, 'Nummernkreis-Zustand': [...sheets['Nummernkreis-Zustand'], ['unbekannt', '', 'x', '', '', '', ''], [counter.id, 'Team Nord', '', '', '', '999', '']] };
  const codes = checkMaster(bad).map((f) => f.code);
  assert.ok(codes.includes('state-counter') && codes.includes('state-used'));
});

// F05: numbers, dates, currency and percentages are native Excel cells; IDs and risky text stay text.
test('Excel-Export: native Zellen für Zahl, Datum, Währung, Prozent; IDs mit führenden Nullen und Formeltext bleiben Text', async () => {
  const { workbook, serialOf } = await import('../../dist/service/xlsx.js');
  const file = workbook([{ name: 'Arbeitspakete', types: ['s', 'n', 'date', 'cur', 'pct', 's', 'n'],
    rows: [['ID', 'Zahl', 'Datum', 'Betrag', 'Anteil', 'Notiz', 'Groß'],
      ['007', '1234.5', '2027-01-12', '1999.90', '12.5', '=SUMME(A1)', '12345678901234567'],
      ['008', 'abc', '2027-02-30', '', '', '+x', '']] }]).toString('utf8');
  const sheet = file.split('<worksheet')[1];
  assert.match(sheet, /<c r="A2" s="1" t="inlineStr">.*?007/, 'leading zeros stay text');
  assert.match(sheet, /<c r="B2" s="5"><v>1234.5<\/v><\/c>/);
  assert.match(sheet, new RegExp(`<c r="C2" s="2"><v>${serialOf('2027-01-12')}</v></c>`));
  assert.equal(serialOf('2027-01-12'), 46399);
  assert.match(sheet, /<c r="D2" s="3"><v>1999.90<\/v><\/c>/);
  assert.match(sheet, /<c r="E2" s="4"><v>0.125<\/v><\/c>/);
  assert.match(sheet, /<c r="F2" s="6" t="inlineStr">.*?=SUMME/, 'formula-like text gets a quote prefix and is never a formula');
  assert.ok(!sheet.includes('<f>'));
  assert.match(sheet, /<c r="G2" t="inlineStr">.*?12345678901234567/, 'more than 15 digits stays text, not rounded');
  assert.match(sheet, /<c r="B3" t="inlineStr">.*?abc/, 'invalid values are not converted');
  assert.match(sheet, /<c r="C3" t="inlineStr">.*?2027-02-30/);
  assert.match(sheet, /<c r="F3" s="6" t="inlineStr">/);
  assert.ok(file.includes('xl/styles.xml') && file.includes('formatCode="yyyy'));
});

// F06: display field, layout order, explanations, table view, original Excel mapping and process gates survive the master workbook.
test('Mastervorlage: Anzeigefeld, Layoutreihenfolge, Hilfetexte, Tabellenansicht und Gates gehen verlustfrei hin und zurück', async (t) => {
  const service = new AppService(tempDir());
  t.after(() => { try { service.close(); } catch { /* closed */ } });
  const uuid = service.createDemo('A');
  const d0 = service.repo.data(uuid);
  const rev = () => service.repo.info(uuid).revision;
  const order = d0.headers.map((_, i) => i).reverse();
  service.setLayout(uuid, rev(), order.map((col, i) => ({ col, group: i % 2 ? 'Zweite Gruppe' : 'Erste Gruppe', width: i % 3 ? 'wide' : 'half' })));
  service.setHelp(uuid, rev(), { intro: 'Eigene Einleitung; mit Semikolon', fields: [{ col: 6, text: 'Text mit "Anführungszeichen" & <Tags>', values: 'Erledigt = fertig\nOffen = nicht begonnen' }] });
  const cols = d0.headers.map((_, i) => i).filter((c) => c !== d0.id).slice(0, 3);
  service.setEntry(uuid, rev(), { mode: 'table', columns: cols, card: cols.slice(0, 2), narrowCards: false, detail: 'list' });
  const plain = service.repo.data(uuid);
  const other = plain.headers.findIndex((_, c) => c !== plain.id && !plain.steps.some((st) => st.col === c));
  const second = plain.steps[1].col;
  service.saveRules(uuid, rev(), plain.steps.map((st, i) => (i === 0 ? { ...st, gates: [{ source: other, op: 'filled' }, { source: second, op: 'equals', expected: 'Erledigt' }] } : st)), true);
  const a = service.repo.data(uuid);
  assert.ok(a.steps.some((s) => s.gates?.length), 'the project has process gates');
  const sheets = masterSheets(a, { id: uuid, name: 'Konfig', revision: 1 });
  assert.deepEqual(checkMaster(sheets).filter((f) => f.severity === 'error'), []);
  const b = service.repo.data(service.importMaster('', sheets));
  for (const key of ['headers', 'id', 'label', 'layout', 'help', 'entry']) assert.deepEqual(b[key], a[key], key);
  // "no kind" and "status" mean the same (default kind), "no gates" and an empty list too: compared in that one normalisation only
  const steps = (d) => d.steps.map((s) => ({ ...s, kind: s.kind ?? 'status', gates: s.gates ?? [] }));
  assert.deepEqual(steps(b), steps(a), 'steps');
  assert.deepEqual(b.excelColumns, a.excelColumns);
  // a renamed display column is restored through the stored mapping, not through a header called "Name"
  const renamed = { ...a, headers: a.headers.map((h, i) => (i === a.label ? 'Bezeichnung des Objekts' : h)) };
  const c = service.repo.data(service.importMaster('', masterSheets(renamed, { id: uuid, name: 'X', revision: 1 })));
  assert.equal(c.label, a.label);
  assert.equal(c.headers[c.label], 'Bezeichnung des Objekts');
});

// F02: the master import applies the same type parser as every other way of entering a value.
test('Master-Import: ungültige Zahl- und Datumswerte werden wie bei der Eingabe abgewiesen', (t) => {
  const service = new AppService(tempDir());
  t.after(() => { try { service.close(); } catch { /* closed */ } });
  const uuid = service.createExample('b');
  const sheets = masterSheets(service.repo.data(uuid), { id: uuid, name: 'Typen', revision: 1 });
  const head = sheets['Arbeitspakete'][0], numberCol = head.indexOf('Wohneinheiten');
  assert.ok(numberCol >= 0);
  const bad = { ...sheets, 'Arbeitspakete': sheets['Arbeitspakete'].map((r, i) => (i === 1 ? r.map((v, c) => (c === numberCol ? 'viele' : v)) : r)) };
  assert.ok(checkMaster(bad).some((f) => f.code === 'type-value' && f.severity === 'error'));
  assert.throws(() => service.importMaster('', bad), /Vertrag/);
  assert.deepEqual(checkMaster(sheets).filter((f) => f.severity === 'error'), []);
});
