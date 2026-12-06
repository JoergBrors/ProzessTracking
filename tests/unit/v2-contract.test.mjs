import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { checkMaster, evalFormula, regexProblem } from '../../dist/domain/v2/contract.js';

const load = (n) => JSON.parse(readFileSync(new URL('../fixtures/v2/' + n, import.meta.url), 'utf8'));
const codes = (f) => [...new Set(f.map((x) => x.code))].sort();

test('V2-Vertrag: die korrigierte Beispieldatei hat keine Fehler', () => {
  const f = checkMaster(load('demo-master.json'));
  assert.deepEqual(f.filter((x) => x.severity === 'error'), []);
});

test('V2-Vertrag: das Konzept-Material (Branch concept/architecture-v2) entspricht dem Vertrag nicht', () => {
  const concept = load('concept-demo-data.json');
  // Step 1: the headers differ (Formatstatus instead of Formatversion, no Zielart in Formeln).
  assert.ok(codes(checkMaster(concept)).includes('header'));
  // Step 2: with only those headers adapted, the data-level inconsistencies of the concept fixture remain.
  const adapted = structuredClone(concept);
  adapted['Projekt'] = [['Projekt-ID', 'Name', 'Methode', 'Revision', 'Formatversion'], ['PRJ-2027-0001', 'IT-Kundenportal', 'Hybrid', '1', '2']];
  adapted['Formeln'] = [['ID', 'Zielart', 'Ziel', 'Ausdruck', 'Excel-Beispiel'], ...concept['Formeln'].slice(1).map((r) => [r[0], 'Feld', r[1], r[2], r[3]])];
  const found = codes(checkMaster(adapted));
  for (const expected of ['column-no-field', 'field-no-column', 'link-missing', 'list-value', 'rule-ref', 'layout-width', 'formula-target']) assert.ok(found.includes(expected), expected + ' in ' + found.join(', '));
});

test('V2-Vertrag: je ein Fehler wird gefunden (Zyklus, Termin, Dublette, Liste, abhängige Auswahl, Regex, Formelwert, Zähler, Delegation)', () => {
  const broken = (edit) => { const m = load('demo-master.json'); edit(m); return codes(checkMaster(m)); };
  const col = (m, name) => m['Arbeitspakete'][0].indexOf(name);
  assert.ok(broken((m) => m['Abhängigkeiten'].push(['AP-2027-0011', 'AP-2027-0001', 'EA', '0'])).includes('cycle'));
  assert.ok(broken((m) => { m['Arbeitspakete'][8][col(m, 'Planstart')] = '2027-02-01'; }).includes('schedule'));
  assert.ok(broken((m) => { m['Arbeitspakete'][2][0] = 'AP-2027-0001'; }).includes('duplicate-id'));
  assert.ok(broken((m) => { m['Arbeitspakete'][1][col(m, 'Status')] = 'Fertig'; }).includes('list-value'));
  assert.ok(broken((m) => { m['Arbeitspakete'][1][col(m, 'Verantwortlicher')] = 'Entwicklung A'; }).includes('dependent-value'));
  assert.ok(broken((m) => { m['Arbeitspakete'][1][0] = 'XX-1'; }).includes('regex-value'));
  assert.ok(broken((m) => { m['Arbeitspakete'][1][col(m, 'Restbudget EUR')] = '1'; }).includes('formula-value'));
  assert.ok(broken((m) => { m['Nummernkreise'][1][4] = '5'; }).includes('counter-behind'));
  assert.ok(broken((m) => { m['Nummernkreise'][1][8] = '8'; }).includes('reservation'));
  assert.ok(broken((m) => { m['Delegationen'][1][8] += ';Budget EUR'; }).includes('delegation-overlap'));
  assert.ok(broken((m) => { m['Projekt'][1][4] = '3'; }).includes('format-version'));
});

test('Formelsprache: nur Zahlen, [Feld], + - * / und Klammern; nichts wird als Code ausgeführt', () => {
  const v = (n) => ({ A: 10, B: 4 })[n] ?? null;
  assert.equal(evalFormula('[A] - [B] * 2', v), 2);
  assert.equal(evalFormula('([A] - [B]) / 2', v), 3);
  assert.equal(typeof evalFormula('[A] / 0', v), 'string');
  for (const bad of ['process.exit()', '[A] ** 2', '[Z]', 'constructor', '1 +', '(1']) assert.equal(typeof evalFormula(bad, v), 'string', bad);
});

test('Regex-Grenzen: gültig, Länge, ReDoS-Muster und Rückverweise werden abgewiesen', () => {
  assert.equal(regexProblem('^AP-[0-9]{4}-[0-9]{4}$'), null);
  assert.ok(regexProblem('(a+)+$'));
  assert.ok(regexProblem('(a|aa)+$'));
  assert.ok(regexProblem('(a)\\1'));
  assert.ok(regexProblem('['));
  assert.ok(regexProblem('a'.repeat(201)));
});
