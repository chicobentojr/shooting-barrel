// PROTÓTIPO descartável. Tela e controles; as regras ficam em sim.js.
import { createRun, step, power, startBuild, GATES, WEAPONS, RULES } from './sim.js';
import { isGameKey, direction } from './keys.js';
import { next } from './modes.js';

const $ = (id) => document.getElementById(id);
const canvas = $('game');
const g = canvas.getContext('2d');
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const query = new URLSearchParams(location.search);
const BULLET = ['#fff6c9', '#ffe14d', '#ff9d2e', '#ff4fd8'];
const TOTAL = RULES.bossAt + 10;
const WHY = {
  barril: 'Um barril chegou inteiro na sua faixa. Os dourados dão arma nova, mas só vale atirar se der tempo de zerar o número.',
  enxame: 'Um inimigo encostou em você. Aponte para o grupo antes que ele chegue.',
  chefe: 'O Barrilzão chegou antes de quebrar. Pegue mais armas nos barris dourados.',
};

let W, H, road, horizon, ground, cx;
let run, mode = 'ready', target = 0, last = 0, debt = 0;
let shake = 0, bits = [], notes = [], flash = new Map();
let played = 0, best = 0;
const keys = new Set();
let finger = null, lastX = 0;

function resize() {
  const dpr = Math.min(2, devicePixelRatio || 1);
  W = innerWidth; H = innerHeight;
  canvas.width = W * dpr; canvas.height = H * dpr;
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  road = Math.min(W * 0.45, H * 0.3);
  cx = W / 2; horizon = H * 0.13; ground = H * 0.8;
}

const depth = (z) => 1 / (1 + Math.max(-2, z) / 9);
const at = (x, z) => { const s = depth(z); return { x: cx + x * road * s, y: horizon + (ground - horizon) * s, s: s * road }; };
const short = (n) => {
  n = Math.ceil(n);
  if (n < 1000) return String(n);
  const [v, unit] = n < 999500 ? [n / 1000, ' mil'] : [n / 1e6, ' mi'];
  return (v < 10 ? v.toFixed(1).replace('.0', '').replace('.', ',') : Math.round(v)) + unit;
};

function text(t, x, y, size, color = '#fff', maxWidth = Infinity) {
  g.font = `800 ${size}px system-ui, sans-serif`;
  const wide = g.measureText(t).width;
  if (wide > maxWidth) g.font = `800 ${size * maxWidth / wide}px system-ui, sans-serif`;
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.lineWidth = Math.max(2, size / 6); g.lineJoin = 'round';
  g.strokeStyle = '#14263a'; g.strokeText(t, x, y);
  g.fillStyle = color; g.fillText(t, x, y);
}

function box(x, y, w, h, r, color) {
  g.fillStyle = color; g.beginPath(); g.roundRect(x, y, w, h, r); g.fill();
}

function start() {
  run = createRun(Number(query.get('seed')) || Math.floor(Math.random() * 1e9));
  step(run, 0); // a primeira fileira já aparece antes do primeiro toque
  target = 0; debt = 0; bits = []; notes = []; flash.clear(); shake = 0;
  $('end').hidden = true;
}

// Única porta para trocar de tela: devolve se a ação valeu.
function go(action) {
  const before = mode;
  mode = next(mode, action);
  if (mode === before) return false;
  if (action === 'restart') {
    if (before === 'paused') record('reiniciou'); // conta: a pessoa quis jogar de novo
    start();
  }
  last = performance.now(); debt = 0;
  keys.clear(); finger = null;
  $('intro').hidden = $('hint').hidden = mode !== 'ready';
  $('pause').hidden = mode !== 'playing';
  $('menu').hidden = mode !== 'paused';
  if (mode === 'paused') $('resume').focus({ preventScroll: true });
  return true;
}

