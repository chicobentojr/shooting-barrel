// PROTÓTIPO descartável. Usa a posição física da tecla (code): funciona com Caps Lock e outros teclados.
const SIDE = { KeyA: -1, ArrowLeft: -1, KeyD: 1, ArrowRight: 1, KeyW: 0, KeyS: 0 };

export const isGameKey = (e) => e.code in SIDE && !e.ctrlKey && !e.metaKey && !e.altKey;

export const direction = (held) => Math.sign([...held].reduce((sum, code) => sum + SIDE[code], 0));
