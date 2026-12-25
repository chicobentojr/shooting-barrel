import { test } from 'node:test';
import assert from 'node:assert/strict';
import { next } from './modes.js';

test('Esc pausa e continua', () => {
  assert.equal(next('playing', 'esc'), 'paused');
  assert.equal(next('paused', 'esc'), 'playing');
});

test('Esc não faz nada antes da largada nem na tela final', () => {
  assert.equal(next('ready', 'esc'), 'ready');
  assert.equal(next('over', 'esc'), 'over');
});

test('trocar de aba pausa, e voltar a trocar não retoma sozinho', () => {
  assert.equal(next('playing', 'pause'), 'paused');
  assert.equal(next('paused', 'pause'), 'paused');
  assert.equal(next('over', 'pause'), 'over');
});

test('tocar na pista ou apertar uma tecla de movimento não tira da pausa', () => {
  assert.equal(next('ready', 'move'), 'playing');
  assert.equal(next('paused', 'move'), 'paused');
  assert.equal(next('over', 'move'), 'over');
});

test('reiniciar vale na pausa e no fim, nunca no meio da partida', () => {
  assert.equal(next('paused', 'restart'), 'playing');
  assert.equal(next('over', 'restart'), 'playing');
  assert.equal(next('playing', 'restart'), 'playing');
});
