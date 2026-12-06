import assert from 'node:assert/strict';
import test from 'node:test';
import { computeRow, evalFormula, orderFormulas } from '../../dist/domain/v2/formula.js';
import { choices, duplicateDisplays, resolve, resolveMany } from '../../dist/domain/v2/lists.js';
import { formatValue, numberOf, parseDecimal, parseValue } from '../../dist/domain/v2/fieldtypes.js';
import { accept, checkReturned, format, newCounter, nextNumber, parseId, reserve, schemaProblem } from '../../dist/domain/v2/numbering.js';

const val = (type, raw) => { const r = parseValue(type, raw); return r.ok ? r.value : 'FEHLER:' + r.error; };

test('Feldtypen: Zahl, Währung, Prozent in deutscher und englischer Schreibweise', () => {
  assert.equal(parseDecimal('1.234,56'), 1234.56);
  assert.equal(parseDecimal('1234,5'), 1234.5);
  assert.equal(parseDecimal('1234.5'), 1234.5);
  assert.equal(parseDecimal('1.234'), 1234, 'a dot group of three digits is thousands (German input)');
  assert.equal(parseDecimal('-3,5'), -3.5);
  for (const bad of ['', 'abc', '1,2,3', '1.2.3,4', '12,5.1', '1e5', '--1']) assert.equal(parseDecimal(bad), null, bad);
  assert.equal(val('Zahl', ' 12,50 '), '12.5');
  assert.equal(val('Währung', '1.234,5 €'), '1234.50');
  assert.equal(val('Prozent', '12,5 %'), '12.5');
  assert.match(val('Zahl', 'zwölf'), /^FEHLER/);
});

test('Feldtypen: Datum prüft den Kalender, Ja/Nein, URL (nur http/https), E-Mail, Steuerzeichen', () => {
  assert.equal(val('Datum', '12.01.2027'), '2027-01-12');
  assert.equal(val('Datum', '2028-02-29'), '2028-02-29');
  for (const bad of ['2027-02-29', '31.04.2027', '2027-13-01', '2027-1-1', 'morgen']) assert.match(val('Datum', bad), /^FEHLER/, bad);
  assert.equal(val('Ja/Nein', 'ja'), 'Ja'); assert.equal(val('Ja/Nein', 'FALSE'), 'Nein'); assert.match(val('Ja/Nein', 'vielleicht'), /^FEHLER/);
  assert.equal(val('URL', 'https://example.org/a'), 'https://example.org/a');
  for (const bad of ['javascript:alert(1)', 'file:///c:/x', 'example.org']) assert.match(val('URL', bad), /^FEHLER/, bad);
  assert.equal(val('E-Mail', 'a.b@example.org'), 'a.b@example.org'); assert.match(val('E-Mail', 'a@b'), /^FEHLER/);
  assert.match(val('Text', 'a\u0000b'), /^FEHLER/);
  assert.match(val('Text', 'x'.repeat(1001)), /^FEHLER/);
  assert.equal(val('Zahl', ''), '', 'empty stays empty (required is a rule, not a type)');
});

test('Feldtypen: Anzeige in deutscher Schreibweise und Rückweg', () => {
  assert.equal(formatValue('Zahl', '1234.5'), '1.234,5');
  assert.equal(formatValue('Währung', '1234.5'), '1.234,50 €');
  assert.equal(formatValue('Währung', '-0.5'), '-0,50 €');
  assert.equal(formatValue('Prozent', '12.5'), '12,5 %');
  assert.equal(formatValue('Datum', '2027-01-12'), '12.01.2027');
  for (const [t, v] of [['Zahl', '1234567.25'], ['Währung', '999.99'], ['Datum', '2027-12-31']]) assert.equal(val(t, formatValue(t, v)), v, t);
  assert.equal(numberOf('12.5'), 12.5); assert.equal(numberOf('x'), null);
});

