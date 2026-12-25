// PROTÓTIPO descartável. Números curtos no estilo dos jogos: 1.2k, 45m, 3b, 7t.
const UNITS = ['', 'k', 'm', 'b', 't', 'qa', 'qi', 'sx', 'sp', 'oc', 'no', 'dc'];

export function short(n) {
  n = Math.ceil(n);
  let i = 0;
  // 999.5 arredondaria para "1000": sobe de sigla antes.
  while (i < UNITS.length - 1 && n >= (i ? 999.5 : 1000)) { n /= 1000; i++; }
  if (n >= 999.5 && i) return (n * 1000 ** i).toExponential(1).replace('+', '');
  if (!i) return String(n);
  return (n < 9.95 ? n.toFixed(1).replace('.0', '') : Math.round(n)) + UNITS[i];
}
