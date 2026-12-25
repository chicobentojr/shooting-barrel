// PROTÓTIPO descartável. Regras da partida, sem tela: mesma semente + mesmos comandos = mesmo resultado.
// Pista: x vai de -1 a 1; z é a distância à frente do personagem, que fica sempre em z = 0.
export const RULES = {
  dt: 1 / 60,
  scroll: 8, // velocidade da pista, em z por segundo
  spawnZ: 36,
  bulletSpeed: 45,
  bossAt: 62,
  maxShots: 24, // acima disso, tiro extra vira dano (mesmo poder, menos objetos na tela)
  maxRate: 18,
};

export const WEAPONS = [
  { name: 'Estalinho', dmg: 1, rate: 5, shots: 1, spread: 0 },
  { name: 'Pipoqueira', dmg: 1, rate: 13, shots: 1, spread: 0.05 },
  { name: 'Dupla Sertaneja', dmg: 2, rate: 16, shots: 2, spread: 0.1 },
  { name: 'Fim do Mundo', dmg: 6, rate: 14, shots: 5, spread: 0.2 },
];

export const GATES = {
  tiros: { gain: '×2 tiros', cost: '−35% agilidade', shots: 2, move: 0.65 },
  dano: { gain: '×3 dano', cost: '½ cadência', dmg: 3, rate: 0.5 },
  cadencia: { gain: '×2 cadência', cost: '−30% alcance', rate: 2, range: 0.7 },
  leque: { gain: '×3 tiros', cost: 'mira espalhada', shots: 3, addSpread: 0.6 },
  atravessa: { gain: 'fura +3 alvos', cost: '−10% dano', addPierce: 3, dmg: 0.9 },
  agilidade: { gain: '×2 agilidade', cost: '−10% dano', move: 2, dmg: 0.9 },
};

export const startBuild = () => ({ weapon: 0, dmg: 1, rate: 1, shots: 1, range: 28, move: 2.4, pierce: 0, spread: 0 });

export function applyGate(b, id) {
  const g = GATES[id];
  return {
    ...b,
    dmg: b.dmg * (g.dmg ?? 1),
    rate: b.rate * (g.rate ?? 1),
    shots: b.shots * (g.shots ?? 1),
    range: b.range * (g.range ?? 1),
    move: b.move * (g.move ?? 1),
    pierce: b.pierce + (g.addPierce ?? 0),
    spread: b.spread + (g.addSpread ?? 0),
  };
}

// Um portal só é oferecido se o ganho e o custo impressos valerem por inteiro.
function honest(b, id) {
  const after = applyGate(b, id);
  return after.range >= 12 && after.move >= 0.9 && after.move <= 6;
}

// Dano por segundo se todos os tiros acertarem.
export function power(b) {
  const w = WEAPONS[b.weapon];
  return w.dmg * b.dmg * w.rate * b.rate * w.shots * b.shots;
}

const CHEAP = 0.65; // chance de o dourado caber na janela de tiro
const LANES = [-0.66, 0, 0.66];
// Ordem fixa da pista; a semente só muda faixas, prêmios e portais.
const COURSE = ['row', 'gate', 'swarm', 'prize', 'gate', 'prize', 'swarm', 'prize', 'gate', 'prize', 'swarm', 'gate', 'prize', 'swarm', 'gate', 'prize'];

