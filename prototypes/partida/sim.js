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
  maxSquad: 8,
  rest: 2.5, // respiro entre um nível e outro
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
  jogadores: { gain: '×2 jogadores', cost: '−25% dano', squad: 2, dmg: 0.75 },
  agilidade: { gain: '×2 agilidade', cost: '−10% dano', move: 2, dmg: 0.9 },
};

export const startBuild = () => ({ weapon: 0, dmg: 1, rate: 1, shots: 1, range: 28, move: 2.4, pierce: 0, spread: 0, squad: 1 });

export function applyGate(b, id) {
  const g = GATES[id];
  return {
    ...b,
    dmg: b.dmg * (g.dmg ?? 1),
    rate: b.rate * (g.rate ?? 1),
    shots: b.shots * (g.shots ?? 1),
    range: b.range * (g.range ?? 1),
    move: b.move * (g.move ?? 1),
    squad: b.squad * (g.squad ?? 1),
    pierce: b.pierce + (g.addPierce ?? 0),
    spread: b.spread + (g.addSpread ?? 0),
  };
}

// Um portal só é oferecido se o ganho e o custo impressos valerem por inteiro.
function honest(b, id) {
  const after = applyGate(b, id);
  return after.range >= 12 && after.move >= 0.9 && after.move <= 6 && after.squad <= RULES.maxSquad
    && (after.rate >= b.rate || WEAPONS[b.weapon].rate * after.rate >= 2); // menos que 2 rajadas por segundo parece defeito
}

// Até onde o centro do grupo vai: quem está na ponta para no mesmo lugar em que um jogador sozinho pararia.
export const limit = (squad) => 0.95 - Math.max(...formation(squad).map((m) => m.x));

// Dano por segundo se todos os tiros acertarem.
export function power(b) {
  const w = WEAPONS[b.weapon];
  return w.dmg * b.dmg * w.rate * b.rate * w.shots * b.shots * b.squad;
}

