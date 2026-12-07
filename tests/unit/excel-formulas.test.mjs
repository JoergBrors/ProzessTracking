import { test } from 'node:test';
import assert from 'node:assert/strict';
import { masterSheets } from '../../dist/domain/v2/master.js';
import { excelFormulas } from '../../dist/domain/v2/excelview.js';
import { masterBook } from '../../dist/service/master-book.js';
import { tableable } from '../../dist/service/xlsx.js';

const data = {
  version: 1, headers: ['ID', 'Menge', 'Preis', 'Summe', 'Text', 'Aus Text'], id: 0, label: 0, steps: [],
  rows: [['A', '3', '2.5', '7.5', '4', '8'], ['B', '', '2', '', '', '']],
  defs: { v: 1, lists: [], entries: [], regexes: [], counters: [],
    fields: [{ col: 1, type: 'Zahl' }, { col: 2, type: 'Währung' }, { col: 3, type: 'Formel' }, { col: 4, type: 'Text' }, { col: 5, type: 'Formel' }],
    formulas: [{ id: 'f1', col: 3, expr: '[#1] * [#2]' }, { id: 'f2', col: 5, expr: '[#4]*2' }] },
};

test('formula fields on number columns become Excel formulas; text operands keep fixed values', () => {
  const f = excelFormulas(data);
  assert.deepEqual(f.map((x) => x.col), [3]);
  assert.equal(f[0].formula, 'IF(COUNT(B{r},C{r})<2,"",IFERROR(ROUND(B{r}*C{r},2),""))');
});

test('the master workbook has native tables, a calculated column and cached results', () => {
  const book = masterBook(data, masterSheets(data, { id: 'p', name: 'T', revision: 1 }), 'kompatibel').toString('utf8');
  assert.match(book, /<tableParts count="1">/);
  assert.match(book, /<calculatedColumnFormula>IF\(COUNT\(B2,C2\)/);
  assert.match(book, /<f>IF\(COUNT\(B3,C3\)[^<]*<\/f><v><\/v>/);
  assert.match(book, /<f>IF\(COUNT\(B2,C2\)[^<]*<\/f><v>7\.5<\/v>/);
});

test('a sheet with duplicate or empty headers keeps a plain filter', () => {
  assert.equal(tableable([['a', 'A'], ['1', '2']], { filter: true }), false);
  assert.equal(tableable([['a', ''], ['1', '2']], { filter: true }), false);
  assert.equal(tableable([['a', 'b'], ['1', '2']], { filter: true }), true);
});
