# Barrilada: protótipo da partida (descartável)

Responde a uma pergunta: **as pessoas jogam de novo sem ninguém pedir?** Se 3 de 5 jogarem, a ideia segue. O código não é a base do jogo final.

## Rodar

```bash
npm run prototype
```

Abra http://localhost:8080. Os testes rodam com `npm test`.

Controles: arraste, A e D, ou as setas. W e S só iniciam a partida, porque o personagem se move apenas para os lados. Esc ou o botão no canto pausam; o menu tem Continuar e Reiniciar.

## Conduzir o teste

1. Entregue o celular aberto no jogo e não explique nada.
2. Depois da primeira derrota, fique em silêncio.
3. Anote o "Partida N" da tela final quando a pessoa largar o celular. De 2 em diante, ela jogou de novo. Reiniciar pela pausa também conta como partida.
4. Pergunte só no fim: "por que você perdeu?" Se a resposta não bater com a tela, a derrota não ficou clara.

A contagem zera ao recarregar a página, então recarregue entre uma pessoa e outra.

## Arquivos

- `sim.js`: regras, sem tela. Mesma semente e mesmos comandos dão o mesmo resultado.
- `main.js` e `index.html`: tela e controles.
- `keys.js`: teclas. `modes.js`: telas (largada, jogo, pausa, fim).
- `og.html`: fonte da imagem de prévia do link (WhatsApp e redes). O script de publicação gera o PNG.
- `bots.js`: robôs que medem o equilíbrio, não a diversão.

`?seed=3` fixa a pista. `?debug` expõe `window.partida` no console.

## Equilíbrio (150 pistas por robô)

| Robô | Vitórias |
|---|---|
| Avalia cada barril dourado | 79% |
| Pega sempre o dourado | 59% |
| Nunca pega o dourado | 6% |
| Escolhe no chute | 6% |
| Fica parado | 0% |
