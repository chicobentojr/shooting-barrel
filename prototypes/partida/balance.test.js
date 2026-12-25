// Equilíbrio medido por robôs. Não mede diversão: isso só pessoas respondem.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { RULES } from './sim.js';
import { play, bots } from './bots.js';

const SEEDS = Array.from({ length: 150 }, (_, i) => i + 1);
const cache = new Map();
const runs = (name) => {
  if (!cache.has(name)) cache.set(name, SEEDS.map((s) => play(s, bots[name])));
  return cache.get(name);
};

test('ficar parado nunca vence', () => {
  assert.equal(runs('parado').filter((r) => r.won).length, 0);
});

test('jogar bem vence, mas não sempre', () => {
  const rate = runs('bom').filter((r) => r.won).length / SEEDS.length;
  assert.ok(rate >= 0.4 && rate <= 0.95, `taxa de vitória ${rate}`);
});

test('ficar forte não elimina a tensão: quem joga bem também perde no terço final', () => {
  const losses = runs('bom').filter((r) => !r.won); // derrotas no primeiro nível
  const late = losses.filter((r) => r.time > (RULES.bossAt + 10) * (2 / 3)).length;
  assert.ok(late / losses.length >= 0.3, `${late} de ${losses.length}`);
});

test('escolher bem vale mais que jogar distraído', () => {
  const wins = (n) => runs(n).filter((r) => r.won).length;
  assert.ok(wins('bom') >= wins('distraido') + 30, `${wins('bom')} x ${wins('distraido')}`);
});

test('primeiro nível dura de 60 a 90 s e termina 100x mais forte', () => {
  const won = runs('bom').filter((r) => r.won);
  for (const r of won) {
    assert.ok(r.firstTime >= 60 && r.firstTime <= 90, `durou ${r.firstTime}`);
    assert.ok(r.firstRatio >= 100, `ficou só ${r.firstRatio}x`);
  }
});

test('tiros na tela têm teto, para o celular aguentar', () => {
  assert.ok(Math.max(...runs('bom').map((r) => r.maxBullets)) <= 700);
});

test('o barril dourado é uma decisão: nem sempre, nem nunca', () => {
  const rate = (n) => runs(n).filter((r) => r.won).length / SEEDS.length;
  assert.ok(rate('bom') >= rate('ganancioso') + 0.1, `avaliar ${rate('bom')} x sempre ${rate('ganancioso')}`);
  assert.ok(rate('bom') >= rate('medroso') + 0.3, `avaliar ${rate('bom')} x nunca ${rate('medroso')}`);
});

test('o portal de jogadores ajuda, sem ser obrigatório', () => {
  const without = runs('solitario').filter((r) => r.won).length;
  const using = runs('bom').filter((r) => r.won).length;
  assert.ok(using > without, `${using} x ${without}`);
  assert.ok(without >= using * 0.4, `${using} x ${without}`);
});