const entries = [
  { id: 'PMO', list: 'Teams', display: 'Projektmanagement', active: true },
  { id: 'DEV', list: 'Teams', display: 'Backend', active: true },
  { id: 'OLD', list: 'Teams', display: 'Altteam', active: false },
  { id: 'P01', list: 'Personen', display: 'Projektleitung A', parent: 'PMO', active: true },
  { id: 'P02', list: 'Personen', display: 'Entwicklung A', parent: 'DEV', active: true },
];
test('Listen: stabile ID, abhängige Auswahl, inaktive und mehrdeutige Einträge', () => {
  assert.equal(resolve(entries, 'Teams', 'Backend').entry.id, 'DEV');
  assert.equal(resolve(entries, 'Personen', 'Entwicklung A', 'DEV').ok, true);
  assert.match(resolve(entries, 'Personen', 'Entwicklung A', 'PMO').error, /Obergruppe/);
  assert.match(resolve(entries, 'Teams', 'Altteam').error, /inaktiv/);
  assert.match(resolve(entries, 'Teams', 'Gibt es nicht').error, /nicht/);
  const twice = [...entries, { id: 'X', list: 'Teams', display: 'Backend', active: true }];
  assert.deepEqual(duplicateDisplays(twice, 'Teams'), ['Backend']);
  assert.match(resolve(twice, 'Teams', 'Backend').error, /mehrdeutig/);
  assert.deepEqual(choices(entries, 'Teams').map((e) => e.id), ['PMO', 'DEV'], 'inactive entries are not offered');
  assert.deepEqual(choices(entries, 'Personen', 'PMO').map((e) => e.id), ['P01']);
  // renaming keeps the id
  const renamed = entries.map((e) => (e.id === 'DEV' ? { ...e, display: 'Entwicklung' } : e));
  assert.equal(resolve(renamed, 'Teams', 'Entwicklung').entry.id, 'DEV');
  assert.deepEqual(resolveMany(entries, 'Teams', 'Backend; Projektmanagement').ids, ['DEV', 'PMO']);
  assert.match(resolveMany(entries, 'Teams', 'Backend;Backend').error, /mehrfach/);
});

test('Formeln: Reihenfolge, Zyklus, Fehler je Feld, Rundung', () => {
  const defs = [{ field: 'Rest', expr: '[Budget] - [Ist]' }, { field: 'Rest %', expr: '[Rest] / [Budget] * 100' }];
  assert.deepEqual(orderFormulas([...defs].reverse()).map((d) => d.field), ['Rest', 'Rest %'], 'a formula can use another formula field');
  assert.throws(() => orderFormulas([{ field: 'A', expr: '[B]' }, { field: 'B', expr: '[A] + 1' }]), /zyklus/i);
  const r = computeRow(defs, { Budget: 3, Ist: 1 });
  assert.equal(r.values['Rest'], 2); assert.equal(r.values['Rest %'], 66.66666667);
  const e = computeRow(defs, { Budget: 0, Ist: 0 });
  assert.match(e.errors['Rest %'], /Division/); assert.equal(e.values['Rest %'], null);
  assert.match(computeRow(defs, { Budget: 1 }).errors['Rest'], /Ist/);
  for (const attack of ['process.exit()', 'constructor.constructor("return 1")()', '[A];[B]', '1 ** 2']) assert.equal(typeof evalFormula(attack, () => 1), 'string', attack);
});

test('Nummernkreis: Schema, Format, Auslesen, Überlauf', () => {
  assert.equal(schemaProblem('AP-{YYYY}-{SEQ:4}'), null);
  for (const bad of ['AP', 'AP-{SEQ:4}-{SEQ:2}', '{YYYY}{YYYY}{SEQ:3}', 'A{X}{SEQ:3}', '{SEQ:0}', '{SEQ:10}', 'AP-{SEQ:4']) assert.ok(schemaProblem(bad), bad);
  assert.equal(format('AP-{YYYY}-{SEQ:4}', 12, 2027), 'AP-2027-0012');
  assert.deepEqual(parseId('AP-{YYYY}-{SEQ:4}', 'AP-2027-0012'), { seq: 12, year: 2027 });
  assert.equal(parseId('AP-{YYYY}-{SEQ:4}', 'AP-2027-12'.replace('12', 'x')), null);
  assert.equal(parseId('N.{SEQ:3}', 'N.007').seq, 7, 'special characters of the schema are literal');
  assert.throws(() => format('X{SEQ:2}', 100, 2027), /Überlauf/);
});

