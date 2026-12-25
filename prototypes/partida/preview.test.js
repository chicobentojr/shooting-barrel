// O WhatsApp falha calado: sem endereço absoluto ou sem imagem, o link sai sem prévia.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const html = readFileSync(new URL('./index.html', import.meta.url), 'utf8');
const meta = (name) => html.match(new RegExp(`<meta (?:property|name)="${name}" content="([^"]+)"`))?.[1];
const SITE = 'https://chicobento.dev/shooting-barrel/';

test('a prévia do link tem tudo o que o WhatsApp lê, com endereços absolutos', () => {
  for (const name of ['og:title', 'og:description', 'og:image:alt']) assert.ok(meta(name), name);
  assert.equal(meta('og:url'), SITE);
  assert.ok(meta('og:image').startsWith(SITE), meta('og:image'));
  assert.ok(html.indexOf('og:image') < 4000, 'os robôs leem só o começo da página');
});

test('o script de publicação gera a imagem que a página anuncia', () => {
  const deploy = readFileSync(new URL('../../scripts/deploy.sh', import.meta.url), 'utf8');
  assert.ok(deploy.includes(`image=${meta('og:image').slice(SITE.length)}`));
  assert.ok(deploy.includes(`--window-size=${meta('og:image:width')},${meta('og:image:height')}`));
});