// Evidência do teste com 5 pessoas: quantas partidas cada uma joga sem ninguém pedir.
function record(cause) {
  played++;
  const progress = run.over?.won ? 100 : Math.min(99, Math.floor((run.time / TOTAL) * 100));
  best = Math.max(best, progress);
  console.info('partida', JSON.stringify({ n: played, seed: run.seed, cause, time: +run.time.toFixed(1), progress, gates: run.taken, weapon: WEAPONS[run.build.weapon].name }));
  return progress;
}

function finish() {
  go('end');
  const progress = record(run.over.cause);
  const ratio = short(power(run.build) / power(startBuild()));
  setTimeout(() => {
    $('title').textContent = run.over.won ? 'Você venceu!' : `Você foi até ${progress}%`;
    $('why').textContent = run.over.won ? 'O Barrilzão virou lenha.' : WHY[run.over.cause];
    $('stat').textContent = `${ratio}× mais forte que no início`;
    $('count').textContent = `Partida ${played} · recorde ${best}%`;
    $('end').hidden = false;
    $('again').focus({ preventScroll: true });
  }, 650);
}

function burst(x, z, color, n) {
  const p = at(x, z);
  if (calm.matches) n = Math.ceil(n / 4);
  for (let i = 0; i < n && bits.length < 220; i++) {
    const a = Math.random() * 6.28, v = (0.3 + Math.random()) * p.s * 1.6;
    bits.push({ x: p.x, y: p.y - p.s * 0.25, vx: Math.cos(a) * v, vy: Math.sin(a) * v - p.s, size: p.s * 0.07, life: 0.6, color });
  }
}

function react(fx) {
  for (const f of fx) {
    if (f.type === 'hit') flash.set(f.id, 0.07);
    if (f.type === 'break') {
      const big = f.kind !== 'enemy';
      burst(f.x, f.z, f.prize ? '#ffd23f' : big ? '#d9422e' : '#7a4fd0', big ? 26 : 6);
      if (big) shake = Math.max(shake, f.kind === 'boss' ? 22 : 7);
    }
    if (f.type === 'weapon') notes.push({ t: f.name, color: '#ffd23f', life: 1.3 });
    if (f.type === 'gate') notes.push({ t: GATES[f.id].gain, color: '#8ff0ff', life: 1.1 });
  }
}

function gun(x, y, s) {
  g.fillStyle = '#14263a';
  g.fillRect(x - s * 0.5, y - s * 0.16, s, s * 0.22);
  g.fillRect(x - s * 0.36, y, s * 0.18, s * 0.32);
  g.fillRect(x - s * 0.02, y, s * 0.12, s * 0.2);
}

function drawBarrel(e) {
  const p = at(e.x, e.z), boss = e.kind === 'boss';
  const w = p.s * (boss ? 1.5 : 0.56), h = p.s * (boss ? 1.5 : 0.66), x = p.x - w / 2, y = p.y - h;
  const lit = flash.has(e.id);
  g.fillStyle = '#0003'; g.beginPath(); g.ellipse(p.x, p.y, w * 0.6, w * 0.16, 0, 0, 7); g.fill();
  box(x, y, w, h, w * 0.16, lit ? '#fff' : e.prize ? '#f0a500' : boss ? '#7d1f2b' : '#d9422e');
  g.fillStyle = e.prize ? '#a86a00' : '#7f2015';
  g.fillRect(x, y + h * 0.2, w, h * 0.07); g.fillRect(x, y + h * 0.75, w, h * 0.07);
  g.fillStyle = e.prize ? '#ffd23f' : boss ? '#a83040' : '#f2705c';
  g.beginPath(); g.ellipse(p.x, y + h * 0.05, w * 0.46, h * 0.07, 0, 0, 7); g.fill();
  if (boss) {
    g.fillStyle = '#ffd23f';
    for (const d of [-1, 1]) { g.beginPath(); g.moveTo(p.x + d * w * 0.34, y + h * 0.29); g.lineTo(p.x + d * w * 0.08, y + h * 0.4); g.lineTo(p.x + d * w * 0.3, y + h * 0.43); g.fill(); }
  }
  if (e.prize) { box(p.x - w * 0.42, y - h * 0.5, w * 0.84, h * 0.4, w * 0.1, '#ffd23f'); gun(p.x, y - h * 0.32, w * 0.62); }
  text(short(e.hp), p.x, y + h * (boss ? 0.6 : 0.5), Math.max(13, w * (boss ? 0.24 : 0.46)), '#fff', Math.max(30, w * 0.95));
}

