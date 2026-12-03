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

## A fazer
- [ ] Sky (cão) com pelo em shells (destaque 3)
- [ ] Portal/teletransporte em shader (destaque 2)
- [ ] Zona-cozinha, som, ecrã de carregamento final
- [x] Papéis e datas reais em content/zones.json (falta: data do InkFlow; confirmar datas com ~)
- [ ] Notas técnicas dos destaques em docs/
