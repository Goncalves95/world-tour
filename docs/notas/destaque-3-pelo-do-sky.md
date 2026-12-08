# Destaque 3 · O pelo do Sky (shell texturing)

> **Autoria:** o conteúdo (decisões, parâmetros, o que falhou e medições) é do autor e vem do diário de desenvolvimento (`docs/PROCESS.md`); a redação, a formatação e a formalização do texto foram feitas com o apoio do Claude (Anthropic) e revistas pelo autor.

## Como funciona
Em vez de modelar milhares de pelos, desenha-se a **mesma malha N vezes** ("cascas"), cada uma ligeiramente inflada ao longo da normal: `p_i = p + normal · comprimento · h`, com `h = i/N`. O fragment shader decide, píxel a píxel, se há pelo àquela altura:

- a superfície (UV) é dividida numa grelha e **cada célula é um pelo**, com altura aleatória `len = mix(0.35, 1, hash(célula))`;
- o pelo **afina até à ponta**: na casca h só há pelo se `|local| < espessura · (1 − h/len)` (`local` = posição dentro da célula, em [−1, 1]²); senão, `discard`;
- **oclusão barata:** a raiz é mais escura (`mix(0.3, 1, h)`), porque recebe menos luz entre os outros pelos; as pontas um pouco mais claras;
- **dobra:** `(vento·rajada + inércia + gravidade) · h²`. Com h² a raiz fica presa e a ponta mexe mais (como uma viga encastrada); com h linear parecia pelo rígido inclinado. A gravidade é **radial** (para o centro do planeta) e a inércia é o oposto da velocidade suavizada do cão;
- **comprimento por vértice** (`furScale`): tronco 0.5, peito até 1.1, pescoço 1.3, cauda 0.6 → 1.4, cara 0.3 (para não tapar os olhos).

**Uma draw call por peça do cão:** `InstancedBufferGeometry` com `instanceCount = N`, e o shader sabe a casca pelo `gl_InstanceID`. Não há cópias de geometria em memória.

![O mesmo plano com 4, 12 e 32 cascas](img/pelo-4-12-32-cascas.png)

*Figura 1. O mesmo plano com 4, 12 e 32 cascas: com poucas cascas vêem-se os "degraus" (pontos soltos no anel da cauda); com 32 o pelo fica cheio. É o compromisso que os níveis de qualidade exploram.*

Código: `apps/web/src/sky.js` (`furVertex`, `furFragment`, `furPiece`).

## Parâmetros e porquê
| Parâmetro | Valor | Porquê |
|---|---|---|
| Cascas | 32 / 12 / 4 (qualidade alta / baixa / mínima) | mais cascas = menos "degraus" visíveis de raspão, mas mais vértices e overdraw |
| Densidade | 26 pelos por unidade do modelo | células de ~0.03 u: pelos visíveis sem cintilar demasiado à distância normal da câmara |
| Espessura na raiz | 1.1 | com 1.7 os pelos vizinhos fundiam-se e pareciam escamas de pinha |
| Comprimento | 0.09 u (mundo) | somado **depois** da `modelMatrix`, por isso está em unidades do mundo, não do modelo |

## O que falhou
- **Orelhas como mancha espetada:** com o mesmo comprimento em todas as peças, os cones pequenos das orelhas ficavam um borrão. Daí o comprimento por peça e, depois, por vértice.
  ![Orelhas como mancha espetada](../screenshots/2026-12-03-v0.3a-orelhas.png)

  *Figura 2. A falha das orelhas (v0.3): o mesmo comprimento de pelo em todas as peças.*
- **"Escamas de pinha" de perto:** espessura demasiado grande (1.7 → 1.1, densidade 20 → 26).
- **Medição errada:** a primeira tentativa usou o delta do `requestAnimationFrame` com o vsync desligado e deu "5000 fps" para tudo, porque mede a submissão no CPU e não a GPU. Passei a usar timer queries da GPU.
- **Por explicar:** há um salto fixo de ~1.2-2 ms entre "sem cão" e "com 1 casca" que não é das cascas. Hipóteses: estado de energia da GPU com carga muito baixa, ou um custo fixo do material.

## Medições (tempo de GPU, câmara de perto, 2560×1440 efetivos)
| Cascas | 1 | 12 | 32 | 64 | 128 | 512 |
|---|---|---|---|---|---|---|
| GPU (ms) | 2.70 | 2.63 | 2.72 | 2.80 | 2.71 | 3.82 |

**Custo marginal ≈ 0.002 ms por casca** (≈ 0.07 ms para 32) numa RTX 5060 Ti. Num render por CPU (SwiftShader), o pelo pesa mais, e a qualidade automática baixa para 12 e depois para 4 cascas. O pelo representa ~110k dos ~234k triângulos por frame em qualidade alta.
