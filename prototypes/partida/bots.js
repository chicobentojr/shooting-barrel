// Robôs jogadores: medem o equilíbrio da partida, não a diversão.
import { createRun, step, power, startBuild, RULES } from './sim.js';

const RANK = ['leque', 'tiros', 'cadencia', 'dano', 'agilidade', 'atravessa'];
const noise = (n) => { const v = Math.sin(n * 127.1) * 43758.5453; return v - Math.floor(v); };

// skill 1 decide bem e rápido; skill 0 escolhe no chute e demora.
// gold: 'avalia' só pega o dourado se der tempo; 'sempre' e 'nunca' ignoram o número.
export function player(skill, gold = 'avalia', rank = RANK) {
  return () => {
    const lanes = new Map();
    let target = 0;
    let tick = 0;
    return (s) => {
      if (tick++ % (skill ? 12 : 24)) return target;
      const near = s.entities.filter((e) => e.z > -0.7 && e.kind !== 'boss').sort((a, b) => a.z - b.z)[0];
      const error = (noise(s.seed * 31 + tick) - 0.5) * (skill ? 0.12 : 0.3);
      if (!near) return target;
      if (near.kind === 'enemy') target = near.x;
      else if (near.kind === 'gate') {
        const left = skill ? rank.indexOf(near.left) < rank.indexOf(near.right) : noise(near.id + s.seed) < 0.5;
        target = left ? -0.45 : 0.45;
      } else {
        if (!lanes.has(near.row)) {
          const row = s.entities.filter((e) => e.row === near.row).sort((a, b) => a.hp - b.hp);
          const time = Math.min(near.z, s.build.range) / RULES.scroll;
          const prize = gold !== 'nunca' && row.find((e) => e.prize && (gold === 'sempre' || e.hp / power(s.build) < time * 0.9));
          lanes.set(near.row, (skill ? prize || row[0] : row[Math.floor(noise(near.row + s.seed) * row.length)]).x);
        }
        target = lanes.get(near.row);
      }
      target += error;
      return target;
    };
  };
}

export const bots = { parado: () => () => 0, bom: player(1), distraido: player(0), ganancioso: player(1, 'sempre'), medroso: player(1, 'nunca') };

export function play(seed, makeBot) {
  const s = createRun(seed);
  const bot = makeBot();
  let maxBullets = 0;
  while (!s.over && s.time < 200) {
    step(s, bot(s));
    maxBullets = Math.max(maxBullets, s.bullets.length);
  }
  return { won: !!s.over?.won, cause: s.over?.cause, time: s.time, powerRatio: power(s.build) / power(startBuild()), maxBullets, taken: s.taken, weapon: s.build.weapon };
}
