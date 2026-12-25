import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isGameKey, direction } from './keys.js';

const press = (code, extra) => ({ code, ...extra });

test('A e D movem como as setas; lados opostos se anulam', () => {
  for (const code of ['KeyA', 'ArrowLeft']) assert.equal(direction(new Set([code])), -1, code);
  for (const code of ['KeyD', 'ArrowRight']) assert.equal(direction(new Set([code])), 1, code);
  assert.equal(direction(new Set(['KeyA', 'KeyD'])), 0);
  assert.equal(direction(new Set(['KeyA', 'ArrowLeft'])), -1, 'duas teclas não dobram a velocidade');
  assert.equal(direction(new Set(['KeyW'])), 0);
});

test('WASD inteiro é do jogo, mas atalhos do navegador não', () => {
  for (const code of ['KeyW', 'KeyA', 'KeyS', 'KeyD']) assert.ok(isGameKey(press(code)), code);
  assert.ok(!isGameKey(press('KeyQ')));
  for (const mod of ['ctrlKey', 'metaKey', 'altKey']) assert.ok(!isGameKey(press('KeyD', { [mod]: true })), mod);
});