function drawEnemy(e) {
  const p = at(e.x, e.z), r = Math.max(5, p.s * 0.085), hop = Math.abs(Math.sin(run.time * 11 + e.id)) * r * 0.5;
  g.fillStyle = '#0003'; g.beginPath(); g.ellipse(p.x, p.y, r * 1.1, r * 0.4, 0, 0, 7); g.fill();
  box(p.x - r - 2, p.y - r * 2.7 - hop - 2, r * 2 + 4, r * 2.4 + 4, r * 0.8, '#14263a');
  box(p.x - r, p.y - r * 2.7 - hop, r * 2, r * 2.4, r * 0.7, flash.has(e.id) ? '#fff' : '#7a4fd0');
  g.fillStyle = '#cdf56a';
  g.beginPath(); g.arc(p.x - r * 0.4, p.y - r * 2 - hop, r * 0.28, 0, 7); g.arc(p.x + r * 0.4, p.y - r * 2 - hop, r * 0.28, 0, 7); g.fill();
}

function drawGate(e) {
  if (e.done) return;
  for (const [side, id] of [[-1, e.left], [1, e.right]]) {
    const p = at(side * 0.5, e.z), w = p.s * 0.94, h = p.s * 0.5;
    box(p.x - w / 2, p.y - h, w, h, 4, side < 0 ? '#0a7fb8d8' : '#e06a00d8');
    g.fillStyle = '#fff'; g.fillRect(p.x - w / 2, p.y - h, w * 0.04, h); g.fillRect(p.x + w * 0.46, p.y - h, w * 0.04, h);
    text(GATES[id].gain, p.x, p.y - h * 0.62, Math.max(11, w * 0.18), '#fff', w * 0.86);
    if (p.s > road * 0.3) text(GATES[id].cost, p.x, p.y - h * 0.25, w * 0.12, '#ffe3df', w * 0.86);
  }
}

function drawPlayer() {
  const p = at(run.player.x, 0), u = p.s * 0.1, bob = mode === 'playing' ? Math.sin(run.time * 14) : 0;
  const tier = run.build.weapon;
  g.fillStyle = '#0004'; g.beginPath(); g.ellipse(p.x, p.y, u * 1.5, u * 0.5, 0, 0, 7); g.fill();
  if (tier) { g.strokeStyle = BULLET[tier]; g.lineWidth = tier * 1.5; g.beginPath(); g.ellipse(p.x, p.y, u * (1.6 + tier * 0.25), u * (0.6 + tier * 0.1), 0, 0, 7); g.stroke(); }
  box(p.x - u * 0.7, p.y - u * 1.2 + bob * u * 0.25, u * 0.55, u * 1.2, u * 0.2, '#14263a');
  box(p.x + u * 0.15, p.y - u * 1.2 - bob * u * 0.25, u * 0.55, u * 1.2, u * 0.2, '#14263a');
  box(p.x - u * 0.9, p.y - u * 2.9, u * 1.8, u * 1.9, u * 0.5, '#1c62c9');
  g.fillStyle = '#5b3420'; g.beginPath(); g.arc(p.x, p.y - u * 3.5, u * 0.75, 0, 7); g.fill();
  const barrels = 1 + tier, gw = u * (0.4 + tier * 0.08), len = u * (1.5 + tier * 0.4);
  for (let i = 0; i < barrels; i++) box(p.x + (i - (barrels - 1) / 2) * gw * 1.15 - gw / 2, p.y - u * 2.6 - len, gw, len, gw * 0.3, tier ? BULLET[tier] : '#39465a');
}