// Lugar de cada jogador em volta do centro do grupo: fileiras de até 4, para caber em uma faixa.
export function formation(n) {
  return Array.from({ length: n }, (_, i) => {
    const row = Math.floor(i / 4);
    const inRow = Math.min(4, n - row * 4);
    return { x: (i % 4 - (inRow - 1) / 2) * 0.14, row };
  });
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

const course = () => COURSE.map((type, i) => ({ t: (i * (RULES.bossAt - 5)) / (COURSE.length - 1), type }));

// Tempo dentro do nível; negativo durante o respiro.
export const levelTime = (s) => s.time - s.levelStart;

// O chefe caiu: pista nova, mesma força. Alcance, agilidade e mira se recuperam,
// senão os custos acumulados deixariam poucos portais possíveis.
function nextLevel(s) {
  for (const e of s.entities) if (e.kind !== 'gate') s.fx.push({ type: 'break', kind: e.kind, x: e.x, z: e.z });
  const { range, move, spread } = startBuild();
  // A cadência perdida vira dano a menos por tiro: mesma força, sem a arma parar de vez.
  const rate = Math.max(1, s.build.rate);
  s.build = { ...s.build, range, move, spread, rate, dmg: (s.build.dmg * s.build.rate) / rate };
  s.level++;
  s.levelStart = s.time + RULES.rest;
  s.base = power(s.build);
  s.entities = []; s.bullets = [];
  s.events = course(); s.bossAt = RULES.bossAt; s.strays = 28;
  s.cleared = false;
  s.fx.push({ type: 'level', level: s.level });
}

export function createRun(seed) {
  return {
    seed, rng: seed | 0, aim: ~seed, time: 0,
    level: 1, levelStart: 0, base: 5, // base: poder de quem entra no nível, régua da vida dos alvos
    nextId: 1, cooldown: 0, minions: 0, strays: 28,
    build: startBuild(),
    player: { x: 0, target: 0, immortal: false },
    entities: [], bullets: [], taken: [],
    events: course(),
    bossAt: RULES.bossAt,
    fx: [], // o que aconteceu neste passo, para a tela desenhar
    over: null,
  };
}

// Vida dos alvos: média geométrica ponderada entre o poder esperado e o seu.
// Ficar mais forte ajuda sempre, mas não anula a ameaça.
const GROWTH = 0.04; // medido com robôs: cerca de 60% passam de cada nível
const FOLLOW = 0.65; // quanto a vida dos alvos acompanha o seu poder (0 = nada, 1 = tudo)
function hpFor(s, seconds) {
  const t = levelTime(s);
  // Do nível 2 em diante não há arma nova para ganhar, então a força cresce mais devagar.
  const expected = s.base * Math.exp((s.level === 1 ? 0.08 : GROWTH) * t);
  const mixed = expected ** (1 - FOLLOW) * power(s.build) ** FOLLOW;
  return seconds * mixed * (1 + 0.5 * (t / RULES.bossAt));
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
    spawnSwarm(s, 3 + Math.floor(levelTime(s) / 2.8), z, 0.6);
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
  // O teto de tiros é do grupo inteiro; o que passar dele vira dano.
  const shots = Math.min(Math.floor(RULES.maxShots / b.squad), w.shots * b.shots);
  const dmg = power(b) / (shots * b.squad * rate);
  const width = Math.min(0.24, 0.02 * shots);
  const spread = w.spread + b.spread;
  for (const member of formation(b.squad)) {
    for (let i = 0; i < shots; i++) {
      const u = shots === 1 ? 0 : (i / (shots - 1)) * 2 - 1;
      const jitter = random(s, 'aim') - 0.5;
      // Tiros da mesma rajada saem escalonados: vira um jorro, não um bloco.
      const delay = shots * b.squad > 2 ? (random(s, 'aim') * RULES.bulletSpeed) / rate : 0;
      s.bullets.push({ x: s.player.x + member.x + u * width, z: 0.5 - delay, vx: (u + jitter * 0.4) * spread, dmg, pierce: b.pierce, hits: [] });
    }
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
  if (e.kind === 'boss') s.cleared = true;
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

// Inimigo leva um jogador e some. Barril leva todos em que encosta e quebra. O chefe leva todos. A partida acaba no último.
function collide(s, e) {
  const reach = e.half + (e.kind === 'enemy' ? 0.05 : 0);
  const touched = formation(s.build.squad).filter((m) => Math.abs(e.x - s.player.x - m.x) <= reach).length;
  if (!touched) return;
  const lost = e.kind === 'boss' ? s.build.squad : e.kind === 'enemy' ? 1 : touched;
  const squad = s.build.squad - lost;
  if (squad <= 0) {
    s.over = { cause: { barrel: 'barril', enemy: 'enxame', boss: 'chefe' }[e.kind] };
    return;
  }
  s.build = { ...s.build, squad };
  e.hp = 0;
  s.fx.push({ type: 'lost', count: lost, kind: e.kind, x: e.x });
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
    } else if (!p.immortal && !s.over && e.z > -0.7) collide(s, e);
  }
  s.entities = s.entities.filter((e) => e.z > -2 && (e.kind === 'gate' || e.hp > 0));
}

export function step(s, targetX) {
  if (s.over) return s;
  s.fx = [];
  const p = s.player;
  const edge = limit(s.build.squad);
  p.target = Math.max(-edge, Math.min(edge, targetX));
  const reach = s.build.move * RULES.dt;
  p.x += Math.max(-reach, Math.min(reach, p.target - p.x));
  p.x = Math.max(-edge, Math.min(edge, p.x)); // o grupo pode ter crescido na borda

  const t = levelTime(s);
  while (s.events.length && s.events[0].t <= t) spawn(s, s.events.shift().type);
  if (t >= s.bossAt) {
    s.bossAt = Infinity;
    add(s, { kind: 'boss', x: 0, z: 34, half: 1, hp: Math.round(hpFor(s, 7.5)) });
    s.minions = s.time + 1.5;
  }
  // Inimigos avulsos e fracos: sempre há algo para atirar entre um evento e outro.
  if (t >= s.strays && s.bossAt < Infinity) {
    s.strays = t + 1.4;
    spawnSwarm(s, 1 + Math.floor((t - 28) / 9), RULES.spawnZ, 0.08);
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
    if (s.cleared) nextLevel(s);
  }
  s.time += RULES.dt;
  return s;
}
