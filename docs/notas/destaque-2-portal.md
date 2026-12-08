# Destaque 2 · Portal de teletransporte (dois shaders próprios)

> **Autoria:** o conteúdo (decisões, parâmetros, o que falhou e medições) é do autor e vem do diário de desenvolvimento (`docs/PROCESS.md`); a redação, a formatação e a formalização do texto foram feitas com o apoio do Claude (Anthropic) e revistas pelo autor.

## Como funciona
As teclas 1-8 (e H) abrem um portal à frente do carro. O carro entra, há um clarão e reaparece junto à zona escolhida, com um portal de saída a fechar-se atrás dele. São duas peças em GLSL:

**1. Disco do portal** (fragment shader, em coordenadas polares `r, θ` no disco):
- remoinho: `θ' = θ + 3·(1 − r) + 1.6·t`, que torce mais perto do centro e roda com o tempo;
- ruído **fBm** (value noise, 4 oitavas: dobro da frequência, metade da amplitude) amostrado em `(cos θ', sin θ')·r`;
- anéis a fluir para dentro: `sin(22·r + 7·t + 6·ruído)`; borda irregular `r + (ruído − 0.5)·0.18`;
- mistura **aditiva**, mais transparente no centro (vê-se o mundo distorcido por trás).

**2. Distorção radial em ecrã** (pós-processamento): a cena é desenhada para um *render target*, e um passe de ecrã inteiro decide de onde ler cada píxel, à volta do centro do portal projetado no ecrã (`Vector3.project`):
- peso `k = (1 − smoothstep(0, 1.6, r))²` (1 no centro, 0 a 1.6 raios do portal, sem costura);
- **remoinho:** rodar o vetor centro→píxel por `2.2·força·k` rad;
- **lente:** encolhê-lo por `1 − 0.5·força·k` (ler mais perto do centro puxa a imagem para dentro);
- tremura com fBm e **aberração cromática** (vermelho e azul lidos ligeiramente deslocados);
- o x é multiplicado pelo aspeto antes e dividido depois, para a distorção ser **circular** no ecrã.

![Uma viagem pelo portal](img/portal-viagem.png)

*Figura 1. Uma viagem (tecla 3): o portal abre à frente do carro, com a lente a deformar o horizonte; clarão; chegada à Elite InsurTech com o portal de saída a fechar.*

Código: `apps/web/src/portal.js` (`portalMaterial`, `PostWarp`, `Teleport`).

## Parâmetros e porquê
- **Render target HalfFloat:** a cena é muito escura e, em 8 bits lineares, os gradientes escuros ganham "degraus" (banding) ao converter para sRGB.
- **MSAA 4×** no render target: sem isto, o passe intermédio perdia o antialiasing do canvas. Em qualidade baixa ou mínima, 0×.
- **O passe só corre com um portal ativo:** no resto do tempo a cena vai direta para o ecrã, com custo zero.
- Duração: abrir 0.5 s (`easeOutBack`, pequeno ressalto), salto 0.3 s, saída 0.7 s. O clarão esconde o corte da câmara.

## O que falhou
- **Costura no disco:** a primeira ideia era amostrar o ruído em `(θ, r)`, mas `atan` salta de +π para −π e cria uma linha visível. Amostrar em `(cos θ', sin θ')·r` resolve por construção.
- **Pelo do Sky despenteado** depois do salto: a velocidade calculada pela diferença de posições (dezenas de u numa frame) empurrava o pelo para trás. Ao reaparecer, a velocidade passa a zero.
- **Preso na rotunda:** a sair de uma zona, o portal abria do outro lado da ilha da rotunda e o carro ficava parado até ao timeout de 3 s. Agora salta se bater em algo pelo caminho (ou ao fim de 1.6 s).
- **HUD com "0k triângulos"** durante as viagens: com dois renders por frame, o reset automático das estatísticas apagava o primeiro. Passou a haver um reset manual por frame.

## Medições (tempo de GPU, `EXT_disjoint_timer_query_webgl2`, portal aberto vs sem portal)
| Resolução | Sem portal | Com portal | Custo |
|---|---|---|---|
| 1280×720 (0.92 Mpx) | 2.77 / 2.96 ms | 2.95 / 2.86 ms | dentro do ruído |
| 2380×1030 (2.45 Mpx) | 2.66 / 2.71 ms | 3.03 / 3.12 ms | **+0.37 a +0.41 ms** |

O custo cresce com o número de píxeis, como esperado para um passe de ecrã inteiro (redesenhar a cena num render target e ler a textura 3× por píxel).
