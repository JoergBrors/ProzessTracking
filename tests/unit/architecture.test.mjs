// Guards of ADR 0023: no second interpretation of data outside the domain, every contract finding is described.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { CATALOG } from '../../dist/domain/v2/diagnostics.js';

const dir = (d) => new URL(`../../src/${d}/`, import.meta.url);
const sources = (d) => readdirSync(dir(d)).filter((f) => f.endsWith('.ts') && f !== 'help-content.ts').map((f) => [d + '/' + f, readFileSync(new URL(f, dir(d)), 'utf8')]);
const outside = [...sources('renderer'), ...sources('service'), ...sources('main')];

test('only the domain interprets values, calculates formulas and applies patterns', () => {
  for (const [name, text] of outside) {
    assert.doesNotMatch(text, /\bparseDecimal\(|\bcomputeRow\(|\broundAway\(/, name);
    assert.doesNotMatch(text, /new RegExp\([^)]*\.pattern/, name);
  }
});

test('the Excel reader has no own date or number rules', () => {
  const reader = readFileSync(new URL('xlsx-read.ts', dir('renderer')), 'utf8');
  assert.doesNotMatch(reader, /Date\.UTC|25569|86400000/);
  assert.match(reader, /numericCell\(/);
});

test('every finding code of the contract and its modules is described', () => {
  const codes = ['contract', 'management'].flatMap((f) => {
    const text = readFileSync(new URL(f + '.ts', dir('domain/v2')), 'utf8');
    return [...text.matchAll(/(?:find\([^,()]+, |code: )'([a-z][a-z-]+)'/g)].map((m) => m[1]);
  });
  assert.ok(codes.length > 50);
  assert.deepEqual([...new Set(codes)].filter((c) => c !== 'more' && !CATALOG[c]), []);
});
