// PROTÓTIPO descartável. Em que tela a partida está e o que cada ação faz nela.
const MOVES = {
  ready: { move: 'playing' },
  playing: { esc: 'paused', pause: 'paused', end: 'over' },
  paused: { esc: 'playing', resume: 'playing', restart: 'playing' },
  over: { restart: 'playing' },
};

export const next = (mode, action) => MOVES[mode][action] ?? mode;
