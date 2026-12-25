// Cada teste nasceu de um jeito de a partida falhar, listado antes do código.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRun, step, power, applyGate, startBuild, formation, GATES, WEAPONS, RULES } from './sim.js';
import { play, bots } from './bots.js';

const SEEDS = Array.from({ length: 60 }, (_, i) => i + 1);
const emptyRun = () => Object.assign(createRun(1), { events: [], bossAt: Infinity });
const barrel = (o) => ({ id: 999, kind: 'barrel', x: 0, z: 10, half: 0.33, hp: 1, maxHp: 1, prize: false, ...o });

test('mesma semente e mesmos comandos dão o mesmo resultado', () => {
  assert.deepEqual(play(7, bots.bom), play(7, bots.bom));
  assert.notDeepEqual(play(7, bots.bom), play(8, bots.bom));
});

test('todo portal tem um ganho e um custo reais', () => {
  const axes = ['dmg', 'rate', 'shots', 'range', 'move', 'pierce', 'squad'];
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
          for (const axis of ['dmg', 'rate', 'shots', 'range', 'move', 'squad']) {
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

// Grupo: falhas possíveis são não atirar mais, morrer de uma vez, perder gente duas vezes no mesmo barril ou não caber na faixa.
const withSquad = (squad, x = 0) => {
  const s = emptyRun();
  s.build.squad = squad;
  s.player.x = s.player.target = x;
  return s;
};

test('dobrar os jogadores dobra os tiros, sem mudar o dano de cada um', () => {
  const fired = (squad) => { const s = withSquad(squad); step(s, 0); return s.bullets; };
  assert.equal(fired(1).length, 1);
  assert.equal(fired(4).length, 4);
  assert.equal(fired(4)[0].dmg, fired(1)[0].dmg);
  assert.equal(new Set(fired(4).map((b) => b.x.toFixed(3))).size, 4, 'cada um atira do seu lugar');
});

test('inimigo leva um jogador e some; a partida só acaba no último', () => {
  const s = withSquad(2);
  const enemy = (id) => ({ id, kind: 'enemy', x: 0.07, z: 0.1, half: 0.07, hp: 1e9, maxHp: 1e9 });
  s.entities.push(enemy(1));
  for (let i = 0; i < 20; i++) step(s, 0);
  assert.equal(s.build.squad, 1);
  assert.equal(s.over, null);
  s.entities.push(enemy(2));
  for (let i = 0; i < 20; i++) step(s, 0);
  assert.equal(s.over?.cause, 'enxame');
});

test('barril de raspão leva só quem ele toca; de frente, leva todos', () => {
  const graze = withSquad(4);
  graze.entities.push(barrel({ x: 0.33, z: 0.1, hp: 1e9 }));
  for (let i = 0; i < 30; i++) step(graze, 0);
  assert.equal(graze.build.squad, 2);
  assert.equal(graze.over, null);
  const front = withSquad(8);
  front.entities.push(barrel({ z: 0.1, hp: 1e9 }));
  for (let i = 0; i < 30; i++) step(front, 0);
  assert.equal(front.over?.cause, 'barril');
});

test('o maior grupo cabe em uma faixa', () => {
  for (let n = 1; n <= RULES.maxSquad; n++) {
    const spots = formation(n);
    assert.equal(spots.length, n);
    assert.ok(spots.every((m) => Math.abs(m.x) < 0.3), `${n} jogadores`);
  }
});

// Níveis: falhas possíveis são não avançar, avançar duas vezes, sobrar inimigo da fase anterior ou a pista vir vazia.
const beatBoss = (s) => {
  s.entities = [{ id: 900, kind: 'boss', x: 0, z: 10, half: 1, hp: 1, maxHp: 1 }, { id: 901, kind: 'enemy', x: 0.9, z: 20, half: 0.07, hp: 1e9, maxHp: 1e9 }];
  for (let i = 0; i < 60; i++) step(s, 0);
};

test('matar o chefe leva ao próximo nível, com a força mantida e a pista limpa', () => {
  const s = createRun(1);
  s.events = []; s.bossAt = Infinity;
  Object.assign(s.build, { weapon: 2, dmg: 50, squad: 4, range: 14, move: 1, spread: 0.6 });
  const before = power(s.build);
  beatBoss(s);
  assert.equal(s.level, 2);
  assert.equal(s.over, null);
  assert.equal(s.entities.length, 0);
  assert.equal(power(s.build), before);
  const { range, move, spread } = startBuild();
  assert.deepEqual([s.build.range, s.build.move, s.build.spread], [range, move, spread], 'alcance, agilidade e mira se recuperam');
});

test('cada nível novo tem pista, portais e chefe próprios', () => {
  const s = createRun(1);
  s.player.immortal = true;
  for (let level = 1; level <= 4; level++) {
    const seen = new Set();
    let boss = false;
    for (let i = 0; i < 90 * 60 && !boss; i++) {
      step(s, 0);
      for (const e of s.entities) { seen.add(e.kind); boss ||= e.kind === 'boss'; }
    }
    assert.equal(s.level, level);
    assert.deepEqual([...seen].sort(), ['barrel', 'boss', 'enemy', 'gate']);
    beatBoss(s);
  }
});

test('todo nível oferece escolha entre portais variados, mesmo muito à frente', () => {
  const s = createRun(3);
  s.player.immortal = true;
  while (s.level < 6) {
    const offered = new Set();
    const level = s.level;
    while (s.level === level) {
      step(s, -0.5);
      for (const e of s.entities) if (e.kind === 'gate') { assert.ok(e.left && e.right); offered.add(e.left).add(e.right); }
      if (s.entities.some((e) => e.kind === 'boss')) beatBoss(s);
    }
    assert.ok(offered.size >= 4, `nível ${level}: ${[...offered]}`);
  }
});

test('encostar no chefe acaba a partida, com qualquer grupo e em qualquer ponto da pista', () => {
  for (const x of [-0.95, 0, 0.95]) for (const squad of [1, 2, 4, 8]) {
    const s = withSquad(squad, x);
    s.entities.push({ id: 7, kind: 'boss', x: 0, z: 0.1, half: 1, hp: 1e12, maxHp: 1e12 });
    for (let i = 0; i < 60; i++) step(s, x);
    assert.equal(s.over?.cause, 'chefe', `x=${x}, ${squad} jogadores`);
  }
});

test('a borda da pista não protege parte do grupo', () => {
  for (const side of [-1, 1]) for (const squad of [1, 2, 3, 4, 8]) {
    const s = withSquad(squad, side * 0.95);
    s.entities.push(barrel({ x: side * 0.66, z: 0.1, hp: 1e9 }));
    for (let i = 0; i < 30; i++) step(s, side * 0.95);
    assert.equal(s.over?.cause, 'barril', `${squad} jogadores no lado ${side}`);
  }
});

test('trocar cadência por dano nunca deixa a arma quase parada', () => {
  // Dentro do nível: quem já atira devagar não recebe a oferta de atirar mais devagar.
  for (const seed of SEEDS) {
    const s = createRun(seed);
    s.player.immortal = true;
    while (s.time < RULES.bossAt) {
      s.build = { ...startBuild(), rate: 0.5 };
      step(s, 0);
      for (const e of s.entities) if (e.kind === 'gate') assert.ok(e.left !== 'dano' && e.right !== 'dano', `semente ${seed}`);
    }
  }
  // Entre níveis: a cadência perdida volta, com a mesma força.
  const s = createRun(1);
  s.events = []; s.bossAt = Infinity;
  s.player.immortal = true;
  Object.assign(s.build, { rate: 0.25, dmg: 36, pierce: 9 }); // fura os capangas para chegar ao chefe
  const before = power(s.build);
  beatBoss(s);
  assert.equal(s.level, 2);
  assert.equal(s.build.rate, 1);
  assert.equal(power(s.build), before);
});
