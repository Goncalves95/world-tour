# Registo do processo

Formato: data · versão · o que mudou · decisões · becos sem saída · medições.

## 2026-12-03 · v0.1 base
- Conceito escolhido: planeta noturno low-poly onde se conduz; zonas = projetos. Paleta herdada de iamfernando.dev (#0d0d0d, acento #ff4500).
- Monorepo: `apps/web` (Vite+Three.js) e `apps/api` (Express). Decisão: API mínima, com fallback estático, para o requisito do "comando único" nunca depender de serviços externos.
- Movimento na esfera: estado = (dir, fwd). Avançar = rodar ambos em torno de dir×fwd; re-ortogonalizar fwd a cada frame. Altura do terreno = função determinística partilhada entre malha e carro.
- Câmara: posição desejada atrás/acima relativa ao "cima" local; suavização exponencial independente do framerate.
- Medição: ~23 fps em render por software (headless, sem GPU) - serve só como baseline do pior caso.
- Problemas: terreno demasiado escuro (pouco contraste com o fundo); a corrigir.
- Screenshot: `docs/screenshots/2026-12-03-v0.1-base.png`

## 2026-12-03 · v0.2 iluminação e contraste do terreno
- Conteúdo: papéis, datas e links reais em `content/zones.json` (datas com `~` são aproximadas e ainda por confirmar; data do InkFlow em falta). O cartão mostra o link quando existe.
- Terreno: cor por face a partir da altura média do triângulo (rampa vale→encosta→cume, com smoothstep para concentrar contraste nas encostas) + ±8% de variação por face com hash determinístico. Funciona porque a `IcosahedronGeometry` não é indexada: cada triângulo tem vértices próprios.
- Luz hemisférica **radial** injetada no `MeshStandardMaterial` (`onBeforeCompile`), em vez da `HemisphereLight` do three, que assume "cima" = +Y global (errado num planeta: no polo sul o céu está em -Y). No shader, `up = normalize(vWorldPos)` e `mix(chão, céu, N·up*0.5+0.5)`. Escolhi injetar em vez de escrever um `ShaderMaterial` do zero para manter faróis, luzes pontuais e nevoeiro do three.
- Normal da face via `cross(dFdx(p), dFdy(p))` (derivadas de ecrã = dois vetores tangentes ao triângulo).
- Rim light laranja (Fresnel `(1-N·V)^p`) com fade por distância.
- Lua 0.8 → 1.4.
- **Correu mal 1 (bug antigo descoberto):** as estrelas nunca apareceram na v0.1. Estão a 300-500 u e o nevoeiro acaba aos 160; o `PointsMaterial` tem `fog:true` por defeito, por isso eram pintadas da cor do fundo. Corrigido com `fog:false`.
- **Correu mal 2 (rim):** primeira versão com p=3 e força 0.6 pintou o planeta inteiro de rosa (`docs/screenshots/2026-12-03-v0.2a-rim-excessivo.png`). Causa: a câmara está a ~5.5 u do chão, por isso quase todo o terreno visível é visto de raspão (N·V≈0.3-0.5) e o Fresnel "acende". Solução: p=6, força 0.55, e `smoothstep(10, 24, distância)` para o rim só aparecer perto do horizonte (~22 u: √(45.5²-40²)).
- **Correu mal 3 (dados):** o cartão continuava a mostrar "A CONFIRMAR" porque uma API já a correr tinha lido o JSON ao arrancar e o Vite faz proxy de `/api` para ela. A API passou a ler o ficheiro a cada pedido.
- Medições (1280×720, screenshot em Chrome com a GPU real RTX 5060 Ti; luminância relativa na zona do terreno): v0.1 média 0.047 / contraste RMS 0.053 → v0.2 média 0.128 / RMS 0.058 (vista em reta) e 0.149 / 0.090 (vista em curva). Cerca de 2.7× mais luminoso. FPS: 120 (limitado pelo vsync) antes e depois; o custo extra no fragment shader não se nota nesta GPU, falta medir no portátil fraco.
- Screenshot: `docs/screenshots/2026-12-03-v0.2-iluminacao.png`

## 2026-12-03 · v0.3 Sky com pelo em shells (destaque 3)
- Sky = cão procedural (esferas, cones e cilindros do three) em peças separadas, para animar patas (trote em pares diagonais), cauda (abana depressa parado, calma a correr) e cabeça. Cores provisórias (cinza/creme) até confirmar como é o Sky verdadeiro.
- **Shell texturing** em `ShaderMaterial` próprio (`apps/web/src/sky.js`): a malha é desenhada N vezes, com cada casca deslocada ao longo da normal por `h·comprimento`, `h=i/N`. No fragment shader, cada célula de UV é um pelo com altura aleatória (hash), e o pelo afina até à ponta (`raio = espessura·(1-h/altura)`). Faz-se `discard` acima do pelo ou fora do cone. A raiz é escurecida (`ao = mix(0.3,1,h)`) para simular a oclusão entre pelos.
- **Uma draw call por peça:** `InstancedBufferGeometry` com `instanceCount = N`; o índice da casca vem de `gl_InstanceID`. Sem cópias de geometria em memória.
- Dobra do pelo: `(vento·rajada + inércia + gravidade)·h²`. Com h² a raiz fica presa e a ponta mexe mais; com h linear parecia um pelo rígido inclinado. A gravidade é radial (para o centro do planeta), a inércia vem da velocidade suavizada do cão (o pelo fica para trás) e o vento é uma onda com fase dependente da posição.
- UVs escaladas por peça (perímetro × comprimento) para a densidade de pelos ser parecida no corpo e nas patas. Comprimento do pelo por peça (atributo `furScale`).
- Seguir o carro: alvo 3.2 u atrás e 1.4 u à direita do carro, projetado na esfera. O cão anda em círculo máximo (roda `dir` em torno de `dir × alvo`). A velocidade desejada é uma mola com ganho 6 e zona morta de 0.5 u, suavizada exponencialmente.
- Qualidade: Q alterna 32 ↔ 12 cascas. Tecla C: câmara de perto no Sky. `?shells=N` força o número de cascas (para medir).
- **Correu mal 1:** com o mesmo comprimento de pelo em todas as peças, as orelhas (cones pequenos e escuros) ficavam uma mancha espetada (`docs/screenshots/2026-12-03-v0.3a-orelhas.png`). Daí o `furScale` por peça (orelhas 0.35, focinho 0.4, cauda 1.4).
- **Correu mal 2:** com ganho 3.5, o Sky ficava ~7 u atrás do carro em andamento, porque o atraso em regime é v/ganho. Subi para 6.
- **Correu mal 3 (medição):** a primeira tentativa de medir o custo usou o delta do `requestAnimationFrame` com o vsync desligado e deu "5000 fps" para tudo. Mede só a submissão no CPU, não a GPU. Beco sem saída. Passei a usar timer queries (`EXT_disjoint_timer_query_webgl2`, `apps/web/src/gputimer.js`), e o HUD mostra agora "GPU x ms".
- Medições (RTX 5060 Ti, 2560×1440 efetivos, câmara de perto, tempo de GPU do `renderer.render`, média de 60 frames): 0 cascas (sem cão) 0.5-1.5 ms · 1 casca 2.70 · 12 → 2.63 · 32 → 2.72 · 64 → 2.80 · 128 → 2.71 · 512 → 3.82 ms. Conclusão: o custo marginal por casca é ~0.002 ms, ou seja ~0.07 ms para 32 cascas nesta GPU. **Por explicar:** o salto fixo de ~1.2-2 ms entre "sem cão" e "com 1 casca". Hipóteses: a GPU muda de estado de energia com carga muito baixa, ou há um custo fixo do material. A repetir no portátil fraco.
- Limitações conhecidas: os "degraus" entre cascas veem-se de raspão; há algum cintilar dos pelos ao longe (células de ~1-2 px); o pelo não recebe a luz dos faróis do carro nem das luzes pontuais (o ShaderMaterial só usa lua e hemisférica).
- Screenshots: `docs/screenshots/2026-12-03-v0.3-sky-pelo.png`, `docs/screenshots/2026-12-03-v0.3-sky-movimento.png`

## A fazer
- [x] Sky (cão) com pelo em shells (destaque 3) · falta: cores reais do Sky, nota técnica, medir no portátil fraco
- [ ] Portal/teletransporte em shader (destaque 2)
- [ ] Zona-cozinha, som, ecrã de carregamento final
- [x] Papéis e datas reais em content/zones.json (falta: data do InkFlow; confirmar datas com ~)
- [ ] Notas técnicas dos destaques em docs/