test('Nummernkreis: fortlaufend, nie wiederverwendet, Jahreswechsel, Überlauf ändert nichts', () => {
  let c = newCounter('AP-{YYYY}-{SEQ:2}', { reset: 'Jährlich' });
  const ids = [];
  for (let i = 0; i < 3; i++) { const n = nextNumber(c, 2027); ids.push(n.id); c = n.counter; }
  assert.deepEqual(ids, ['AP-2027-01', 'AP-2027-02', 'AP-2027-03']);
  const y = nextNumber(c, 2028); assert.equal(y.id, 'AP-2028-01', 'yearly reset');
  const stepped = newCounter('K-{SEQ:3}', { start: 10, step: 5 });
  assert.equal(nextNumber(stepped, 2027).id, 'K-010');
  let full = newCounter('Z-{SEQ:2}', { start: 98 }); full = nextNumber(full, 2027).counter; full = nextNumber(full, 2027).counter;
  assert.equal(full.last, 99);
  const before = JSON.stringify(full);
  assert.throws(() => nextNumber(full, 2027), /Überlauf/);
  assert.equal(JSON.stringify(full), before, 'the state is untouched after an overflow');
});

test('Nummernkreis: Reservierung für Offline-Delegation, Rückgabe prüfen, Kollisionen', () => {
  let c = newCounter('AP-{YYYY}-{SEQ:4}');
  for (let i = 0; i < 11; i++) c = nextNumber(c, 2027).counter;
  const r = reserve(c, 'DEL-001', 10, 2027);
  assert.deepEqual([r.reservation.from, r.reservation.to], [12, 21]);
  c = r.counter;
  assert.equal(nextNumber(c, 2027).id, 'AP-2027-0022', 'the main counter continues behind the reserved block');
  assert.throws(() => reserve(c, 'DEL-001', 1, 2027), /schon/);
  const existing = new Set(['AP-2027-0001']);
  assert.deepEqual(checkReturned(c, 'DEL-001', ['AP-2027-0012', 'AP-2027-0013'], existing), []);
  const problems = checkReturned(c, 'DEL-001', ['AP-2027-0030', 'AP-2027-0012', 'AP-2027-0012', 'AP-2027-0001', 'AP-2026-0013', 'XX'], existing).join('|');
  assert.match(problems, /0030: liegt außerhalb/); assert.match(problems, /0012: kommt mehrfach/); assert.match(problems, /0001: .*außerhalb|0001: gibt es/); assert.match(problems, /2026-0013: liegt außerhalb/); assert.match(problems, /XX: passt nicht/);
  assert.match(checkReturned(c, 'DEL-999', [], existing)[0], /keine Reservierung/);
  c = accept(c, 'DEL-001', ['AP-2027-0012']);
  assert.match(checkReturned(c, 'DEL-001', ['AP-2027-0012'], new Set()).join(), /schon übernommen/, 'a number is not accepted twice');
  // overflow in a reservation is refused before anything changes
  assert.throws(() => reserve(newCounter('Q-{SEQ:2}', { start: 95 }), 'D', 10, 2027), /Überlauf/);
});

test('Nummernkreis: zwei Reservierungen überschneiden sich nicht, Jahreswechsel überspringt Blöcke des Vorjahres nicht', () => {
  let c = newCounter('AP-{YYYY}-{SEQ:3}', { reset: 'Jährlich' });
  c = reserve(c, 'A', 5, 2027).counter; c = reserve(c, 'B', 5, 2027).counter;
  const [a, b] = c.reservations; assert.ok(a.to < b.from);
  const n = nextNumber(c, 2028);
  assert.equal(n.id, 'AP-2028-001', 'blocks of 2027 do not block 2028');
});
