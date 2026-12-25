import { test } from 'node:test';
import assert from 'node:assert/strict';
import { short } from './format.js';

test('números grandes usam k, m, b, t e nunca passam de 3 algarismos', () => {
  const cases = [[0.2, '1'], [999, '999'], [1000, '1k'], [1234, '1.2k'], [9960, '10k'], [45678, '46k'], [999499, '999k'], [999500, '1m'],
    [2.5e6, '2.5m'], [3e9, '3b'], [7.1e12, '7.1t'], [1e15, '1qa'], [1e18, '1qi']];
  for (const [n, out] of cases) assert.equal(short(n), out, String(n));
});

test('números além da última sigla continuam curtos', () => {
  for (const n of [1e40, 9.99e99, 1e300]) assert.ok(short(n).length <= 7, short(n));
});
