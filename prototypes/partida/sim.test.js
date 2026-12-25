// Cada teste nasceu de um jeito de a partida falhar, listado antes do código.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRun, step, power, applyGate, startBuild, GATES, WEAPONS, RULES } from './sim.js';
import { play, bots } from './bots.js';

const SEEDS = Array.from({ length: 60 }, (_, i) => i + 1);
const emptyRun = () => Object.assign(createRun(1), { events: [], bossAt: Infinity });
const barrel = (o) => ({ id: 999, kind: 'barrel', x: 0, z: 10, half: 0.33, hp: 1, maxHp: 1, prize: false, ...o });

test('mesma semente e mesmos comandos dão o mesmo resultado', () => {
  assert.deepEqual(play(7, bots.bom), play(7, bots.bom));
  assert.notDeepEqual(play(7, bots.bom), play(8, bots.bom));
});

test('todo portal tem um ganho e um custo reais', () => {
  const axes = ['dmg', 'rate', 'shots', 'range', 'move', 'pierce'];
  for (const id of Object.keys(GATES)) {
    const before = startBuild();
    const after = applyGate(before, id);
    const up = axes.some((a) => after[a] > before[a]);
    const down = axes.some((a) => after[a] < before[a]) || after.spread > before.spread;
    assert.ok(up && down, id);
    assert.ok(GATES[id].gain && GATES[id].cost, id);
  }
});

test('barril na sua faixa mata; fora dela, não', () => {
  const hit = emptyRun();
  hit.entities.push(barrel({ z: 0.3, hp: 1e9 }));
  for (let i = 0; i < 30; i++) step(hit, 0);
  assert.equal(hit.over?.cause, 'barril');
  const safe = emptyRun();
  safe.player.x = safe.player.target = -0.66;
  safe.entities.push(barrel({ x: 0.66, z: 0.3, hp: 1e9 }));
  for (let i = 0; i < 30; i++) step(safe, -0.66);
  assert.equal(safe.over, null);
});

test('barril com prêmio sobe uma arma e nunca passa da última', () => {
  const s = emptyRun();
  for (let n = 1; n <= WEAPONS.length + 1; n++) {
    s.entities.push(barrel({ id: 1000 + n, prize: true }));
    for (let i = 0; i < 60; i++) step(s, 0);
    assert.equal(s.build.weapon, Math.min(n, WEAPONS.length - 1));
  }
});

test('tiro rápido não atravessa inimigo fino sem acertar', () => {
  for (let z = 5; z < 8; z += 0.13) {
    const s = emptyRun();
    s.entities.push({ id: 5, kind: 'enemy', x: 0, z, half: 0.07, hp: 1, maxHp: 1 });
    for (let i = 0; i < 40; i++) step(s, 0);
    assert.equal(s.entities.length, 0, `escapou em z=${z}`);
    assert.equal(s.over, null);
  }
});

test('cada par de portais aplica só um lado, uma vez', () => {
  const s = emptyRun();
  s.player.x = s.player.target = -0.5;
  s.entities.push({ id: 6, kind: 'gate', z: 1, left: 'dano', right: 'tiros' });
  for (let i = 0; i < 60; i++) step(s, -0.5);
  assert.deepEqual(s.taken, ['dano']);
  assert.equal(s.build.shots, 1);
});

test('toda fileira tem saída, mesmo para o personagem mais fraco', () => {
  for (const seed of SEEDS) {
    const s = createRun(seed);
    s.player.immortal = true; // atravessa tudo sem nunca melhorar
    let last = 0;
    while (!s.over && s.time < RULES.bossAt) {
      step(s, 0);
      s.build = startBuild();
      for (const e of s.entities.filter((x) => x.kind === 'barrel' && x.id > last)) {
        last = e.id;
        const row = s.entities.filter((x) => x.kind === 'barrel' && x.row === e.row);
        const quickest = Math.min(...row.map((b) => b.maxHp)) / power(s.build);
        assert.ok(quickest < s.build.range / RULES.scroll, `semente ${seed}, ${s.time.toFixed(1)}s: ${quickest.toFixed(1)}s`);
      }
    }
  }
});

test('depois do fim nada mais muda', () => {
  const s = emptyRun();
  s.entities.push(barrel({ z: 0.1, hp: 1e9 }));
  while (!s.over) step(s, 0);
  const frozen = JSON.stringify(s);
  step(s, 1);
  assert.equal(JSON.stringify(s), frozen);
});

test('portal oferecido nunca mente: ganho e custo valem por inteiro', () => {
  for (const seed of SEEDS) {
    const s = createRun(seed);
    s.player.immortal = true;
    const seen = new Set();
    while (!s.over && s.time < RULES.bossAt) {
      step(s, seed % 2 ? -0.5 : 0.5);
      for (const e of s.entities.filter((x) => x.kind === 'gate' && !x.done && x.z < 1 && !seen.has(x.id))) {
        seen.add(e.id);
        assert.notEqual(e.left, e.right);
        for (const id of [e.left, e.right]) {
          const after = applyGate(s.build, id);
          for (const axis of ['dmg', 'rate', 'shots', 'range', 'move']) {
            const real = after[axis] / s.build[axis];
            assert.ok(Math.abs(real - (GATES[id][axis] ?? 1)) < 1e-9, `${id}: ${axis} mudou ${real}`);
          }
          assert.ok(after.range >= 12 && after.move >= 0.9, `${id} deixa a partida injogável`);
        }
      }
    }
  }
});

test('os efeitos dos portais aparecem no jogo, não só na ficha', () => {
  const withBuild = (b) => Object.assign(emptyRun(), { build: { ...startBuild(), ...b } });
  const slow = withBuild({ move: 1 }), fast = withBuild({ move: 2 });
  for (let i = 0; i < 15; i++) { step(slow, 0.9); step(fast, 0.9); }
  assert.ok(fast.player.x > slow.player.x * 1.8, 'agilidade');

  const farthest = (range) => { const s = withBuild({ range }); let z = 0; for (let i = 0; i < 90; i++) { step(s, 0); z = Math.max(z, ...s.bullets.map((b) => b.z)); } return z; };
  assert.ok(farthest(14) < 14 && farthest(28) > 25, 'alcance');

  const widest = (spread) => { const s = withBuild({ shots: 3, spread }); let x = 0; for (let i = 0; i < 90; i++) { step(s, 0); x = Math.max(x, ...s.bullets.map((b) => Math.abs(b.x))); } return x; };
  assert.ok(widest(0.45) > widest(0) + 0.15, 'mira espalhada');

  const killed = (pierce) => {
    const s = withBuild({ pierce, dmg: 100 });
    for (let i = 0; i < 3; i++) s.entities.push({ id: 50 + i, kind: 'enemy', x: 0, z: 14 + i, half: 0.07, hp: 1, maxHp: 1 });
    while (s.entities.length === 3) step(s, 0);
    for (let i = 0; i < 4; i++) step(s, 0);
    return 3 - s.entities.length;
  };
  assert.equal(killed(0), 1, 'sem atravessar');
  assert.equal(killed(2), 3, 'atravessa');
});

test('mesma semente é a mesma pista, jogando diferente', () => {
  const track = (x, weapon) => {
    const s = createRun(4);
    s.player.immortal = true;
    s.build.weapon = weapon;
    const seen = new Map();
    while (s.time < 40) {
      step(s, x);
      for (const e of s.entities) if (e.kind === 'enemy' && !seen.has(e.id)) seen.set(e.id, e.z.toFixed(2));
    }
    return [...seen.values()];
  };
  assert.deepEqual(track(-0.5, 0), track(0.5, 3));
});