// Dois sorteios separados: o dos tiros não pode mudar a pista.
function random(s, stream = 'rng') {
  const v = (s[stream] = (s[stream] + 0x6d2b79f5) | 0);
  let t = Math.imul(v ^ (v >>> 15), 1 | v);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

export function createRun(seed) {
  const gap = (RULES.bossAt - 5) / (COURSE.length - 1);
  return {
    seed, rng: seed | 0, aim: ~seed, time: 0, nextId: 1, cooldown: 0, minions: 0, strays: 28,
    build: startBuild(),
    player: { x: 0, target: 0, immortal: false },
    entities: [], bullets: [], taken: [],
    events: COURSE.map((type, i) => ({ t: i * gap, type })),
    bossAt: RULES.bossAt,
    fx: [], // o que aconteceu neste passo, para a tela desenhar
    over: null,
  };
}

// Vida dos alvos: média geométrica ponderada entre o poder esperado e o seu.
// Ficar mais forte ajuda sempre, mas não anula a ameaça.
const FOLLOW = 0.65; // quanto a vida dos alvos acompanha o seu poder (0 = nada, 1 = tudo)
function hpFor(s, seconds) {
  const expected = 5 * Math.exp(0.08 * s.time);
  const mixed = expected ** (1 - FOLLOW) * power(s.build) ** FOLLOW;
  return seconds * mixed * (1 + 0.5 * (s.time / RULES.bossAt));
}

function add(s, e) {
  s.entities.push({ id: s.nextId++, maxHp: e.hp, ...e });
}

function spawnSwarm(s, count, z, seconds) {
  const hp = Math.max(1, Math.round(hpFor(s, seconds) / count));
  const center = random(s) * 1.2 - 0.6;
  for (let i = 0; i < count; i++) {
    const x = Math.max(-0.93, Math.min(0.93, center + (random(s) - 0.5) * 0.9));
    add(s, { kind: 'enemy', x, z: z + random(s) * 6, half: 0.07, hp });
  }
}

function spawn(s, type) {
  const z = s.time === 0 ? 30 : RULES.spawnZ;
  if (type === 'gate') {
    const ids = Object.keys(GATES);
    for (let i = ids.length - 1; i > 0; i--) {
      const j = Math.floor(random(s) * (i + 1));
      [ids[i], ids[j]] = [ids[j], ids[i]];
    }
    const [left, right] = ids.filter((id) => honest(s.build, id));
    add(s, { kind: 'gate', x: 0, z, left, right });
  } else if (type === 'swarm') {
    spawnSwarm(s, 3 + Math.floor(s.time / 2.8), z, 0.6);
  } else {
    // O dourado às vezes custa pouco e às vezes é uma armadilha: vale ler o número.
    const cost = random(s) < CHEAP ? 1.1 + random(s) * 0.8 : 3 + random(s) * 1.2;
    const order = [0.8, 3.8, type === 'prize' ? cost : 2.2];
    for (let i = 2; i > 0; i--) {
      const j = Math.floor(random(s) * (i + 1));
      [order[i], order[j]] = [order[j], order[i]];
    }
    // O barril mais duro nasce na sua frente: ficar parado não pode ser estratégia.
    const here = LANES.findIndex((x) => Math.abs(x - s.player.x) <= 0.33);
    const hard = order.indexOf(3.8);
    [order[here], order[hard]] = [order[hard], order[here]];
    const window = s.build.range / RULES.scroll;
    const row = s.nextId;
    LANES.forEach((x, i) => {
      let hp = hpFor(s, order[i]);
      // Saída garantida: o barril mais fraco sempre cabe na janela de tiro.
      if (order[i] === 0.8) hp = Math.min(hp, power(s.build) * window * 0.6);
      add(s, { kind: 'barrel', row, x, z, half: 0.33, hp: Math.max(1, Math.round(hp)), prize: type === 'prize' && order[i] === cost });
    });
  }
}

function fire(s) {
  const b = s.build;
  const w = WEAPONS[b.weapon];
  const rate = Math.min(RULES.maxRate, w.rate * b.rate);
  s.cooldown -= RULES.dt;
  if (s.cooldown > 0) return;
  s.cooldown += 1 / rate;
  const shots = Math.min(RULES.maxShots, w.shots * b.shots);
  const dmg = power(b) / (shots * rate);
  const width = Math.min(0.24, 0.02 * shots);
  const spread = w.spread + b.spread;
  for (let i = 0; i < shots; i++) {
    const u = shots === 1 ? 0 : (i / (shots - 1)) * 2 - 1;
    const jitter = random(s, 'aim') - 0.5;
    // Tiros da mesma rajada saem escalonados: vira um jorro, não um bloco.
    const delay = shots > 2 ? (random(s, 'aim') * RULES.bulletSpeed) / rate : 0;
    s.bullets.push({ x: s.player.x + u * width, z: 0.5 - delay, vx: (u + jitter * 0.4) * spread, dmg, pierce: b.pierce, hits: [] });
  }
}

function kill(s, e) {
  s.fx.push({ type: 'break', kind: e.kind, x: e.x, z: e.z, prize: e.prize });
  if (e.prize && s.build.weapon < WEAPONS.length - 1) {
    s.build = { ...s.build, weapon: s.build.weapon + 1 };
    s.fx.push({ type: 'weapon', name: WEAPONS[s.build.weapon].name + '!' });
  } else if (e.prize) {
    s.build = { ...s.build, dmg: s.build.dmg * 1.5 }; // já tem a última arma
    s.fx.push({ type: 'weapon', name: '+50% dano!' });
  }
  if (e.kind === 'boss') s.over = { won: true, cause: 'vitória' };
}

function moveBullets(s) {
  const targets = s.entities.filter((e) => e.kind !== 'gate').sort((a, b) => a.z - b.z);
  s.bullets = s.bullets.filter((b) => {
    const from = b.z;
    b.z += RULES.bulletSpeed * RULES.dt;
    b.x += b.vx * RULES.dt;
    for (const e of targets) {
      if (e.z > b.z) break;
      // Alvos já andaram neste passo: a folga de 0.4 cobre os dois movimentos.
      if (e.hp <= 0 || e.z < from - 0.4 || Math.abs(e.x - b.x) > e.half + 0.01 || b.hits.includes(e.id)) continue;
      e.hp -= b.dmg;
      s.fx.push({ type: 'hit', id: e.id });
      if (e.hp <= 0) kill(s, e);
      if (b.pierce-- <= 0) return false;
      b.hits.push(e.id);
    }
    return b.z < s.build.range && Math.abs(b.x) < 1.2;
  });
  s.entities = s.entities.filter((e) => e.kind === 'gate' || e.hp > 0);
}

function moveEntities(s) {
  const p = s.player;
  for (const e of s.entities) {
    const speed = e.kind === 'boss' ? 3.2 : e.kind === 'enemy' ? RULES.scroll + 3 : RULES.scroll;
    e.z -= speed * RULES.dt;
    if (e.kind === 'enemy' && e.z > 0) e.x += Math.sign(p.x - e.x) * Math.min(Math.abs(p.x - e.x), 0.22 * RULES.dt);
    if (e.z > 0) continue;
    if (e.kind === 'gate') {
      if (e.done) continue;
      e.done = true;
      const id = p.x < 0 ? e.left : e.right;
      s.build = applyGate(s.build, id);
      s.taken.push(id);
      s.fx.push({ type: 'gate', id });
    } else if (!p.immortal && e.z > -0.7 && Math.abs(e.x - p.x) <= e.half + (e.kind === 'enemy' ? 0.05 : 0)) {
      s.over ??= { won: false, cause: { barrel: 'barril', enemy: 'enxame', boss: 'chefe' }[e.kind] };
    }
  }
  s.entities = s.entities.filter((e) => e.z > -2);
}

export function step(s, targetX) {
  if (s.over) return s;
  s.fx = [];
  const p = s.player;
  p.target = Math.max(-0.95, Math.min(0.95, targetX));
  const reach = s.build.move * RULES.dt;
  p.x += Math.max(-reach, Math.min(reach, p.target - p.x));

  while (s.events.length && s.events[0].t <= s.time) spawn(s, s.events.shift().type);
  if (s.time >= s.bossAt) {
    s.bossAt = Infinity;
    add(s, { kind: 'boss', x: 0, z: 34, half: 1, hp: Math.round(hpFor(s, 7.5)) });
    s.minions = s.time + 1.5;
  }
  // Inimigos avulsos e fracos: sempre há algo para atirar entre um evento e outro.
  if (s.time >= s.strays && s.bossAt < Infinity) {
    s.strays = s.time + 1.4;
    spawnSwarm(s, 1 + Math.floor((s.time - 28) / 9), RULES.spawnZ, 0.08);
  }
  const boss = s.entities.find((e) => e.kind === 'boss');
  if (boss && s.time >= s.minions && boss.z > 8) {
    s.minions = s.time + 2;
    spawnSwarm(s, 6, boss.z - 7, 0.35);
  }

  moveEntities(s);
  if (!s.over) {
    fire(s);
    moveBullets(s);
  }
  s.time += RULES.dt;
  return s;
}