function drawBullets() {
  const tier = run.build.weapon;
  for (const [width, color] of [[4 + tier * 1.5, BULLET[tier]], [2, '#fff']]) {
    g.strokeStyle = color; g.lineCap = 'round'; g.lineWidth = width; g.beginPath();
    for (const b of run.bullets) {
      if (b.z < 0.5) continue;
      const a = at(b.x, b.z), c = at(b.x + b.vx * 0.03, b.z + 1.3);
      g.moveTo(a.x, a.y - a.s * 0.3); g.lineTo(c.x, c.y - c.s * 0.3);
    }
    g.stroke();
  }
}

function drawWorld() {
  g.fillStyle = '#2f8fc4'; g.fillRect(-30, -30, W + 60, H + 60);
  g.fillStyle = '#e8f4f7'; g.fillRect(-30, horizon, W + 60, H);
  const far = at(0, 60), near = at(0, -2);
  g.fillStyle = '#b98b62'; g.beginPath();
  g.moveTo(cx - far.s * 1.05, far.y); g.lineTo(cx + far.s * 1.05, far.y);
  g.lineTo(cx + near.s * 1.05, near.y); g.lineTo(cx - near.s * 1.05, near.y); g.fill();
  g.fillRect(cx - near.s * 1.05, near.y - 1, near.s * 2.1, H);
  const offset = (run.time * RULES.scroll) % 6;
  for (let z = 60 - offset; z > -2; z -= 6) {
    const a = at(0, z), b = at(0, z + 2);
    g.fillStyle = '#a77a53';
    for (const x of [-0.33, 0.33]) { g.beginPath(); g.moveTo(cx + x * a.s, a.y); g.lineTo(cx + x * b.s, b.y); g.lineTo(cx + x * b.s + b.s * 0.025, b.y); g.lineTo(cx + x * a.s + a.s * 0.025, a.y); g.fill(); }
    for (const side of [-1, 1]) { // pinheiros na beira
      const p = at(side * 1.32, z), t = p.s * 0.3;
      g.fillStyle = '#1f6f6b'; g.beginPath(); g.moveTo(p.x, p.y - t * 2.4); g.lineTo(p.x + t * 0.7, p.y); g.lineTo(p.x - t * 0.7, p.y); g.fill();
      g.fillStyle = '#fff'; g.beginPath(); g.moveTo(p.x, p.y - t * 2.4); g.lineTo(p.x + t * 0.3, p.y - t * 1.4); g.lineTo(p.x - t * 0.3, p.y - t * 1.4); g.fill();
    }
  }
}

function drawHud() {
  const top = 12, w = Math.min(W - 24, 420), x = cx - w / 2;
  const bar = Math.min(w, W - 64 - x); // o botão de pausa fica no canto direito
  box(x, top, bar, 10, 5, '#14263a');
  box(x, top, Math.max(10, bar * Math.min(1, run.time / TOTAL)), 10, 5, '#ffd23f');
  text(WEAPONS[run.build.weapon].name, x + bar * 0.27, top + 30, 17, '#fff', bar * 0.48);
  text(`força ×${short(power(run.build) / power(startBuild()))}`, x + bar * 0.77, top + 30, 17, '#ffd23f', bar * 0.44);
  // O portal também aparece aqui, grande, para dar tempo de ler.
  const next = run.entities.filter((e) => e.z > 0 && e.kind !== 'enemy').sort((a, b) => a.z - b.z)[0];
  if (next?.kind === 'gate') {
    const cw = w / 2 - 4, y = top + 48;
    [[next.left, x, '#0a7fb8'], [next.right, x + cw + 8, '#e06a00']].forEach(([id, left, color], i) => {
      const chosen = (run.player.x < 0 ? 0 : 1) === i;
      box(left, y, cw, 62, 10, color);
      if (chosen) { g.strokeStyle = '#fff'; g.lineWidth = 4; g.beginPath(); g.roundRect(left, y, cw, 62, 10); g.stroke(); }
      text(GATES[id].gain, left + cw / 2, y + 22, 23, '#fff', cw - 14);
      text(GATES[id].cost, left + cw / 2, y + 46, 16, '#ffe9a8', cw - 14);
    });
  }
}

