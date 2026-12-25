// Separado de balance.test.js para os dois rodarem ao mesmo tempo.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { play, bots } from './bots.js';

const runs = Array.from({ length: 150 }, (_, i) => play(i + 1, bots.bom, 3));

test('os níveis seguintes continuam difíceis, mas possíveis', () => {
  const reached = (n) => runs.filter((r) => r.cleared >= n).length;
  for (const n of [2, 3]) {
    const rate = reached(n) / reached(n - 1);
    assert.ok(rate >= 0.3 && rate <= 0.9, `nível ${n}: ${rate.toFixed(2)} de ${reached(n - 1)}`);
  }
});
