# Destaque 1 · Conduzir numa esfera

> **Autoria:** o conteúdo (decisões, parâmetros, o que falhou e medições) é do autor e vem do diário de desenvolvimento (`docs/PROCESS.md`); a redação, a formatação e a formalização do texto foram feitas com o apoio do Claude (Anthropic) e revistas pelo autor.

## Como funciona
O carro não guarda uma posição (x, y, z): guarda **dois vetores unitários**, `dir` (do centro do planeta até ao carro, o "cima" local) e `fwd` (tangente, para onde o carro aponta). A posição é só `dir · (R + h(dir))`.

- **Avançar** uma distância `s = v·dt` é andar num **círculo máximo**: rodar `dir` e `fwd` em torno do eixo `a = dir × fwd` pelo ângulo `θ = s / R` (arco = raio × ângulo). Como os dois rodam juntos, `fwd` continua tangente.
- **Virar** é rodar `fwd` em torno de `dir` (o eixo vertical local) por `TURN · grip · dt`.
- **Re-ortogonalizar** em cada frame (Gram-Schmidt): `fwd ← normalize(fwd − (fwd·dir)·dir)`. Sem isto, os erros de arredondamento acumulam e `fwd` deixa de ser tangente.
- **Altura:** `h(dir)` é a **mesma função** que gera a malha do terreno (`heightAt`, em `planet.js`). Sobre estradas e pontes usa-se a altura do tabuleiro (`world.surfaceAt`). A altura do carro segue o alvo com suavização exponencial, `h += (alvo − h)·(1 − e^(−14·dt))`, independente do framerate.
- **Colisões:** calcula-se a posição **candidata** e só se aceita se for válida. Contra água ou de frente contra um obstáculo, o carro ressalta (v ← −0.3·v). De raspão, desliza: ao deslocamento `m` tira-se a componente segundo a normal do contacto `n`, `m' = m − (m·n)·n`.
- A **câmara** usa a mesma base local (atrás e acima segundo `dir`, não segundo o Y global), e o **Sky** (o cão) segue o carro com a mesma rotação em círculo máximo.

![Um passo do carro na esfera](img/esfera-passo.svg)

*Figura 1. Um passo: dir e fwd rodam juntos em torno de a = dir × fwd pelo ângulo θ = s/R; P passa a P'.*

Código: `apps/web/src/car.js` (`step`, `_update`), `apps/web/src/world.js`.

## Parâmetros e porquê
| Parâmetro | Valor | Porquê |
|---|---|---|
| Raio R | 40 u | volta de 2πR ≈ 251 u; zonas afastadas o suficiente para a viagem contar |
| Velocidade máx. | 13 u/s (70% fora de estrada) | volta em ~19 s; a estrada passa a valer a pena |
| Viragem | 1.9 rad/s × `grip = min(1, |v|/4)` | não roda parado, como um carro real; aderência mínima 0.35 ao acelerar (0.6 encostado) para conseguir sair de uma árvore |
| Câmara | 14 u acima, 16 atrás, a olhar para o carro | a silhueta da esfera projeta-se como **elipse** se `∠(olhar, centro) + asin(R/D) < 90°`; aqui 34.4° + 45.3° = 79.7° |

## O que falhou
- **v0.5-v0.8: o planeta parecia um monte.** A câmara baixa (8/14 a olhar à frente) dava 47.5° + 46.5° = 94°, ou seja, uma **hipérbole**, com os lados quase retos. Na janela larga do autor (2.3:1), o FOV horizontal de 112° piorava tudo. Correção: câmara mais alta e FOV horizontal limitado a 90°.
- **Relevo ×1.5 ao reduzir R:** o relevo relativo subiu de 6% para 13% do raio e da órbita o planeta parecia uma batata. Lição: o que conta é o relevo **relativo ao raio**; ficou em ±2.5%.
- **Encostado a uma árvore não virava:** a direção dependia só da velocidade (≈ 0). A primeira versão do deslizar multiplicava a velocidade por 0.55 **em cada frame**, e o carro rastejava a 0.5 km/h. Era um erro de dependência do framerate; ficou `e^(−3·dt·|fwd·n|)`.

![Antes e depois da câmara](../screenshots/2026-12-03-v0.9-janela-larga-antes-depois.png)

*Figura 2. Esquerda: câmara 8/14, silhueta em hipérbole ("monte"). Direita: câmara 14/16, silhueta em elipse (bola).*

## Medições
- **Teste automático** (`npm test`): depois de 3000 passos com curvas, `|dir| = |fwd| = 1` e `|dir·fwd| < 10⁻⁹`; o carro nunca atravessa uma árvore nem entra na água fora das pontes.
- **Horizonte previsto vs medido** (ray casting contra a esfera lisa, 1280×720): linha 266 prevista, 264 medida; queda entre o centro e x=320: 89 px previstos, 84 px medidos.
- Custo desprezável: a física do carro são algumas rotações de vetores por frame.