function draw(dt) {
  g.save();
  if (shake > 0.3 && !calm.matches) g.translate((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake);
  shake *= Math.exp(-9 * dt);
  drawWorld();
  drawBullets(); // atrás dos alvos: o inimigo e o número têm de continuar visíveis
  const order = [...run.entities].sort((a, b) => b.z - a.z);
  for (const e of order) if (e.z >= 0) ({ gate: drawGate, enemy: drawEnemy, barrel: drawBarrel, boss: drawBarrel })[e.kind](e);
  drawPlayer();
  for (const e of order) if (e.z < 0) ({ gate: drawGate, enemy: drawEnemy, barrel: drawBarrel, boss: drawBarrel })[e.kind](e);
  bits = bits.filter((b) => (b.life -= dt) > 0);
  for (const b of bits) {
    b.x += b.vx * dt; b.y += b.vy * dt; b.vy += 900 * dt;
    g.fillStyle = b.color; g.fillRect(b.x, b.y, b.size, b.size);
  }
  notes = notes.filter((n) => (n.life -= dt) > 0);
  notes.forEach((n, i) => text(n.t, cx, ground - road * 0.75 - i * 40, 34, n.color, W - 30));
  g.restore();
  drawHud();
}

function frame(now) {
  const dt = Math.min(0.1, (now - last) / 1000 || 0);
  last = now;
  if (mode === 'playing') {
    if (keys.size) target = Math.max(-0.95, Math.min(0.95, target + direction(keys) * dt * 2.6));
    debt += dt;
    while (debt >= RULES.dt && !run.over) { step(run, target); react(run.fx); debt -= RULES.dt; }
    if (run.over) { shake = Math.max(shake, 16); if (!run.over.won) burst(run.player.x, 0, '#1c62c9', 24); finish(); }
  }
  for (const [id, t] of flash) t - dt > 0 ? flash.set(id, t - dt) : flash.delete(id);
  draw(dt);
  requestAnimationFrame(frame);
}

canvas.addEventListener('pointerdown', (e) => {
  if (finger !== null) return;
  go('move');
  if (mode !== 'playing') return;
  finger = e.pointerId; lastX = e.clientX;
  canvas.setPointerCapture(finger);
});
canvas.addEventListener('pointermove', (e) => {
  if (e.pointerId !== finger || mode !== 'playing') return;
  target = Math.max(-0.95, Math.min(0.95, target + ((e.clientX - lastX) / road) * 1.25));
  lastX = e.clientX;
});
for (const type of ['pointerup', 'pointercancel']) canvas.addEventListener(type, (e) => { if (e.pointerId === finger) finger = null; });
addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && !e.repeat) go('esc');
  if (!isGameKey(e)) return;
  go('move');
  if (mode === 'playing') keys.add(e.code);
});
addEventListener('keyup', (e) => keys.delete(e.code));
addEventListener('blur', () => keys.clear());
document.addEventListener('visibilitychange', () => { if (document.hidden) go('pause'); });
addEventListener('resize', resize);
$('pause').addEventListener('click', () => go('pause'));
$('resume').addEventListener('click', () => go('resume'));
for (const id of ['restart', 'again']) $(id).addEventListener('click', () => go('restart'));

if (matchMedia('(hover: hover) and (pointer: fine)').matches) $('hint').firstElementChild.textContent = 'Arraste ou use A e D';
resize();
start();
if (query.has('debug')) window.partida = { get run() { return run; }, get mode() { return mode; }, set target(v) { target = v; }, bots: () => import('./bots.js') };
requestAnimationFrame(frame);
