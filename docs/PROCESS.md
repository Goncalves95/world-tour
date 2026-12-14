# Registo do processo

Formato: fase ou data · versão · o que mudou · decisões · becos sem saída · medições.

## Resumo e cronologia

**Motivação e contexto:** este projeto já estava nos meus planos há algum tempo. Tinha visto vários portefólios gráficos interativos e queria fazer o meu. A disciplina de Computação Gráfica, com os exercícios feitos ao longo do semestre, deu-me a confiança de que já o conseguia fazer, e por isso o e-fólio foi o momento de o concretizar. O World Tour está publicado como o meu portefólio em iamfernando.dev. Antes disso tinha um portefólio clássico, que continua acessível no botão "Classic" no início do site e que é mostrado automaticamente em tablets e telemóveis.

Comecei o projeto cerca de dois dias depois do arranque do e-fólio (≈ 19 de novembro) e entrego a 14 de dezembro. **A data exata de cada versão da fase 1 não foi registada**; por isso essas entradas indicam a fase e o intervalo é aproximado. As versões da fase 2 têm data de registo.

**Sobre as datas no GitHub:** alguns dos projetos que o mundo apresenta, e parte do trabalho, foram desenvolvidos localmente no meu computador e só depois enviados para o GitHub. Por isso as datas dos commits não correspondem às datas reais de desenvolvimento; este diário é o registo do processo.

| Fase | Quando | Versões | O que ficou feito |
|---|---|---|---|
| 1 | ≈ 19 nov – 3 dez | v0.1 – v2.7 | Planeta, luz e câmara; Sky com pelo em shells (destaque 3); portal em dois shaders (destaque 2); continentes, estradas, pontes, árvores, rotundas e monumentos; carro; passaporte, som, qualidade automática e testes; Cozinha do Chef |
| 2 | 8 – 9 dez | v2.8 – v4.3 | Arranque tipo terminal, minimapa, início numa ilha, cartão do projeto, cartaz de abertura, placas, EN/PT, publicação, GPS e volta única, laboratório de afinação (`lab.html`) |

**Onde estão os 3 destaques neste diário:** movimento na esfera (v0.1, v0.5, v0.8 e v0.9), portal (v1.0) e pelo do Sky (v0.3, v0.4 e v0.7).

**Estado final:** `npm test` 27/27 e `npm run test:e2e` 14/14 (v4.3); 120 fps numa RTX 5060 Ti e 22 fps em SwiftShader (sem GPU), com qualidade automática.

**Como ler:** cada entrada tem o que mudou, as decisões, os "Correu mal" (becos sem saída) e as medições. Os "Correu mal" são o que mais mostra o processo.

---

## Fase 1 · v0.1 base
- Conceito escolhido: planeta noturno low-poly onde se conduz; zonas = projetos. Paleta herdada de iamfernando.dev (#0d0d0d, acento #ff4500).
- Monorepo: `apps/web` (Vite+Three.js) e `apps/api` (Express). Decisão: API mínima, com fallback estático, para o requisito do "comando único" nunca depender de serviços externos.
- Movimento na esfera: estado = (dir, fwd). Avançar = rodar ambos em torno de dir×fwd; re-ortogonalizar fwd a cada frame. Altura do terreno = função determinística partilhada entre malha e carro.
- Câmara: posição desejada atrás/acima relativa ao "cima" local; suavização exponencial independente do framerate.
- Medição: ~23 fps em render por software (headless, sem GPU) - serve só como baseline do pior caso.
- Problemas: terreno demasiado escuro (pouco contraste com o fundo); a corrigir.
- Capturas:

  <img src="screenshots/2026-12-03-v0.1-base.png" alt="v0.1 base" title="v0.1 base" width="380">

## Fase 1 · v0.2 iluminação e contraste do terreno
- Conteúdo: papéis, datas e links reais dos projetos nos cartões (algumas datas são aproximadas e a do InkFlow ainda faltava). O cartão mostra o link quando existe.
- Terreno: cor por face a partir da altura média do triângulo (rampa vale→encosta→cume, com smoothstep para concentrar contraste nas encostas) + ±8% de variação por face com hash determinístico. Funciona porque a `IcosahedronGeometry` não é indexada: cada triângulo tem vértices próprios.
- Luz hemisférica **radial** injetada no `MeshStandardMaterial` (`onBeforeCompile`), em vez da `HemisphereLight` do three, que assume "cima" = +Y global (errado num planeta: no polo sul o céu está em -Y). No shader, `up = normalize(vWorldPos)` e `mix(chão, céu, N·up*0.5+0.5)`. Escolhi injetar em vez de escrever um `ShaderMaterial` do zero para manter faróis, luzes pontuais e nevoeiro do three.
- Normal da face via `cross(dFdx(p), dFdy(p))` (derivadas de ecrã = dois vetores tangentes ao triângulo).
- Rim light laranja (Fresnel `(1-N·V)^p`) com fade por distância.
- Lua 0.8 → 1.4.
- **Correu mal 1 (bug antigo descoberto):** as estrelas nunca apareceram na v0.1. Estão a 300-500 u e o nevoeiro acaba aos 160; o `PointsMaterial` tem `fog:true` por defeito, por isso eram pintadas da cor do fundo. Corrigido com `fog:false`.
- **Correu mal 2 (rim):** primeira versão com p=3 e força 0.6 pintou o planeta inteiro de rosa ([ver captura](screenshots/2026-12-03-v0.2a-rim-excessivo.png)). Causa: a câmara está a ~5.5 u do chão, por isso quase todo o terreno visível é visto de raspão (N·V≈0.3-0.5) e o Fresnel "acende". Solução: p=6, força 0.55, e `smoothstep(10, 24, distância)` para o rim só aparecer perto do horizonte (~22 u: √(45.5²-40²)).
- **Correu mal 3 (dados):** o cartão continuava a mostrar "A CONFIRMAR" porque uma API já a correr tinha lido o JSON ao arrancar e o Vite faz proxy de `/api` para ela. A API passou a ler o ficheiro a cada pedido.
- Medições (1280×720, screenshot em Chrome com a GPU real RTX 5060 Ti; luminância relativa na zona do terreno): v0.1 média 0.047 / contraste RMS 0.053 → v0.2 média 0.128 / RMS 0.058 (vista em reta) e 0.149 / 0.090 (vista em curva). Cerca de 2.7× mais luminoso. FPS: 120 (limitado pelo vsync) antes e depois; o custo extra no fragment shader não se nota nesta GPU, falta medir no portátil fraco.
- Capturas:

  <img src="screenshots/2026-12-03-v0.2-iluminacao.png" alt="v0.2 iluminacao" title="v0.2 iluminacao" width="380">

## Fase 1 · v0.3 Sky com pelo em shells (destaque 3)
- Sky = cão procedural (esferas, cones e cilindros do three) em peças separadas, para animar patas (trote em pares diagonais), cauda (abana depressa parado, calma a correr) e cabeça. Cores provisórias (cinza/creme) até confirmar como é o Sky verdadeiro.
- **Shell texturing** em `ShaderMaterial` próprio (`apps/web/src/sky.js`): a malha é desenhada N vezes, com cada casca deslocada ao longo da normal por `h·comprimento`, `h=i/N`. No fragment shader, cada célula de UV é um pelo com altura aleatória (hash), e o pelo afina até à ponta (`raio = espessura·(1-h/altura)`). Faz-se `discard` acima do pelo ou fora do cone. A raiz é escurecida (`ao = mix(0.3,1,h)`) para simular a oclusão entre pelos.
- **Uma draw call por peça:** `InstancedBufferGeometry` com `instanceCount = N`; o índice da casca vem de `gl_InstanceID`. Sem cópias de geometria em memória.
- Dobra do pelo: `(vento·rajada + inércia + gravidade)·h²`. Com h² a raiz fica presa e a ponta mexe mais; com h linear parecia um pelo rígido inclinado. A gravidade é radial (para o centro do planeta), a inércia vem da velocidade suavizada do cão (o pelo fica para trás) e o vento é uma onda com fase dependente da posição.
- UVs escaladas por peça (perímetro × comprimento) para a densidade de pelos ser parecida no corpo e nas patas. Comprimento do pelo por peça (atributo `furScale`).
- Seguir o carro: alvo 3.2 u atrás e 1.4 u à direita do carro, projetado na esfera. O cão anda em círculo máximo (roda `dir` em torno de `dir × alvo`). A velocidade desejada é uma mola com ganho 6 e zona morta de 0.5 u, suavizada exponencialmente.
- Qualidade: Q alterna 32 ↔ 12 cascas. Tecla C: câmara de perto no Sky. `?shells=N` força o número de cascas (para medir).
- **Correu mal 1:** com o mesmo comprimento de pelo em todas as peças, as orelhas (cones pequenos e escuros) ficavam uma mancha espetada ([ver captura](screenshots/2026-12-03-v0.3a-orelhas.png)). Daí o `furScale` por peça (orelhas 0.35, focinho 0.4, cauda 1.4).
- **Correu mal 2:** com ganho 3.5, o Sky ficava ~7 u atrás do carro em andamento, porque o atraso em regime é v/ganho. Subi para 6.
- **Correu mal 3 (medição):** a primeira tentativa de medir o custo usou o delta do `requestAnimationFrame` com o vsync desligado e deu "5000 fps" para tudo. Mede só a submissão no CPU, não a GPU. Beco sem saída. Passei a usar timer queries (`EXT_disjoint_timer_query_webgl2`, `apps/web/src/gputimer.js`), e o HUD mostra agora "GPU x ms".
- Medições (RTX 5060 Ti, 2560×1440 efetivos, câmara de perto, tempo de GPU do `renderer.render`, média de 60 frames): 0 cascas (sem cão) 0.5-1.5 ms · 1 casca 2.70 · 12 → 2.63 · 32 → 2.72 · 64 → 2.80 · 128 → 2.71 · 512 → 3.82 ms. Conclusão: o custo marginal por casca é ~0.002 ms, ou seja ~0.07 ms para 32 cascas nesta GPU. **Por explicar:** o salto fixo de ~1.2-2 ms entre "sem cão" e "com 1 casca". Hipóteses: a GPU muda de estado de energia com carga muito baixa, ou há um custo fixo do material. A repetir no portátil fraco.
- Limitações conhecidas: os "degraus" entre cascas veem-se de raspão; há algum cintilar dos pelos ao longe (células de ~1-2 px); o pelo não recebe a luz dos faróis do carro nem das luzes pontuais (o ShaderMaterial só usa lua e hemisférica).
- Capturas:

  <img src="screenshots/2026-12-03-v0.3-sky-pelo.png" alt="v0.3 sky pelo" title="v0.3 sky pelo" width="380"> <img src="screenshots/2026-12-03-v0.3-sky-movimento.png" alt="v0.3 sky movimento" title="v0.3 sky movimento" width="380">

## Fase 1 · v0.4 Sky como husky siberiana (aparência real)
- Conteúdo: data do InkFlow ~03/2026 (aproximada).
- Manto de husky com cores por vértice (preto, cinza, branco): sela preta no dorso, flancos cinza, barriga, patas e peito brancos; boné escuro, máscara branca e risca na testa; cauda escura por cima com ponta branca, enrolada sobre o dorso. As fronteiras usam `smoothstep` em vez de cortes secos, para não ficarem serrilhadas ao nível dos vértices.
- **Olhos com heterocromia, como o Sky verdadeiro**: esquerdo azul; direito castanho com um setor azul de 15% da íris. É um shader próprio: para cada fragmento na esfera do olho, θ = ângulo ao eixo do olhar (pupila, íris, anel do limbo, contorno escuro) e φ = `atan(y,x)` à volta do eixo. O setor azul é `fract((φ+π)/2π + rotação) < 0.15`. Estrias radiais com hash em φ e brilho (catchlight) fixo.
- Comprimento do pelo por vértice (o `furScale` passou a aceitar uma função): pelo curto na cara (0.3) para não tapar os olhos.
- Tecla C passou a ter 3 estados: carro, Sky pelo lado esquerdo, Sky pelo lado direito (para mostrar os dois olhos no vídeo).
- **Correu mal 1:** com os olhos a olhar para -Z, de lado via-se só o contorno escuro ([ver captura](screenshots/2026-12-03-v0.4a-olhos-de-frente.png)). Rodei cada olho 0.5 rad para fora, como num cão real, e aumentei a íris (θ até 0.8).
- **Correu mal 2:** de perto, com espessura 1.7, os pelos vizinhos fundiam-se e pareciam escamas de pinha. Passei para espessura 1.1 e densidade 26: fios mais separados.
- **Correu mal 3:** o brilho estava deslocado para -X no espaço do olho; no olho direito (rodado para o outro lado) ficava escondido. Centrei-o em cima.
- **Correu mal 4:** o rim laranja no pelo preto ficava avermelhado ("sangue"). Baixei-o de 0.18 para 0.1.
- Medição: GPU 2.3-2.9 ms por frame na câmara C (32 cascas, 1280×720), na mesma ordem da v0.3.
- Capturas:

  <img src="screenshots/2026-12-03-v0.4-sky-husky.png" alt="v0.4 sky husky" title="v0.4 sky husky" width="380"> <img src="screenshots/2026-12-03-v0.4-sky-olhos-heterocromia.png" alt="v0.4 sky olhos heterocromia" title="v0.4 sky olhos heterocromia" width="380"> <img src="screenshots/2026-12-03-v0.4-sky-husky-corrida.png" alt="v0.4 sky husky corrida" title="v0.4 sky husky corrida" width="380">

## Fase 1 · v0.5 planeta mais redondo (R=28, câmara nova, vista orbital)
- R 40 → 28; câmara a altura 8 e distância 14, a olhar 4 u à frente do carro (antes: 5.5 / 11 / olhar para o carro); amplitude do terreno ×1.5.
- Faróis à escala (`WORLD_SCALE = 28/40 = 0.7`). Isto inclui os faróis laranja das zonas (grupo escalado; o alcance da `PointLight` é escalado à mão, porque a escala do grupo não afeta `distance`) e o alcance dos faróis do carro.
- Velocidades ×0.7 (MAX 14 → 10). A volta encolheu de 2π·40 ≈ 251 u para 176 u, e assim a volta à velocidade máxima continua a demorar ~18 s.
- Rim do terreno reajustado ao horizonte novo: `smoothstep(15, 28, distância)`.
- **Tecla V: vista orbital.** A pose da câmara é uma interpolação entre a pose do chão e a da órbita (a 3R do centro, a olhar para o centro). O parâmetro segue o alvo com suavização exponencial (k=2.5/s, ~1.2 s) e passa por um smoothstep para arrancar e parar devagar. Em órbita, o `up` da câmara passa a ser o `fwd` do carro: o "cima" local seria paralelo à direção do olhar e o `lookAt` degenerava. O nevoeiro afasta-se durante a transição.
- **A conta do horizonte.** Num corte 2D com centro O, câmara C e |OC| = D:
  - O raio de visão que roça o planeta é tangente à esfera. No ponto de tangência P, o raio OP é perpendicular à linha CP, por isso o triângulo OPC é retângulo em P.
  - Daí `sen(∠OCP) = R/D` e a distância ao horizonte é `|CP| = √(D² − R²)` (Pitágoras).
  - A **depressão do horizonte** (quanto a linha do horizonte desce abaixo da horizontal local da câmara) é `acos(R/D)`. Quanto maior, mais redondo parece o planeta.
  - Antes: D = √(45.5² + 11²) = 46.8 → depressão 31.3°, horizonte a 24.3 u. Depois: D = √(36² + 14²) = 38.6 → **43.5°**, horizonte a 26.6 u.
  - Para passar a ecrã: e = ângulo entre o eixo ótico e o raio tangente; `y = H/2 − tan(e)/tan(fov/2) · H/2`, com fov = 65° e H = 720.
- **Medições** (script que procura a primeira linha não-céu em cada coluna):

  | | previsão (esfera lisa) | medido, centro | medido, x=320 | queda centro→x320 |
  |---|---|---|---|---|
  | antes | y=324 | y=335 | y=397 | 62 px |
  | depois | y=370 | y=335 | y=454 | **119 px** (≈1.9×) |

  A curvatura visível quase duplicou. No centro, a previsão para o "depois" falha por 35 px: o modelo assume uma esfera lisa, mas com amplitude ×1.5 há colinas de até 3.7 u no horizonte que sobem a silhueta. No "antes", o erro de 11 px vem do mesmo efeito, mais o atraso da câmara suavizada.
- **Correu mal: o planeta ficou "batata" visto da órbita** ([ver captura](screenshots/2026-12-03-v0.5-vista-orbital.png)). O relevo relativo passou de 2.45/40 = 6% para 3.675/28 = 13%; a razão entre o raio máximo e o mínimo passou de 1.13 para 1.30. Quem cria os lóbulos é o termo de baixa frequência (`sin(3.1x)·sin(2.7y)·1.4`). Do chão não se nota, mas da órbita a silhueta não é redonda. Ficou por decidir nesta versão; resolvido na v0.8 (relevo à escala do planeta).
- Capturas:

  <img src="screenshots/2026-12-03-v0.5-horizonte-antes-depois.png" alt="v0.5 horizonte antes depois" title="v0.5 horizonte antes depois" width="380"> <img src="screenshots/2026-12-03-v0.5-vista-orbital.png" alt="v0.5 vista orbital" title="v0.5 vista orbital" width="380">

## Fase 1 · v0.6 radar
- Havia dois círculos concêntricos: a `border` do `#radar` em CSS e o `arc` no canvas. A border do CSS foi removida; fica só o anel do canvas.
- Nitidez: o canvas tinha 160 px reais esticados para 320 px físicos num ecrã com DPR 2, por isso ficava desfocado. Agora o tamanho real é `160 × devicePixelRatio` (máx. 3) e o CSS mantém 160 px; `setTransform(dpr,…)` deixa o código de desenho continuar em unidades CSS. Volta a dimensionar-se no `resize` (zoom do browser, mudança de monitor).
- O quadrado central passou a triângulo a apontar para cima, que é a frente do carro, porque o radar roda com o carro.
- Farol mais próximo (menor ângulo na esfera): ponto maior, anel pulsante (raio 4→13 px e alfa 1→0 a cada 0.8 s) e etiqueta com nome e distância. Distância = arco = ângulo × R, em metros (1 u = 1 m, coerente com o velocímetro).
- Correu mal: na primeira captura de verificação o anel pulsante não aparecia. Não era um bug: o instante calhou no fim do ciclo, com alfa ≈ 0. Confirmado numa segunda captura.
- Capturas:

  <img src="screenshots/2026-12-03-v0.6-radar-antes-depois.png" alt="v0.6 radar antes depois" title="v0.6 radar antes depois" width="380">

## Fase 1 · v0.7 Sky mais esguio (proporções de husky)
- O Sky parecia gordinho: corpo quase esférico (0.55×0.5×0.95) e patas curtas. Novo modelo:
  - **Corpo** comprido e estreito (elipsoide 0.3×0.3×0.9), deformado por vértice: na metade de baixo `y *= lerp(1.3, 0.5, smoothstep(-0.45, 0.35, z))`, ou seja, peito fundo à frente e barriga recolhida atrás; a garupa estreita para 85%.
  - **Patas** de 0.8 u numa altura total de ~1.9 u até à ponta das orelhas (≈42%).
  - **Pescoço** separado: tronco de cone inclinado `Rx(-0.65)`, com gola de pelo comprido.
  - **Cabeça:** focinho em cunha (cilindro com raio do topo 0.055 < base 0.14, deitado com `rotateX(-π/2)` e achatado a 72%) e orelhas triangulares em pé (cone com 3 segmentos = pirâmide triangular, achatada em z).
  - **Cauda em pincel enrolada:** `TubeGeometry` ao longo de uma `CatmullRomCurve3` que sobe e enrola para a frente.
- **Comprimento do pelo por vértice:** tronco 0.5 (metade do anterior); peito até 1.1; pescoço 1.3; cauda de 0.6 na base a 1.4 a partir do meio; patas 0.4; cara 0.3; focinho 0.25.
- **Cores:** cinzento-escuro → preto no dorso, nuca, orelhas e por fora da cauda; branco na barriga, patas, peito, máscara, frente do pescoço e ponta da cauda.
- **Correu mal 1:** o tubo da cauda é aberto na ponta, e o pelo do último anel ficava espetado como um pente ([ver captura](screenshots/2026-12-03-v0.7a-cauda-pente.png)). Solução: afinar o tubo nos últimos 25%. Como o `TubeGeometry` constrói cada anel à volta de `P = curve.getPointAt(u)`, `v' = P + (v−P)·f` encolhe o anel sem o deslocar.
- **Correu mal 2:** a base da cauda flutuava acima da garupa. Na ponta de trás do elipsoide (z=0.82) o corpo só tem ~0.12 u de altura. Desci-a para y=1.06, z=0.78.
- Medição: GPU 2.4-2.8 ms na câmara C (32 cascas), igual à v0.6. Menos área de pelo no tronco, mais na cauda e no pescoço.
- Capturas:

  <img src="screenshots/2026-12-03-v0.7-sky-antes-depois.png" alt="v0.7 sky antes depois" title="v0.7 sky antes depois" width="380"> <img src="screenshots/2026-12-03-v0.7-sky-corrida-antes-depois.png" alt="v0.7 sky corrida antes depois" title="v0.7 sky corrida antes depois" width="380">

## Fase 1 · v0.8 relevo à escala do planeta (o ×1.5 foi um erro de escala)
- **Lição:** na v0.5 multipliquei o relevo por 1.5 *ao mesmo tempo* que reduzi o raio de 40 para 28. O que conta para a forma é o relevo **relativo ao raio**, e esse passou de 2.45/40 = 6% para 3.675/28 = 13%, mais do dobro. Pior: quase todo o peso estava no termo de frequência mais baixa, cujo comprimento de onda é metade do planeta. Uma onda dessas não é "colina"; deforma a silhueta, e da órbita o planeta parecia uma batata ou uma paisagem.
- Frequência ↔ tamanho: como `d` é unitário, `sin(k·d.x)` repete-se a cada `2π/k` em d, ou seja, a cada ≈ `2πR/k` na superfície. Com R=28: k≈3 → ~59 u (deforma o contorno), k≈8.6 → ~20 u (colinas), k≈16 → ~11 u (textura; com arestas da malha de ~1.2 u ainda há ~9 triângulos por onda).
- Novo `heightAt`: amplitudes 0.3 (k≈3) + 0.3 (k≈4.7) + 0.4 (k≈8.6) + **0.3 numa oitava nova k≈16**. Total ±1.3 u = **4.6% do raio**. O peso passou das frequências baixas para as altas.
- **Circularidade na vista orbital (V)**: script que encontra o raio da silhueta em 360 direções a partir do centroide do disco. Usa percentis 5/95 porque os pilares dos faróis espetam para fora.

  | | p5 | p95 | p95/p5 | desvio relativo |
  |---|---|---|---|---|
  | antes (±3.7) | 184 px | 217 px | 1.179 | 5.5% |
  | depois (±1.3) | 195 px | 206 px | **1.056** | **2.4%** |

  O contorno é agora quase um círculo. Ficam pequenas ondulações da oitava k≈16, que é preciso existirem para o chão ter textura.
- **A conta do horizonte, revista com ray casting.** Para cada píxel, o raio `C + t·d` interseta a esfera se `|C + t·d|² = R²` tiver solução, isto é, se o discriminante `(C·d)² − (|C|² − R²)` for ≥ 0. A primeira linha de cada coluna com interseção é a silhueta de uma esfera lisa. No centro coincide com a conta 2D da v0.5 (depressão `acos(R/D)`: 31.3° → 43.5°; y=324 → 371).

  | | esfera lisa (previsão) | medido |
  |---|---|---|
  | v0.4: R=40, câmara 5.5/11 | centro 324 · queda centro→x320 **53 px** | 335 · 62 px |
  | v0.5: R=28, 8/14, relevo ×1.5 | centro 371 · queda **85 px** | 335 · **119 px** |
  | v0.8: R=28, 8/14, relevo ±1.3 | centro 371 · queda **85 px** | 357 · 74 px |

  **Correção à v0.5:** escrevi lá que a curvatura visível "quase duplicou" (62 → 119 px). Não é verdade: o ganho geométrico real da câmara nova é 53 → 85 px (1.6×). Os 119 px estavam inflacionados pelas colinas exageradas, que subiam a silhueta irregularmente. Com o relevo à escala, a medição (74 px, centro a 14 px da previsão) fica perto da esfera lisa; na v0.5 o erro no centro era de 35 px.
- O que faltou na v0.5: medir **também na órbita** antes de dar a alteração por boa. A vista do chão escondia o problema e até o "melhorava" nos números.
- Capturas:

  <img src="screenshots/2026-12-03-v0.8-orbita-antes-depois.png" alt="v0.8 orbita antes depois" title="v0.8 orbita antes depois" width="380"> <img src="screenshots/2026-12-03-v0.8-chao-antes-depois.png" alt="v0.8 chao antes depois" title="v0.8 chao antes depois" width="380">

## Fase 1 · v0.9 o planeta parece um planeta (silhueta elíptica, FOV adaptativo)
- **Sintoma** (meu screenshot, janela 2380×1031): mesmo depois da v0.8, do chão o planeta parecia um monte ou sino, com lados quase retos e horizonte serrilhado. Três causas somadas:
  1. **Projeção: a silhueta era uma hipérbole.** Os raios da câmara que roçam a esfera formam um cone de semi-ângulo `asin(R/D)` à volta da direção câmara→centro. A projeção perspetiva desse cone no plano da imagem é uma cónica. Se o cone está todo à frente do plano da câmara, a silhueta é uma **elipse** (vê-se uma bola); se passa para trás, é uma **hipérbole**, com lados que tendem para retas (vê-se um monte). Condição de elipse: `∠(olhar, câmara→centro) + asin(R/D) < 90°`.
     - v0.5-v0.8 (altura 8, distância 14, a olhar 4 u à frente): 47.5° + 46.5° = **94° → hipérbole**.
     - v0.9 (altura 12, distância 15, a olhar para o carro): 33.2° + 41.0° = **74° → elipse**, com 16° de folga para a câmara suavizada e as curvas.
  2. **FOV horizontal enorme.** O three fixa o FOV vertical; `fovH = 2·atan(tan(fovV/2)·aspeto)`. Com 65° e aspeto 2.31 dava **112°**, o que estica muito as bordas. Agora `fovV = min(55°, 2·atan(1/aspeto))`, isto é, fovH ≤ 90° (com aspeto 2.31, fovV ≈ 47°).
  3. **Relevo ainda visível na silhueta.** Com ±1.3 (4.6% de R) e o termo k≈8.6 reforçado, a órbita mostrava ~8 lóbulos, realçados pelo rim. Baixei para **±0.75 (2.7% de R)**: amplitudes 0.15/0.2/0.3/0.1 para k≈3/4.7/8.6/16. *Decisão consciente abaixo dos 4-5% pedidos na v0.8*: com o rim laranja a desenhar o contorno, 4.6% ainda se via como "batata".
- `?cam=altura,distância,olharÀFrente` no URL para comparar câmaras sem editar o código. Rim reajustado ao horizonte novo (`√(D²−R²)` ≈ 32 u): `smoothstep(18, 33, d)`.
- **Medições:**
  - Órbita, razão p95/p5 do raio da silhueta: v0.5 1.179 → v0.8 1.056 → v0.9 (relevo intermédio ±1.3 reequilibrado) 1.068 → **v0.9 final 1.038** (desvio 2.1%). O que resta são as facetas da malha low-poly.
  - Horizonte a 1280×720 (fov 55°), esfera lisa por ray casting vs medido: centro **266 vs 264**, x=320 **355 vs 348**, queda 89 px. Com relevo pequeno, o modelo da esfera lisa passa a prever o ecrã quase ao píxel (na v0.5 o erro era de 35 px).
- **Correu mal (mais uma vez, a mesma lição):** nas v0.5 e v0.8 otimizei números da vista do chão numa janela 16:9 e não testei na minha janela real (2.3:1), onde a hipérbole e o FOV horizontal de 112° se notavam muito mais. Passo a testar sempre também a 2380×1031.
- Capturas:

  <img src="screenshots/2026-12-03-v0.9-janela-larga-antes-depois.png" alt="v0.9 janela larga antes depois" title="v0.9 janela larga antes depois" width="380"> <img src="screenshots/2026-12-03-v0.9-orbita-antes-depois.png" alt="v0.9 orbita antes depois" title="v0.9 orbita antes depois" width="380"> <img src="screenshots/2026-12-03-v0.9-chao-16x9.png" alt="v0.9 chao 16x9" title="v0.9 chao 16x9" width="380">

## Fase 1 · v1.0 portal de teletransporte (destaque 2)
- Teclas 1-6 viajam para a zona correspondente. Sequência: abre-se um portal 9 u à frente do carro (0.5 s, `easeOutBack`); o carro acelera sozinho e entra; clarão de 0.3 s; teletransporte para 6 u antes do farol, a apontar para ele, a 7 u/s; o portal de saída fecha-se atrás do carro (0.7 s). A câmara salta logo para o sítio novo (o clarão esconde o corte).
- **Shader 1, disco do portal** (`apps/web/src/portal.js`): coordenadas polares (r, θ). Remoinho `θ' = θ + 3(1−r) + 1.6t` (torce mais perto do centro); ruído fBm (value noise, 4 oitavas) amostrado em `(cos θ', sin θ')·r`; anéis `sin(22r + 7t + 6n)` a fluir para dentro; borda irregular `r + (n−0.5)·0.18`. Mistura aditiva, mais transparente no centro para se ver o mundo distorcido.
- **Shader 2, distorção radial em ecrã:** a cena é desenhada num render target e um passe de ecrã inteiro remapeia as UVs à volta do centro projetado do portal. Peso `k = (1 − smoothstep(0, 1.6, r))²`; (a) rotação de `2.2·força·k` rad (remoinho); (b) contração `1 − 0.5·força·k` (lente: amostrar mais perto do centro puxa a imagem para dentro); (c) tremura com fBm; (d) aberração cromática radial (R e B deslocados). O x é multiplicado pelo aspeto antes e dividido depois, para a distorção ser circular no ecrã. O centro e o raio vêm de projetar o centro do portal e um ponto da borda (`Vector3.project`).
- Decisões: o render target é **HalfFloat** (a cena é muito escura e, em 8 bits lineares, os gradientes ganhariam "degraus" na conversão para sRGB) com **MSAA 4×** (sem isto o passe intermédio perdia o antialiasing). O passe de pós-processamento **só corre com um portal ativo**; no resto do tempo a cena vai direta para o ecrã, com custo zero.
- Detalhe: o ruído do disco era inicialmente para ser amostrado em (θ, r), mas `atan` salta de +π para −π e isso cria uma costura numa semirreta. Amostrar em `(cos, sin)·r` evita-a por construção.
- Correção ao Sky: depois do salto, a velocidade calculada pela diferença de posições (dezenas de u numa frame) despenteava o pelo para trás. Ao reaparecer, a velocidade passa a zero.
- **Medições** (tempo de GPU por frame, `?portal=hold` vs sem portal, mesma vista, 2 repetições):

  | resolução | sem portal | com portal | custo |
  |---|---|---|---|
  | 1280×720 (0.92 Mpx) | 2.77 / 2.96 ms | 2.95 / 2.86 ms | dentro do ruído |
  | 2380×1030 (2.45 Mpx) | 2.66 / 2.71 ms | 3.03 / 3.12 ms | **+0.37 a +0.41 ms** |

  Coerente: o passe extra (redesenhar a cena num render target e amostrar 3× a textura por píxel) custa proporcionalmente ao número de píxeis. O custo fixo de ~2.5 ms visto desde a v0.3 continua por explicar.
- Limitações: o carro entra sempre a direito (o jogador não conduz durante ~2 s); o portal de saída fica entre a câmara e o carro, por isso a distorção apanha uma grande parte do ecrã durante 0.7 s.
- Capturas:

  <img src="screenshots/2026-12-03-v1.0-portal.png" alt="v1.0 portal" title="v1.0 portal" width="380"> <img src="screenshots/2026-12-03-v1.0-portal-entrada.png" alt="v1.0 portal entrada" title="v1.0 portal entrada" width="380"> <img src="screenshots/2026-12-03-v1.0-portal-salto-saida.png" alt="v1.0 portal salto saida" title="v1.0 portal salto saida" width="380">

## Fase 1 · v1.1 planeta maior, 3 continentes e oceano
- Pedido: mundo maior, zonas mais afastadas, pelo menos 3 continentes (deserto, floresta e planície) separados por água.
- **R 28 → 40** (volta de 176 u → 251 u). A redondez mantém-se porque a câmara passou a 14/16 a olhar para o carro: D = 56.3, cone asin(40/56.3) = 45.3°, ângulo entre o olhar e o centro 34.4° → soma 79.7° < 90° (silhueta elíptica, ver v0.9). Velocidade máxima 10 → 13 u/s.
- **Continentes:** três centros à latitude 25°, a 120° de longitude uns dos outros. A distância angular entre centros é `acos(sin²25° + cos²25°·cos120°)` = 103.4°; com raio angular de 46°, sobram ~11° (~8 u) de mar. Cada ponto tem uma "continentalidade" `s = (r − ângulo ao centro)/r` (1 no centro, 0 na costa, negativa no mar), perturbada por fBm 3D (±0.1 r) para a costa ficar recortada. Fica o continente com maior s.
- **Relevo por bioma** (total ≈ −1.0…+0.85 = ±2.5% de R, a lição da v0.8/v0.9): o fundo do mar desce de −0.15 a −1.0; praia plana junto à costa; o terreno sobe para o interior; planície com fBm suave (0.25), floresta com colinas (fBm 0.7), deserto com dunas `|sin(40·(0.8x+0.6z) + 5·fbm)|²` (crista a cada 2πR/40 ≈ 6.3 u).
- **Oceano:** esfera lisa ao nível do mar, semitransparente (o fundo vê-se junto à costa). Recebe a mesma iluminação (hemisférica radial + rim), com a normal radial em vez da normal da face. Como é perfeitamente redonda, define o contorno na maior parte do horizonte: na órbita, a razão p95/p5 passou de 1.038 para **1.016**.
- Malha do terreno com detalhe 48 (48 020 triângulos, arestas de ~0.9 u). Cache por vértice: cada vértice aparece em ~6 triângulos, por isso `heightAt` corre 1× por posição em vez de 6×.
- Zonas reposicionadas (só lat/lon, o conteúdo não mudou): Planície = InkFlow e Lumen; Floresta = Elite e Energy; Deserto = OnlyDevs e Destino. O carro começa em terra (o polo norte passou a ser mar).
- `world.js`: um módulo único responde a "que altura tem a superfície aqui?" e "pode-se conduzir aqui?". O carro, o Sky e o portal deixaram de chamar `heightAt` diretamente, o que prepara as estradas e as colisões.
- Medição: GPU 2.4-3.0 ms (igual à v1.0, apesar de o terreno ter passado de 12 500 para 48 000 triângulos e de haver uma esfera de água transparente).
- Capturas:

  <img src="screenshots/2026-12-03-v1.1-continentes-orbita.png" alt="v1.1 continentes orbita" title="v1.1 continentes orbita" width="380"> <img src="screenshots/2026-12-03-v1.1-floresta-deserto.png" alt="v1.1 floresta deserto" title="v1.1 floresta deserto" width="380"> <img src="screenshots/2026-12-03-v1.1-planicie-janela-larga.png" alt="v1.1 planicie janela larga" title="v1.1 planicie janela larga" width="380">

## Fase 1 · v1.2 estradas e pontes entre as zonas
- 6 estradas (`apps/web/src/roads.js`): uma dentro de cada continente e um anel entre continentes (Lumen→Elite, Energy→OnlyDevs, Destino→InkFlow) que atravessa o mar por **3 pontes** (17.5 m, 18.5 m e 20 m). No total, 263 m de estrada, 526 amostras.
- **Traçado:** arco de círculo máximo entre as duas zonas, amostrado a cada 0.5 u com **slerp** `p(t) = a·sin((1−t)θ)/sin θ + b·sin(tθ)/sin θ`. Anda sobre a esfera a velocidade constante; um `lerp` cortaria por dentro do planeta e teria de ser renormalizado, com passos desiguais.
- **Fita da estrada:** em cada amostra, tangente `t` por diferenças centrais (projetada no plano tangente), lado `s = t × dir`, vértices `centro ± s·1.6`. As cores por vértice distinguem asfalto e tabuleiro de madeira. O traço central são quadriláteros finos (1 u a cada 2.5 u). O `polygonOffset` puxa a estrada para a frente no depth buffer: o terreno é linear por partes e às vezes fica acima da altura analítica, o que dava z-fighting.
- **Pontes e rampas:** a altura bruta é `0.7` sobre a água e `chão + 0.1` em terra. As rampas saem de uma **dilatação max-plus** com declive máximo de 12%: `deck_i = max_j (raw_j − 0.12·|i−j|·0.5)`. Cada ponto fica pelo menos tão alto como qualquer vizinho menos o declive × distância, o que transforma o degrau terra→ponte numa rampa contínua. Guardas laterais de 0.35 u; pilares a cada 3 u sobre a água, num único `InstancedMesh` (1 draw call).
- **Conduzir:** `world.roadAt(dir)` encontra a amostra mais próxima (força bruta, 526 produtos internos por consulta). Em cima da estrada (meia largura + 0.3 de folga), a superfície é o tabuleiro. **A água não é conduzível**: se a posição candidata não é conduzível e a atual é, o carro ressalta (inverte a velocidade e perde 70%), por isso as pontes têm guardas "físicas". Fora de estrada a velocidade máxima é 70%, para a estrada valer a pena. A altura do carro é suavizada exponencialmente (k=14/s), para não saltar ao entrar no tabuleiro.
- A câmara treme nos choques (amplitude ∝ velocidade do impacto, decaimento exp(−8t)).
- **Correu mal:** a primeira versão marcava como "ponte" qualquer troço levantado acima do chão. No deserto, a dilatação levanta o tabuleiro sobre as cavas entre dunas, e apareceram **9 pontes de 1-2 m com guardas de madeira no meio da areia**. Encontrei-as com um script em Node que importa os módulos reais do jogo e lista as pontes. Correção: só é ponte um troço levantado com água a menos de uma janela de rampa.
- `?at=lat,lon,rumo` no URL põe o carro num sítio à escolha (para screenshots e medições). O HUD mostra os triângulos por frame (~175k, dos quais ~110k são as 32 cascas do pelo do Sky).
- Medição: GPU 2.5-2.7 ms (a estrada acrescenta ~2 000 triângulos).
- Capturas:

  <img src="screenshots/2026-12-03-v1.2-estradas-orbita.png" alt="v1.2 estradas orbita" title="v1.2 estradas orbita" width="380"> <img src="screenshots/2026-12-03-v1.2-ponte.png" alt="v1.2 ponte" title="v1.2 ponte" width="380"> <img src="screenshots/2026-12-03-v1.2-rampa-ponte.png" alt="v1.2 rampa ponte" title="v1.2 rampa ponte" width="380">

## Fase 1 · v1.3 árvores, cactos e rochas com colisão
- `apps/web/src/props.js`: 590 árvores (pinheiros na floresta, árvores redondas na planície), 49 cactos e 154 rochas.
- **Distribuição: espiral de Fibonacci.** Para i = 0..N−1, `y = 1 − 2(i+½)/N` (fatias de igual área, porque na esfera a área entre duas latitudes é proporcional a Δy) e `φ = i·π(3−√5)` (ângulo de ouro ≈ 137.5°, que nunca alinha pontos em raios). N = 12 000 dá ~1.3 u de espaçamento, sem aglomerados nem polos densos. Cada ponto é deslocado ±0.5 u por um PRNG com semente fixa (mulberry32), para o mundo ser sempre igual e não parecer uma grelha.
- Cada ponto sorteia um objeto conforme o bioma (floresta: 42% pinheiro; planície: 6% árvore e 3% rocha; deserto: 4% cacto e 8% rocha). Ficam excluídos o mar, a praia, os lagos, a zona a menos de 3.4 u das estradas e a menos de 9 u dos faróis, e o ponto de partida.
- **Desenho:** um `InstancedMesh` por tipo, ou seja, 4 draw calls para ~800 objetos. Modelos low-poly feitos de primitivas juntas com `mergeGeometries` (cor por peça). Escala e rotação aleatórias e ±12% de brilho por instância. A injeção de luz do planeta passou a aplicar a `instanceMatrix` (sem ela, a posição no mundo das instâncias estava errada).
- **Colisão:** cada objeto é um círculo na esfera. Contacto quando `ângulo·R < r_carro + r_objeto`; o teste rápido `a·b > cos(d/R)` dispensa o `acos` nos ~800 objetos. Compara-se a penetração na posição candidata com a da posição atual: se aumenta, o carro está a ir contra o objeto.
  - **De frente** (`fwd·n > 0.6`, com n a direção carro→objeto no plano tangente): ressalto, a velocidade inverte e perde 70%, e a câmara treme.
  - **De raspão:** desliza. Tira-se ao deslocamento a componente segundo n, `m' = m − (m·n)·n`, e o carro contorna o objeto.
- **Correu mal 1:** com a direção proporcional à velocidade, encostado a uma árvore (v ≈ 0) o carro não conseguia virar. Agora há aderência mínima enquanto se acelera (0.35, ou 0.6 em contacto).
- **Correu mal 2:** a primeira versão do deslizamento multiplicava a velocidade por 0.55 **em cada frame** de contacto. A 120 fps, o carro ficava a rastejar a ~0.5 km/h encostado à árvore. É um erro clássico de dependência do framerate. Agora há uma perda forte só na primeira frame do toque e, depois, fricção contínua `exp(−3·dt·|fwd·n|)`. Tempo para sair de uma árvore de frente (acelerar + virar): ~1.6 s.
- Testes automáticos (velocidade a cada 0.2 s): contra a floresta 33 → 2 km/h no choque; na planície, 47 km/h na estrada, 33 fora dela, 0 na margem do mar.
- Medição: GPU 2.3-2.7 ms (+~37k triângulos; total ~212k por frame).
- Limitação: o Sky atravessa as árvores (não tem colisão; segue um ponto atrás do carro).
- Capturas:

  <img src="screenshots/2026-12-03-v1.3-floresta-orbita.png" alt="v1.3 floresta orbita" title="v1.3 floresta orbita" width="380"> <img src="screenshots/2026-12-03-v1.3-colisao-arvores.png" alt="v1.3 colisao arvores" title="v1.3 colisao arvores" width="380"> <img src="screenshots/2026-12-03-v1.3-planicie.png" alt="v1.3 planicie" title="v1.3 planicie" width="380">

## Fase 1 · v1.4 rotundas nas zonas
- Problema (visto por mim): as estradas eram arcos retos que terminavam todos no centro do farol. As fitas sobrepunham-se com cantos e traços cruzados.
- Solução: **uma rotunda por zona.** Anel de asfalto entre r = 2.6 e 5.4 u, traço circular a meio (r = 4.0) e ilha central elevada 0.15 u com lancil claro. As estradas são cortadas no anel (a amostra só entra se `d·centro < cos((5.4−0.5)/R)`), por isso a ligação passa a ser feita pela curva da rotunda.
- Geometria: um ponto a distância r e ângulo θ do centro c é `normalize(c + (e1·cos θ + e2·sin θ)·r/R)`, com e1, e2 a base do plano tangente em c (para r ≪ R o erro é desprezável). Anéis de 48 segmentos, cada vértice à altura do terreno; topo da ilha em leque a partir do centro.
- A ilha é um obstáculo (r = 2.4): o carro contorna a rotunda e não sobe para cima do monumento. O anel tem amostras de estrada, por isso conta como asfalto (velocidade máxima).
- A ilha fica livre para um **monumento próprio de cada projeto**, em substituição dos pilares laranja iguais (proposta em discussão).
- Ajustes: o anel laranja passou para o rebordo da ilha; a chegada do teletransporte é 8.5 u antes do centro a 4 u/s, para parar fora da rotunda.
- Capturas:

  <img src="screenshots/2026-12-03-v1.4-rotundas-antes-depois.png" alt="v1.4 rotundas antes depois" title="v1.4 rotundas antes depois" width="380">

## Fase 1 · v1.5 monumentos com identidade de cada projeto
- Os pilares laranja iguais deram lugar a **um monumento animado por projeto**, na ilha da rotunda (`apps/web/src/landmarks.js`). Tudo procedural (primitivas, `LatheGeometry`, `ExtrudeGeometry`), sem modelos nem logótipos de terceiros. Proposta discutida e aprovada por mim.
  - **InkFlow CRM:** gota de tinta gigante feita por revolução de um perfil em lágrima (`x = sin t · sin(t/2)`, `y = cos t`: o fator sin(t/2) afina o topo em bico). Flutua e roda; 3 gotas caem para um tinteiro com `y = y0 − ½·g·τ²` (aceleração constante); máquina de tatuar estilizada ao lado.
  - **Lumen Finance:** 7 barras luminosas com a base em y=0 (escalar em y = crescer do chão). Altura = tendência a subir + duas sinusoides de frequências diferentes (menos periódico, mais "mercado"), mais uma linha pelos topos. Roda devagar para se ler de qualquer lado.
  - **Elite InsurTech:** fatura com "texto" nas duas faces, laser de OCR a varrer de cima a baixo e um visto verde que aparece (easeOutBack) quando o carro chega a menos de ~7 u.
  - **Zürich Energy Forecast:** 3 turbinas eólicas a rodar a velocidades diferentes e a curva de previsão a desenhar-se no ar. Truque: o `TubeGeometry` indexa os triângulos por segmento ao longo do caminho, por isso `setDrawRange(0, k·radiais·6)` mostra o tubo até à fração k do comprimento.
  - **OnlyDevs:** banca com toldo às riscas, caixas de envio e uma t-shirt (silhueta 2D extrudida) num cabide a rodar, com `</>` em néon feito de barras.
  - **Destino por visitar:** balão de ar quente por revolução, com gomos às riscas (cor por face consoante o ângulo `atan2(z, x)` do centro da face), cordas de amarração atualizadas todas as frames e uma placa de direções ("Mestrado", "Brasil", "?") com o texto desenhado num canvas 2D (fonte do sistema).
- Identidade comum: anel laranja na ilha e luz laranja. O pilar passou a ser um **feixe com shader próprio**, cujo alfa é `smoothstep(32, 60, distância à câmara) · (1 − y)^1.5`. É invisível de perto (a câmara anda a ~21 u do carro) e vê-se de longe e da órbita, desvanecendo para o alto.
- Monumentos à escala 1.3 (em tamanho 1 ficavam pequenos à distância da câmara).
- **Correu mal (estrada no deserto):** apareciam "dentes" escuros na berma, porque nas encostas das dunas o terreno rompia pela beira da estrada (a altura do tabuleiro só era calculada no eixo). Correção com uma propriedade do círculo máximo: a direção lateral é constante ao longo de todo o arco, igual à normal do plano `a × b`. As bordas ficam em `d ± n·1.6/R` e o tabuleiro fica acima de `max(eixo, borda esq., borda dir.)`.
- Medição: GPU 2.1-2.7 ms (+~5k triângulos).
- Capturas:

  <img src="screenshots/2026-12-03-v1.5-monumentos-planicie.png" alt="v1.5 monumentos planicie" title="v1.5 monumentos planicie" width="380"> <img src="screenshots/2026-12-03-v1.5-monumentos-floresta.png" alt="v1.5 monumentos floresta" title="v1.5 monumentos floresta" width="380"> <img src="screenshots/2026-12-03-v1.5-monumentos-deserto.png" alt="v1.5 monumentos deserto" title="v1.5 monumentos deserto" width="380"> <img src="screenshots/2026-12-03-v1.5-feixes-orbita.png" alt="v1.5 feixes orbita" title="v1.5 feixes orbita" width="380"> <img src="screenshots/2026-12-03-v1.5-berma-dunas-antes-depois.png" alt="v1.5 berma dunas antes depois" title="v1.5 berma dunas antes depois" width="380">

## Fase 1 · v1.6 câmara livre (rodar e zoom) com regresso automático
- Arrastar com o rato (botão esquerdo ou direito) roda a câmara à volta do carro (ou do Sky, na câmara C); a roda do rato faz zoom (0.3× a 2.5×). Quando o carro anda (|v| > 1 u/s) ou durante uma viagem pelo portal, a câmara volta sozinha para trás do carro, como na câmara de seguimento.
- **Coordenadas esféricas à volta do foco:** o vetor foco→câmara `o` decompõe-se em vertical `v = o·dir` e horizontal `h = o − v·dir`; elevação `φ = atan2(v, |h|)`, rumo = direção de h, distância L = |o|. Arrastar soma a φ (limitado a [0.12, 1.45] rad, nunca por baixo nem exatamente na vertical) e roda h em torno de dir; a roda multiplica L por `exp(0.001·deltaY)`, o que torna o zoom simétrico (aproximar e afastar o mesmo número de cliques volta ao início).
- **Regresso:** com o carro em andamento, os desvios decaem com `exp(−3·dt)` (o zoom com `exp(−2·dt)`), independentemente do framerate. O rumo é primeiro embrulhado em (−π, π] com `atan2(sin, cos)`, para voltar pelo lado mais curto e não dar uma volta inteira.
- Proteção: a câmara nunca fica abaixo do terreno (+1.2 u). Na vista orbital (V), a roda afasta ou aproxima a órbita: `R·(1.6 + 1.4·zoom)`, que é 3R com zoom 1 e nunca entra no planeta.
- Capturas:

  <img src="screenshots/2026-12-03-v1.6-camera-rodar.png" alt="v1.6 camera rodar" title="v1.6 camera rodar" width="380"> <img src="screenshots/2026-12-03-v1.6-camera-zoom-regresso.png" alt="v1.6 camera zoom regresso" title="v1.6 camera zoom regresso" width="380">

## Fase 1 · v1.7 carro novo: muscle car vermelho com partes pretas
- O que pedi: um carro "tipo Camaro", vermelho com partes pretas. Fiz um modelo **original**, inspirado no estilo dos muscle cars (capô comprido, traseira curta, riscas duplas), **sem emblemas nem a forma exata de nenhum carro real**, para respeitar a regra de autoria. Tudo procedural.
- **Carroçaria:** perfil lateral 2D (`Shape`) com as cavas das rodas recortadas por arcos (`absarc` de π a 0 no sentido dos ponteiros, que passa pelo topo da roda), extrudido pela largura com chanfro (`ExtrudeGeometry`, bevel 0.05) para arredondar as arestas. O Shape vive em XY e é extrudido em +Z; `rotateY(−π/2)` leva (x, y, z) → (−z, y, x), ou seja, o x do perfil passa a ser o comprimento do carro e a extrusão a largura.
- **Habitáculo:** segundo perfil extrudido, mais estreito, preto brilhante (vidros fumados e tejadilho). Peças pretas: riscas no capô (inclinadas pelo ângulo do capô, `atan2(Δy, Δz)`) e na mala, grelha, splitter, painel traseiro, embaladeiras, spoiler e espelhos. Faróis e farolins emissivos.
- **Rodas:** pneu, jante e raios. **Giram** pelo ângulo = distância percorrida / raio do pneu (0.37), sem escorregar. As da frente estão num pivô e **viram** até ±0.4 rad com a direção (suavizado).
- Raio de colisão 1.2 → 1.25 (o carro novo tem ~3.1 × 1.6 u).
- **Correu mal 1:** o vermelho saía bordeaux escuro. Com `metalness 0.45` e sem mapa de ambiente, um material metálico quase não tem componente difusa e escurece à noite. Baixei para 0.1, com um emissivo vermelho muito fraco.
- **Correu mal 2:** de frente, a entrada de ar do capô juntava-se às duas riscas e formava um "H". Tirei a entrada de ar.
- Capturas:

  <img src="screenshots/2026-12-03-v1.7-carro-antes-depois.png" alt="v1.7 carro antes depois" title="v1.7 carro antes depois" width="380"> <img src="screenshots/2026-12-03-v1.7-carro-frente.png" alt="v1.7 carro frente" title="v1.7 carro frente" width="380"> <img src="screenshots/2026-12-03-v1.7-carro-janela-larga.png" alt="v1.7 carro janela larga" title="v1.7 carro janela larga" width="380">

## Fase 1 · v1.8 luzes de marcha-atrás
- Duas luzes brancas no painel traseiro e um `SpotLight` virado para trás (alcance 10 u), que ilumina o chão atrás do carro.
- Acendem quando o carro anda para trás (`v < −0.1`) **ou** quando se carrega em S com o carro (quase) parado (`v ≤ 0.1`), que é o momento em que se "mete a marcha-atrás" (antes de começar a recuar). Ao travar em andamento para a frente não acendem.
- Fade exponencial (`rev += (alvo − rev)·(1 − e^(−20·dt))`, ~0.1 s): a cor do material é interpolada entre cinzento-apagado e branco, e a intensidade do foco vai de 0 a 30.
- Capturas:

  <img src="screenshots/2026-12-03-v1.8-luzes-marcha-atras.png" alt="v1.8 luzes marcha atras" title="v1.8 luzes marcha atras" width="380">

## Fase 1 · v1.9 luzes de travão
- Os farolins passaram a ter dois níveis: **presença** (vermelho suave, sempre acesos à noite) e **travão** (vermelho forte), mais um `PointLight` vermelho atrás (alcance 5 u) que tinge o chão ao travar.
- Travar = carregar em S com o carro a andar **para a frente** (`v > 0.1`). Com o carro parado ou a recuar, o S passa a ser marcha-atrás e acendem as luzes brancas (v1.8). Por isso as duas luzes nunca acendem ao mesmo tempo.
- Mesmo fade exponencial das luzes de marcha-atrás (~0.1 s); as duas foram juntas numa só função, `_animateLights`.
- Capturas:

  <img src="screenshots/2026-12-03-v1.9-luzes-travao.png" alt="v1.9 luzes travao" title="v1.9 luzes travao" width="380">

## Fase 1 · v2.0 Farol dos Contactos (redes sociais)
- Pergunta minha: onde pôr as redes sociais (GitHub, Instagram, YouTube) de forma natural? Proposta aprovada: um **farol numa ilha no polo norte**. O polo era mar, entre os três continentes, e vê-se bem da órbita. A metáfora encaixa: as zonas são "faróis" de projetos e este é o farol para falar comigo.
- Ilha = 4.º "continente" pequeno (r = 13°) com o mesmo sistema de continentalidade; ponte a partir da InkFlow (Planície). Os contactos vivem em `content/zones.json` como mais uma zona com uma lista `links` (fonte única: API e fallback); a tecla **7** viaja até lá.
- **Farol:** tronco de cone com 6 riscas laranja/creme (cor por face consoante a altura do centro da face), varanda, lanterna emissiva e cúpula. **Dois fachos** a rodar (~7.9 s por volta): cones abertos com o bico na lanterna (`translate(0, −L/2)` + `rotateZ(π/2)`), em mistura aditiva; o alfa desvanece ao longo do facho (`uv.y` do cone: 1 no bico, 0 na base) e perto da câmara.
- **Painéis:** três placas à volta da base, com símbolos **genéricos** desenhados em canvas 2D nas cores de cada rede (`</>`, câmara fotográfica clássica, ▶ num círculo), nome e utilizador. **Não usei os logótipos oficiais** (regra de autoria). O cartão da zona lista os três links clicáveis.
- **HUD:** três ícones SVG (os mesmos símbolos genéricos), sempre clicáveis por baixo do título. Quem avalia chega às redes sem conduzir até ao polo.
- **Correu mal 1:** o shader do facho não compilava. Escrevi `#include <colorspace_fragment>` na mesma linha que o resto do código, e as diretivas do pré-processador do GLSL têm de estar numa linha própria.
- **Correu mal 2:** quando passava pela câmara, o facho ofuscava o ecrã inteiro. Baixei a intensidade, estreitei o cone (raio 2.2 → 1.6) e acrescentei `smoothstep(4, 14, distância à câmara)`.
- **Correu mal 3:** o cartão das zonas já não abria ao chegar pelo portal. Desde as rotundas (v1.4), o carro para a ~6.8 u do centro e o limite era 5 u. Passou para 7 u, o que cobre toda a rotunda.
- Capturas:

  <img src="screenshots/2026-12-03-v2.0-farol-contactos.png" alt="v2.0 farol contactos" title="v2.0 farol contactos" width="380"> <img src="screenshots/2026-12-03-v2.0-ilha-polo-orbita.png" alt="v2.0 ilha polo orbita" title="v2.0 ilha polo orbita" width="380">

## Fase 1 · v2.1 polo norte nevado e modo orbital livre
- **Ilha nevada:** paleta de neve (branco-azulado, mais branco nas zonas altas) e gelo na margem em vez de areia; pinheiros com a copa de cima branca (novo modelo `snowpine`). Raio da ilha 13° → 16° (~11 u): as zonas têm 9 u livres de árvores à volta e, com 13°, a ilha inteira ficava dentro desse raio, sem lugar para pinheiros.
- **A nevar** (`createSnow` em `planet.js`): 1 500 flocos num `Points` com shader próprio, **sem nenhuma atualização no CPU por frame**. Cada floco tem uma direção dentro de uma calote de 16° à volta do polo, uma altura inicial e uma fase. No vertex shader, `h = mod(h0 − 1.3·t, 14)` faz o floco cair e, ao chegar ao chão, reaparecer no topo (neve infinita com o mesmo buffer); há um balanço lateral `tangente · sin(0.9t + fase) · 0.45`. `gl_PointSize ∝ 1/distância` dá a perspetiva e, no fragment, `gl_PointCoord` com `smoothstep` dá um disco suave. Pontos uniformes na calote: `cos(ângulo)` sorteado uniformemente entre cos(16°) e 1 (igual área por faixa, como na espiral de Fibonacci).
- **Modo orbital livre** (botão "◎ órbita livre" no HUD ou tecla **O**; sai com O, V, Esc ou o botão): a câmara orbita o **centro do planeta**, não o carro. A orientação vive num **quaternião** q: posição `q·(0,0,d)`, "cima" do ecrã `q·(0,1,0)`, olha para a origem. Arrastar compõe rotações nos eixos **locais** (`q ← q·R_y(−dx·k)·R_x(−dy·k)`), como uma trackball: chega-se a qualquer ponto, polos incluídos, sem o gimbal lock dos ângulos de Euler. A roda muda d entre 1.5R e 6R. Ao entrar, q é construído a partir da câmara atual (base z = direção centro→câmara, y = "cima" ortogonalizado, x = y×z), por isso a transição é só um afastamento; ao sair, a pose livre mantém-se até a transição de volta para o carro acabar.
- **Correu mal (diagnóstico):** depois de alargar a ilha, o registo de arranque continuava a dizer 590 árvores, como antes, e pensei que os pinheiros nevados não estavam a ser criados. Tentei inspecionar o mundo no browser com `import()` dinâmico, mas o Vite serve o módulo com `?t=` depois do hot reload, por isso era **outra instância** (vazia). Corri então o `scatterProps` real em Node: havia 5 pinheiros nevados e o total era coincidência (a estrada para a ilha encurtou e mudou as exclusões noutros sítios). Subi a probabilidade na ilha de 12% para 30% (→ 14 pinheiros).
- Medição: GPU 2.9-3.2 ms com a neve e o farol em vista.
- Capturas:

  <img src="screenshots/2026-12-03-v2.1-polo-nevado.png" alt="v2.1 polo nevado" title="v2.1 polo nevado" width="380"> <img src="screenshots/2026-12-03-v2.1-orbita-livre.png" alt="v2.1 orbita livre" title="v2.1 orbita livre" width="380">

## Fase 1 · v2.2 terra espalhada pelo globo (tetraedro + dual)
- Problema (visto por mim na órbita livre): os três continentes estavam todos a 25°N e um lado inteiro do globo, o hemisfério sul, era só mar.
- **Passo 1, tetraedro:** os 4 pontos mais afastados possível numa esfera são os vértices de um tetraedro regular inscrito, a 109.47° uns dos outros (`acos(−1/3)`). Um vértice no polo norte (o **Ártico** nevado, r = 35°, com o farol) e três à latitude −15° (Planície, Floresta, Deserto, r = 50°, a 120° de longitude). Distância entre os do sul: `acos(sin²15° + cos²15°·cos120°)` = 113.5° (~9 u de mar).
- **Passo 2, tetraedro dual:** a volta de 360° mostrou 4 grandes triângulos de oceano. Os "buracos" de um arranjo tetraédrico ficam nos **antípodas dos 4 vértices** (os vértices do tetraedro dual): o polo sul e (15°N, lon + 180°) de cada continente do sul. Cada antípoda fica a 180° − 109.47° = 70.5° dos outros três vértices. Lá entraram **três ilhas tropicais** (areia na costa, verde no interior, palmeiras novas: tronco em 3 segmentos inclinados e 6 folhas) e a **Antártida** (nevada, com neve a cair, outro `createSnow` com centro (0,−1,0)).
- **Estradas** (15 troços, 492 m, 11 pontes): o anel entre continentes passa agora pelas ilhas tropicais (Planície → ilha → Floresta, etc.), com uma ponte de cada lado; o Ártico liga-se a InkFlow, Elite e OnlyDevs (pontes de 20-24 m); a Antártida a Lumen, Energy e Destino (9-15 m). As ilhas são "pontos de passagem" (`WAYPOINTS`) com rotunda própria, sem farol. As zonas mudaram de lat/lon para dentro dos novos continentes (o conteúdo não mudou).
- **Correu mal:** com a costa mais recortada, apareciam fragmentos de ponte de 0.5-2 m colados às pontes principais (pequenas cavas junto à costa levantavam a rampa). Limpei as flags "é ponte" ao longo de cada estrada com **morfologia matemática 1D**: *fecho* (preencher buracos < 4 u entre troços de ponte) seguido de *abertura* (apagar troços de ponte < 3 u). Ficaram só as 11 pontes reais.
- Objetos: 539 pinheiros, 85 árvores, 131 pinheiros nevados, 49 palmeiras, 48 cactos, 226 rochas. Medição: GPU 2.4-2.9 ms, ~238k triângulos.
- Capturas:

  <img src="screenshots/2026-12-03-v2.2-globo-antes-depois.png" alt="v2.2 globo antes depois" title="v2.2 globo antes depois" width="380"> <img src="screenshots/2026-12-03-v2.2-globo-0-90.png" alt="v2.2 globo 0 90" title="v2.2 globo 0 90" width="380"> <img src="screenshots/2026-12-03-v2.2-globo-180-270.png" alt="v2.2 globo 180 270" title="v2.2 globo 180 270" width="380">

## Fase 1 · v2.3 Início: ponto de partida fixo com pórtico
- Pedido: um sítio onde o carro aparece sempre que alguém entra no "Fernando OS". Fica a meio da estrada InkFlow ↔ Lumen (Planície), virado para a Lumen: meio do arco = `normalize(a + b)` (o slerp com t = ½ é a bissetriz de a e b), frente = componente tangente de b, `b − (b·meio)·meio`.
- **Pórtico** 3 u à frente do carro (`buildStartGate` em `landmarks.js`): dois pilares fora da faixa com frisos de néon laranja, viga, e letreiro em néon de terminal desenhado em canvas (`fernando@os` / `~/world-tour`) com um **cursor a piscar** (duas texturas trocadas a cada 0.5 s). Os pilares são obstáculos; o carro passa por baixo. Orientado com a mesma base do carro (z = −frente, y = cima local, x = y × z).
- **Tecla H:** volta ao Início pelo portal, com **pose exata** (`teleport.start(car, alvo, { dir, fwd })`: chega parado, na posição e direção do Início). O `?at=` continua a sobrepor-se ao Início, para screenshots.
- **Correu mal 1:** a sair de uma zona pela tecla H, o carro estava virado para a ilha da rotunda; o portal abria do outro lado e o carro ficava parado contra a ilha até ao timeout de 3 s. Agora salta logo que bate em algo durante a aproximação (ou ao fim de 1.6 s).
- **Correu mal 2:** durante as viagens o HUD mostrava "0k tri": com o passe do portal há dois renders por frame e o reset automático das estatísticas deixava só o do passe de ecrã (2 triângulos). `renderer.info.autoReset = false` + `reset()` uma vez por frame.
- Capturas:

  <img src="screenshots/2026-12-03-v2.3-inicio-portico.png" alt="v2.3 inicio portico" title="v2.3 inicio portico" width="380">

## Fase 1 · v2.4 passaporte com carimbos
- Em vez de "MISSION PASSED" (uma frase do GTA; só a mecânica é inspiração), um **passaporte**, que encaixa no conceito World Tour: cada monumento é um carimbo. Ficar ~0.8 s numa zona (< 7 u, a rotunda inteira) carimba o passaporte; passar a correr sem querer não conta.
- **Carimbos desenhados em canvas 2D** (`apps/web/src/passport.js`): tinta e forma próprias por projeto (círculo, retângulo arredondado, octógono), moldura dupla, símbolo do monumento (gota, barras com tendência, fatura com visto, turbina, t-shirt com `</>`, balão, farol), nome, data da visita e "FERNANDO OS · WORLD TOUR". Nos circulares, o nome está em arco: cada letra é desenhada depois de `rotate(a + π/2)` à volta do centro. Cada carimbo está ligeiramente torto (ângulo derivado de um hash do id). **Borracha gasta:** 260 pequenos furos com `globalCompositeOperation = 'destination-out'` (apagam a tinta), posições de um PRNG com semente = hash do id, por isso o mesmo carimbo sai sempre igual.
- **Animação** (CSS keyframes): o carimbo cai grande e rodado (escala 2.6, −28°) e "bate" no tamanho final com um pequeno ressalto (0.92 → 1.04 → 1), fica ~1.4 s e desaparece; o botão do passaporte pulsa.
- **Passaporte** (botão ou tecla P): grelha com os 7 espaços (os por visitar com "?"), contador X/7 e "recomeçar viagem". **7/7** → ecrã "Volta ao mundo completa" com os 7 carimbos e os links de contacto (mostrado uma vez).
- Progresso no `localStorage` (conveniência por visitante; dentro de try/catch, porque pode não estar disponível, por exemplo numa janela privada, e aí o jogo funciona na mesma, só não guarda).
- Teste automático: limpar o progresso, visitar as 7 zonas com as teclas 1-7, confirmar o painel a 4/7 e o ecrã final a 7/7; sem erros na consola.
- Capturas:

  <img src="screenshots/2026-12-03-v2.4-carimbo.png" alt="v2.4 carimbo" title="v2.4 carimbo" width="380"> <img src="screenshots/2026-12-03-v2.4-passaporte.png" alt="v2.4 passaporte" title="v2.4 passaporte" width="380"> <img src="screenshots/2026-12-03-v2.4-volta-completa.png" alt="v2.4 volta completa" title="v2.4 volta completa" width="380">

## Fase 1 · v2.5 som procedural (Web Audio)
- `apps/web/src/audio.js`: **todo o som é sintetizado** com a Web Audio API, sem ficheiros de áudio (nada a licenciar). Grafo: fontes (osciladores, ruído branco em buffer de 2 s em ciclo) → filtros biquad → ganhos → master. Os parâmetros mudam com `setTargetAtTime(alvo, agora, τ)`, uma aproximação exponencial ao alvo; saltos bruscos de amplitude ouvem-se como estalidos.
- **Motor:** dente de serra + quadrado uma oitava abaixo → passa-baixo (Q=4). Frequência `f = (38 + 6.5·|v|)·(1.12 com turbo)` Hz; o corte do filtro abre com a velocidade e o acelerador; o volume sobe com ambos.
- **Ambiente por bioma** (bioma e distância à costa amostrados 4×/s com `biomeAt`):
  - vento = ruído num passa-banda (~450 Hz, frequência e nível a oscilar lentamente), forte nos polos e no deserto;
  - ondas = ruído num passa-baixo de 520 Hz com ondulação `sin²(0.78t)` (período ~8 s), nível ∝ proximidade da costa (ou máximo numa ponte);
  - grilos na planície (3 pulsos a ~4.6 kHz) e pássaros na floresta e nas ilhas tropicais (varrimentos rápidos 2-4 kHz para cima, às vezes duplos), agendados a intervalos aleatórios.
- **Efeitos:** choque (ruído grave + "thump" de 90 → 40 Hz, intensidade ∝ velocidade do impacto, intervalo mínimo de 0.3 s); portal (ruído num passa-banda a varrer 200 → 3000 Hz ao partir e 3000 → 200 ao chegar); carimbo ("thunk" 170 → 55 Hz + estalido agudo). Cada efeito tem um envelope: rampa linear de subida e descida exponencial até 0.0001 (uma exponencial não pode chegar a 0).
- **Regras do browser:** o `AudioContext` só pode tocar depois de um gesto do utilizador, por isso arranca na primeira tecla ou clique. Pausa quando o separador fica escondido (`visibilitychange`). Botão "♪ som" e tecla **M** para silenciar (preferência guardada).
- **Verificação objetiva** (não é possível ouvir num teste automático): um analisador (`AnalyserNode`) ligado ao destino mede o nível RMS. Parado 0.020, a acelerar 0.034, silenciado 0.000, portal 0.034, floresta 0.018. O timbre e a mistura ficaram para afinar de ouvido.
- Capturas:

  <img src="screenshots/2026-12-03-v2.5-hud-som.png" alt="v2.5 hud som" title="v2.5 hud som" width="380">

## Fase 1 · v2.6 desempenho: níveis de qualidade, qualidade automática e testes automáticos
- **Medir o pior caso:** Chrome com **SwiftShader** (WebGL em CPU), como substituto de um portátil fraco. Com a qualidade "alta" de sempre: **3.9 fps**. (A 1.ª leitura, 0.2 fps, era sobretudo a compilação dos shaders nos primeiros segundos; é preciso aquecer antes de medir.)
- **Isolar o custo** com `?off=` (desliga partes da cena), SwiftShader 1280×720, ms/frame: tudo 210 · sem luzes 155 · sem pelo 208 · sem água 223 · sem objetos 209 · sem nada disto 82. Conclusões: (1) **as luzes são a parte mais cara**, porque cada PointLight/SpotLight entra no shader de todos os `MeshStandardMaterial` e é calculada em cada píxel (havia 7 luzes das zonas + 3 do carro); (2) mesmo sem nada disto ficam 82 ms, ou seja, o custo de base é o **preenchimento** (nº de píxeis × custo por píxel).
- **Níveis** (`apps/web/src/quality.js`):
  - **alta:** DPR ≤ 2, 32 cascas, todas as luzes, neve, MSAA 4× no passe do portal;
  - **baixa:** escala 1, 12 cascas, sem as luzes das zonas, sem MSAA;
  - **mínima:** escala de render 0.6 (o canvas é desenhado com 60% da resolução e esticado: ~2.8× menos píxeis), 4 cascas, só o farol do carro, sem neve.
  Mudar o nº de luzes obriga o three a recompilar os materiais (uma pausa só na mudança de nível).
- **Qualidade automática:** janela de 2 s de tempos de frame **reais** (não o dt limitado a 50 ms usado na física); se a **mediana** dos fps < 40, desce um nível e espera 3 s. A mediana ignora picos isolados (compilação de um shader) melhor do que a média. **Só desce**: subir sozinha podia criar um ciclo sobe-desce. `Q` alterna à mão (e desliga o automático); `?q=` força um nível.
- **Resultados** (1280×720):

  | | alta | baixa | mínima | automático |
  |---|---|---|---|---|
  | SwiftShader (CPU) | 3.9 fps | 11.8 fps | **21.7 fps** | **21-23 fps** (desce sozinho em ~10 s) |
  | RTX 5060 Ti | 120 | 120 | 120 | 120, fica em "alta" |

  No pior caso ficou **5.6× mais rápido**, e a v0.1 (muito mais simples) fazia 23 fps no mesmo cenário. Arranque: ~1.8-2.2 s (o terreno, as estradas e os objetos são gerados no browser).
- **Testes unitários** (`npm test`, `node:test`, sem dependências nem browser; 20 testes em ~0.2 s): relevo limitado (±3% de R, lição v0.8/v0.9), proporção terra/mar, mar entre os continentes, terra em todos os hemisférios, zonas em terra firme, estrada nunca abaixo do terreno e sempre em ponte sobre o mar, nenhum fragmento de ponte < 3 u, todas as zonas ligadas, conteúdo válido (ids únicos, https), consulta de colisão, **movimento na esfera** (após 3000 passos `|dir| = |fwd| = 1` e `dir·fwd < 1e−9`), velocidade máxima em estrada, o carro nunca atravessa uma árvore nem entra na água, luzes de travão e marcha-atrás, presets de qualidade e a lógica da qualidade automática (desce a 20 fps, não desce a 60 fps nem com um pico isolado).
- **Teste ponta-a-ponta + benchmark** (`npm run test:e2e`): build, `vite preview`, Chrome do sistema via `playwright-core` (sem descarregar browsers). Verifica arranque, fps, volta ao mundo pelas teclas 1-7 até ao passaporte 7/7 e ao ecrã final, Q, órbita livre, ausência de erros, e em SwiftShader que a qualidade automática desce e fica ≥ 12 fps. **9/9 OK**; relatório em `docs/perf/e2e-report.json`.
- **Correu mal (nos testes):** dois testes do carro falharam à primeira. O carro estava certo; os testes não. A partir do Início, a direito, o carro chega em ~13 u à ilha da rotunda da Lumen (a estrada leva ao centro da rotunda) e bate nela, como deve; o mesmo de marcha-atrás com a InkFlow. Reduzi a duração para ficar antes das rotundas. O teste de colisão usava um ponto ao lado do centro de uma zona, onde a ilha da rotunda também é obstáculo.
- Build: three.js separado num chunk próprio (`manualChunks`), que fica em cache entre versões. Separar não fez desaparecer o aviso de "chunk > 500 kB": o próprio three tem ~520 kB minificado (~130 kB gzip). Subi o limite do aviso para 800 kB, com a razão num comentário.

## Fase 1 · v2.7 Cozinha do Chef
- A minha história de ex-chef como 8.º destino (tecla **8**, 8.º carimbo), na ilha tropical a leste (15°N, 90°E), que já tinha rotunda e pontes para a Planície e a Floresta (o ponto de passagem `isl-e` deu lugar à zona `kitchen`).
- **Monumento** (`kitchen` em `landmarks.js`): fogão com chama (8 cones emissivos laranja/azul com escala a tremeluzir, `|sin(9t + fase)|`), tacho por revolução (`LatheGeometry` de um perfil com rebordo) com "sopa" emissiva, **vapor** (`Points` com shader: `h = mod(h0 + 0.7t, 2.4)`, o raio abre com a altura, o alfa desvanece no topo) e um chapéu de chef (cilindro + "nuvem" de 5 esferas) a flutuar.
- **As tecnologias são os ingredientes:** cubos com o nome (canvas) a descer numa espiral `ângulo = 4π·τ`, `raio = 1.6(1−τ)+0.2`, `altura = 1.95 + 1.8(1−τ²)` (τ = fase, o "τ²" acelera a queda no fim), encolhem ao cair na sopa e voltam a aparecer em cima.
- **Cartão em forma de receita** ("Full Stack à Fernando"): base, cozinha (back-end), empratamento (front-end), despensa (dados e ML) e sobremesa (produto), com as tecnologias dos projetos. Conteúdo em `content/zones.json` (campo `recipe`). O texto foi escrito a partir das stacks; a data foi entretanto confirmada (2014).
- **Som:** chiar da frigideira, ruído num passa-alto de 2.5 kHz com o ganho a saltar aleatoriamente todas as frames (`0.025 + 0.05·rand³`; o cubo faz os estalidos raros e fortes), com nível ∝ proximidade da cozinha.
- **Layout:** a receita é alta e tapava o monumento. Em ecrãs largos (≥ 16:10, como a minha janela), os cartões passam para a direita, por baixo das estatísticas. A linha de ajuda foi encurtada (ocupava duas linhas). O ecrã final passou a calcular o "N/N destinos" (estava "7/7" escrito à mão no HTML).
- Testes: o e2e passou a contar os destinos (espaços no passaporte) em vez de assumir 7. `npm test` 20/20, `npm run test:e2e` 9/9 (volta completa 8/8; SwiftShader 21.5 fps em qualidade mínima automática).
- Capturas:

  <img src="screenshots/2026-12-03-v2.7-cozinha-do-chef.png" alt="v2.7 cozinha do chef" title="v2.7 cozinha do chef" width="380"> <img src="screenshots/2026-12-03-v2.7-cozinha-16x9.png" alt="v2.7 cozinha 16x9" title="v2.7 cozinha 16x9" width="380">

## 2026-12-08 · v2.8 ecrã de arranque final
- O arranque passou de três linhas fixas com `setTimeout` a um **arranque a sério do "Fernando OS"**: logótipo ASCII, **passos reais com o tempo medido de cada um** (gerar o planeta, carregar destinos, pavimentar estradas, construir o início, plantar árvores, compilar shaders) e uma barra de progresso. Entre passos espera-se por uma frame (`requestAnimationFrame` + `setTimeout 0`), para o browser pintar o texto antes do trabalho pesado seguinte.
- **Passo novo: pré-compilar os shaders** com `renderer.compileAsync(scene, camera)`, já com as luzes finais da qualidade escolhida. Antes, cada material compilava na primeira frame em que aparecia e o jogo engasgava logo ao arrancar (muito visível em máquinas fracas); agora isso acontece durante o carregamento.
- **"▶ entrar no Fernando OS"** (botão ou qualquer tecla), com o resumo dos controlos. O gesto do utilizador é obrigatório para os browsers deixarem tocar som, por isso entrar também desbloqueia o áudio e toca o acorde de arranque (3 notas ascendentes, onda triangular). Os testes automáticos entram sozinhos (o Playwright marca `navigator.webdriver`); `?autostart=0` força o ecrã, `?autostart=1` salta-o.
- Responsivo: o logótipo escala com `clamp(7px, 1.55vw, 14px)` e a lista de controlos passa a uma coluna em ecrãs estreitos (testado a 390 px de largura).
- Tempos medidos (dev server, RTX 5060 Ti): planeta ~150 ms, destinos ~17 ms, estradas ~15 ms, início ~2 ms, árvores ~35 ms, shaders 14-80 ms; total ~0.4 s com cache e ~1.3 s a frio.
- Testes: o e2e verifica o fluxo completo (`?autostart=0` → 7 passos ✓ → Enter → jogo). `npm test` 20/20, `npm run test:e2e` **10/10**.
- Capturas:

  <img src="screenshots/2026-12-08-v2.8-ecra-arranque.png" alt="v2.8 ecra arranque" title="v2.8 ecra arranque" width="380"> <img src="screenshots/2026-12-08-v2.8-ecra-arranque-telemovel.png" alt="v2.8 ecra arranque telemovel" title="v2.8 ecra arranque telemovel" width="380">

## 2026-12-08 · notas técnicas dos destaques
- Notas técnicas dos três destaques em `docs/notas/`: movimento na esfera, portal e pelo do Sky. Cada uma tem como funciona, parâmetros e porquê, o que falhou e medições, com os números tirados deste diário e dos testes.
- O conteúdo é meu (vem deste diário); a redação e a formatação tiveram o apoio do Claude e foram revistas por mim (ver `docs/CREDITS.md`).

## 2026-12-08 · v2.9 minimapa a sério (mar, biomas, estradas)
- O radar (pontos sobre fundo escuro) passou a **minimapa**: vista de cima à volta do carro com mar (escuro no fundo, mais claro junto à costa), praias, biomas, lagos, estradas, rotundas e pontes (castanho), mais os destinos, o carro e o norte.
- **1) Mapa do mundo pré-pintado no arranque** (`minimap.js`, novo passo "a desenhar o mapa", ~0.3 s): imagem **equiretangular** 768×384 (x = longitude, y = latitude) pintada com as mesmas funções do terreno. Para a cor basta o bioma e a continentalidade `s`; o `heightAt` (que volta a chamar o `biomeAt`) só é usado na floresta, para os lagos interiores, o que reduziu o custo de 505 para ~250 ms. As estradas são desenhadas por cima como uma elipse por amostra; numa equiretangular, 1 u na direção leste-oeste ocupa `1/cos(latitude)` vezes mais píxeis, por isso o raio horizontal é dividido por `cos(lat)`.
- **2) Projeção azimutal equidistante centrada no carro** (frente para cima), recalculada só quando o carro se mexe: para cada píxel (u, v) do minimapa (120×120, ~34 u de raio), `ρ = |(u,v)|/R` e `d = dir·cos ρ + (u·right + v·fwd)·sin ρ/|(u,v)|`. A direção d passa a (lat, lon) e indica o píxel a ler no mapa. As distâncias a partir do carro são exatas.
- Por cima: destinos (os que estão fora do alcance ficam na borda, mais pequenos, a indicar a direção; o mais próximo pulsa), o carro (triângulo com contorno), o **N** (o eixo +Y projetado no plano tangente) e a etiqueta "destino · distância".
- Medições: arranque ~0.75-0.8 s (era ~0.4 s com cache); `npm test` 20/20, `npm run test:e2e` 10/10; SwiftShader 21.9 fps em qualidade mínima (igual à v2.8, logo o minimapa, 14 400 píxeis calculados no CPU por frame em movimento, não tem impacto mensurável; o custo exato por frame não foi medido).
- Capturas:

  <img src="screenshots/2026-12-08-v2.9-minimapa.png" alt="v2.9 minimapa" title="v2.9 minimapa" width="380">

## 2026-12-08 · v3.0 Início numa ilha: parque de estacionamento com garagem
- O que pedi: começar numa ilha, não a meio de duas zonas, num parque/garagem com malas, coisas de cozinha e peças de código, sem rotunda de colisão. A **ilha tropical a oeste** (15°N, 330°), que já tinha estradas para o Deserto e a Planície, passou a ser o Início: em vez de rotunda, um **parque de estacionamento** (disco pavimentado de raio 8, sem ilha central, com amostras de estrada em grelha para o carro saber que está em asfalto). O pórtico a meio da estrada foi removido.
- **Recheio** (`buildStartBase` em `landmarks.js`): garagem aberta com o letreiro em néon `fernando@os ~/world-tour` (cursor a piscar) e bancada com portátil (código no ecrã, canvas); lugares marcados; malas de viagem empilhadas; frigideira gigante, tacho, colher de pau e faca de chef; peças de código em néon `{ }`, `</>` e `;`; cones na saída. Paredes e objetos grandes são obstáculos.
- **Curvatura:** num parque com 8 u de raio, a superfície do planeta "desce" `r²/(2R)` = 64/80 = 0.8 u na borda (a flecha). Montado num plano, o que está à volta ficaria a flutuar, por isso cada objeto é **assente no seu próprio ponto da esfera**, com o seu "cima" local e a direção "frente" projetada no plano tangente desse ponto.
- **Correu mal 1:** na 1.ª versão a garagem ficava atrás do carro e a câmara de seguimento (atrás e acima) via o telhado da garagem em vez do carro. A garagem passou para o lado, aberta para o carro.
- **Correu mal 2:** o carro apontava para o espaço **entre** as duas estradas; quem carregava em W sem virar ia direito à praia e parava na água. A "frente" do parque passou a ser a estrada para a InkFlow (W a direito → estrada → Planície); o resto foi arrumado fora dos dois corredores (a outra estrada sai a −121°).
- **Correu mal 3** (visto por mim): as estradas não estavam ligadas ao parque. A fita acaba num corte reto e a borda do parque é curva, por isso ficavam buracos triangulares nos cantos. A estrada passou a entrar 2.5 u no parque (o corte fica sobre o pavimento) e o pavimento do parque fica 3 cm abaixo da estrada, para não haver z-fighting onde se sobrepõem.
- Testes: `npm test` 20/20, `npm run test:e2e` 10/10; teste manual automatizado: W a direito sai do parque pela estrada até 47 km/h; H volta à garagem.
- Capturas:

  <img src="screenshots/2026-12-08-v3.0-inicio-parque.png" alt="v3.0 inicio parque" title="v3.0 inicio parque" width="380"> <img src="screenshots/2026-12-08-v3.0-inicio-vista-de-cima.png" alt="v3.0 inicio vista de cima" title="v3.0 inicio vista de cima" width="380">

## 2026-12-08 · v3.1 cartão do projeto com Enter
- O que pedi: ao chegar a um monumento, poder abrir um cartão mais completo, com o link online e o do GitHub quando existem. Antes, o cartão aparecia sozinho ao passar e desaparecia ao sair; tinha pouco espaço e, ao lado do monumento, não convidava a ler.
- **Duas fases:** ao entrar na rotunda (< 7 u) aparece uma **faixa pequena** (nome, frase, `Enter · ver projeto`, com a tecla a pulsar) que sai com o carro, como antes. **Enter** (ou tocar na faixa, em ecrãs táteis) abre o **cartão completo** por cima do jogo: "destino N de 8", descrição, papel, data, tecnologias e botões **ver online** e **código no GitHub**, cada um só se existir. Sem nenhum dos dois aparece "projeto privado". Contactos e Cozinha usam o mesmo cartão (redes sociais / receita). Esc ou Enter fecham; o carro fica parado (as teclas são largadas ao abrir e ignoradas com o cartão aberto).
- **Carimbo ao abrir o cartão** (antes: 0.8 s dentro da rotunda). "Visitar" passa a ser ver mesmo o projeto, não só passar perto. O carimbo "bate" por cima do cartão, como num documento.
- Conteúdo: `content/zones.json` ganhou `github` (separado de `url`; o Zürich Energy tinha o GitHub no `url`) e `about` (descrição). Nesta versão as descrições eram rascunhos feitos só a partir da frase, da stack e do papel; na v3.2 foram substituídas pelos textos do meu site.
- **Correu mal:** a animação do carimbo ficou primeiro **por baixo** do cartão (z-index 7 contra 20 da camada do cartão), por isso o carimbo saía mas não se via. Subiu para cima de tudo; a legenda "· carimbado" fica escondida com o cartão aberto, porque caía por cima do texto.
- Testes: `npm test` 20/20; `npm run test:e2e` 12/12 (novos: o cartão abre com Enter nos 8 destinos; o Energy mostra o botão do GitHub). O teste da volta ao mundo passou a carregar em Enter em cada destino.
- Capturas:

  <img src="screenshots/2026-12-08-v3.1-destino-faixa.png" alt="v3.1 destino faixa" title="v3.1 destino faixa" width="380"> <img src="screenshots/2026-12-08-v3.1-cartao-projeto.png" alt="v3.1 cartao projeto" title="v3.1 cartao projeto" width="380">

## 2026-12-08 · v3.2 cartaz de apresentação, "sobre mim" e ecrãs táteis
- O que pedi: apresentar quem sou logo no início, num cartaz "tipo GTA 6", e mandar quem entra de telemóvel ou tablet (sem teclado para conduzir) para o meu site, iamfernando.dev.
- **Conteúdo tirado do site:** o iamfernando.dev é desenhado no browser (Next.js), por isso uma leitura simples do HTML só devolvia o título. O texto foi lido com o Chrome sem janela (Playwright), incluindo os "view details" de cada projeto. Daí saíram o novo `content/about.json` (nome, papel, bio, stack, CV e redes) e as **descrições reais** dos projetos em `zones.json`, em pt-PT, que substituem os rascunhos da v3.1, mais os repositórios públicos do Lumen (`lumen-finance`) e da Elite (`InsurTech-Project`) e o LinkedIn nos contactos.
- **Cartaz de abertura** (ao entrar, ~6.5 s ou até carregar numa tecla): barras de cinema que entram e saem, o HUD desaparece, e o nome entra da esquerda para a direita com um gradiente de pôr do sol (laranja → magenta → roxo), seguido do papel, da cidade e da frase do site. Inspirado no estilo dos cartazes, sem logótipos, fontes ou imagens de jogos: usa a fonte condensada do sistema (Impact). Não bloqueia o jogo: W fecha-o e o carro arranca logo. **I** ou o botão "◉ sobre mim" voltam a abri-lo com a bio, a stack e os links (site, CV, GitHub, LinkedIn, YouTube, Instagram).
- **Ecrãs táteis** (`any-pointer: coarse` e nenhum rato/trackpad; `?touch=1` força o modo): em vez dos controlos, o arranque explica que o World Tour precisa de teclado e oferece **abrir iamfernando.dev** (botão principal) ou **espreitar o planeta**, que entra em órbita livre (rodar com o dedo: o canvas passou a ter `touch-action: none`). Não há redirecionamento automático, para não impedir quem queira ver o planeta num tablet.
- **Correu mal:**
  1. A tecla Enter que entra no jogo também chegava ao código do cartaz e fechava-o logo: as continuações das promessas correm entre os listeners do mesmo evento. As teclas passaram a ser ignoradas nos primeiros 400 ms.
  2. O "Ç" de GONÇALVES perdeu a cedilha duas vezes. Primeiro, o `clip-path` da animação cortava tudo fora da caixa da letra (passou a ter −25% de margem vertical). Depois, o `background-clip: text` só pinta o gradiente dentro da caixa do título e a cedilha ficava transparente (a caixa ganhou espaço em baixo).
  3. Num telemóvel o nome saía do ecrã, porque o tamanho dependia só da altura. Passou a ser `min(11.5vh, 15.5vw)`. As estatísticas (fps, GPU) ficam escondidas abaixo de 640 px de largura, porque já se sobrepunham ao título.
- Testes: `npm test` 20/20; `npm run test:e2e` 13/13 (novo: I abre "sobre mim" com nome, bio e links; Esc fecha). Teste à parte em telemóvel emulado (390×800, toque): arranque tátil → espreitar → cartaz → órbita, sem erros.
- Capturas:

  <img src="screenshots/2026-12-08-v3.2-cartaz-abertura.png" alt="v3.2 cartaz abertura" title="v3.2 cartaz abertura" width="380"> <img src="screenshots/2026-12-08-v3.2-sobre-mim.png" alt="v3.2 sobre mim" title="v3.2 sobre mim" width="380"> <img src="screenshots/2026-12-08-v3.2-telemovel-arranque.png" alt="v3.2 telemovel arranque" title="v3.2 telemovel arranque" width="380"> <img src="screenshots/2026-12-08-v3.2-telemovel-cartaz.png" alt="v3.2 telemovel cartaz" title="v3.2 telemovel cartaz" width="380">

## 2026-12-08 · v3.3 o cartaz sobre a órbita passa a ser o ecrã de entrada
- O que pedi: começar com o cartaz "sobre mim" por cima do planeta inteiro e passar à condução com qualquer tecla. Antes eram três passos (arranque → ecrã "entrar" com as teclas → cartaz); agora são dois: o arranque termina e abre logo o **cartaz sobre a órbita livre**, com o planeta a rodar devagar (rotação de 0.06 rad/s no eixo vertical da câmara, composta no quaternião da órbita). O ecrã "entrar" desapareceu; as teclas principais passaram para uma linha no cartaz, ao lado do botão **▶ conduzir**.
- **Qualquer tecla** (exceto Shift/Ctrl/Alt sozinhas) ou o botão: fecha o cartaz, a câmara desce da órbita até ao carro (a transição que já existia na tecla O) e a condução começa. Se a tecla for W, o carro já arranca. É também este gesto que liga o som (os browsers exigem um gesto). **Arrastar com o rato não entra:** no ecrã de entrada o cartaz deixa passar o rato para o canvas (`pointer-events: none`, menos nos links e no botão), por isso arrastar roda o planeta.
- **Planeta à direita:** em ecrãs largos (aspeto > 1.3) o planeta desloca-se 17% da largura para a direita, para o texto caber à esquerda sem o tapar. Usa `camera.setViewOffset`, que muda só a "janela" da projeção (como recortar uma imagem maior), não a posição da câmara, por isso não há distorção. Ao entrar, o desvio volta a 0 com uma aproximação exponencial (`k = 1 − e^(−3·dt)`, independente dos fps) durante a descida.
- **Correu mal:** na minha janela (2.3:1, baixa) o botão "▶ conduzir" ficava cortado em baixo. A stack saiu do ecrã de entrada (continua no "sobre mim", tecla I) e a dica "ou carrega numa tecla" foi para o lado do botão.
- Testes: `npm test` 20/20; `npm run test:e2e` 13/13 (o teste do arranque passou a verificar: passos → cartaz com a órbita ativa → Enter → condução, cartaz fechado e órbita desligada). Teste à parte: arrastar no ecrã de entrada não entra; W entra e o carro sai a 47 km/h.
- Capturas:

  <img src="screenshots/2026-12-08-v3.3-entrada-cartaz-orbita.png" alt="v3.3 entrada cartaz orbita" title="v3.3 entrada cartaz orbita" width="380">

## 2026-12-08 · v3.4 arranque com ritmo de terminal
- O que pedi: mesmo que o arranque seja rápido (~0.8 s de trabalho real), deixar alguns segundos com o ambiente de uma linha de comandos a iniciar programas.
- Os rótulos dos passos são **escritos letra a letra** (120 caracteres/s) e há uma pausa curta e irregular entre passos (80-200 ms). Linhas novas: a **GPU real** do visitante (lida de `WEBGL_debug_renderer_info` e encurtada, ex.: "NVIDIA GeForce RTX 5060 Ti"), "a montar /home/fernando", "a iniciar serviços", "login: visitante" e, no fim, o comando `./world-tour --modo=conduzir` escrito mais devagar, com cursor a piscar, antes de o cartaz entrar. Total: ~5.5 s de terminal (~6.6 s desde abrir a página).
- **Honestidade das medições:** os ms de cada passo continuam a ser os do trabalho real (as pausas ficam fora da medição) e `__perf.bootMs` desconta o tempo das pausas (continua ~0.8 s). Passos sem trabalho mensurável mostram só o ✓ (um "0 ms" parecia falso). **Qualquer tecla ou toque salta a animação** (o cartaz aparece em ~1.7 s); os testes automáticos não esperam.
- **Correu mal:** na 1.ª versão o arranque nem começava. O script Python que editou o `main.js` transformou o `
` de uma string JavaScript numa quebra de linha real, e o Vite devolvia 500 (erro de sintaxe). A primeira afinação também era lenta demais: ~9.3 s, porque cada letra espera por um temporizador e os browsers arredondam esses tempos para cima. Os valores foram baixados até ~5.5 s.
- Testes: `npm test` 20/20; `npm run test:e2e` 13/13 (o arranque tem agora 12 passos).
- Capturas:

  <img src="screenshots/2026-12-08-v3.4-arranque-terminal.png" alt="v3.4 arranque terminal" title="v3.4 arranque terminal" width="380">

## 2026-12-08 · v3.5 placas de direção nos entroncamentos
- O que pedi: placas nos entroncamentos a dizer para onde vai cada direção.
- **Que destinos vão em cada saída** (`signs.js`, `exitSigns`): a rede de estradas passou a ser exportada como grafo (`roads.graph`: nós = zonas + pontos de passagem; arestas = estradas, com o comprimento do arco θ·R). Para cada nó corre-se **Dijkstra** e guarda-se, para cada destino, a **primeira aresta** do caminho mais curto. A placa de uma saída lista os destinos cujo caminho mais curto começa por ela, até 3, do mais perto para o mais longe, com a tecla de viagem (1-8, H para o Início) e a distância pela estrada. Ex.: na rotunda da Lumen, uma saída leva a "[1] InkFlow 27 m · [H] Início 59 m · [7] Contactos 90 m".
- **Onde fica:** à saída de cada estrada, logo depois do anel da rotunda (ou dentro da borda do parque do Início), à direita da estrada vista de dentro, e virada para o centro: lê-se enquanto se dá a volta e se escolhe a saída. Ponto: `d = normalize(c + t·r/R)`, deslocado para a direita (`t × d`) de modo que o poste fique 0.6 u fora da berma. Os postes são obstáculos (colisão).
- **Como se desenha:** 30 placas com **2 draw calls**. Uma textura partilhada (atlas em canvas, uma célula de 512×256 por placa, mais uma célula lisa para as costas), uma geometria com os quadriláteros de todos os painéis, cada um com as UV da sua célula (recuo de 3 px para os mipmaps não misturarem células vizinhas), e um `InstancedMesh` para os 60 postes. `MeshBasicMaterial`: as placas ficam legíveis à noite sem depender das luzes.
- **Correu mal 1:** com o tamanho inicial (2.6 × 1.3 u) as placas eram ilegíveis à distância normal da câmara. Passaram a 3.6 × 1.8 u, com o poste afastado da estrada na mesma proporção. Nomes longos ("Zürich Energy") apareciam cortados; agora a letra encolhe até caber antes de cortar.
- **Correu mal 2 (apanhado pelo teste e2e):** com as placas, 2 dos 8 destinos deixaram de abrir o cartão. O portal largava o carro 8.5 u **a norte** de cada zona, fora de estrada, e o caminho a direito até à rotunda passava num poste. A chegada passou a ser **pela estrada**: 8.5 u antes do centro, numa das estradas da zona, virado para o monumento (`pose` com velocidade 4 u/s no `Teleport`). Também fica melhor: chega-se como se se viesse a conduzir.
- Testes: `npm test` 23/23 (novos, em `signs.test.js`: em cada nó, cada destino aparece em **exatamente uma** saída e nunca o próprio nó; um vizinho direto aparece na sua estrada com a distância do arco, a não ser que haja caminho mais curto por outro lado; linhas ordenadas, no máximo 3); `npm run test:e2e` 13/13.
- Capturas:

  <img src="screenshots/2026-12-08-v3.5-placas-rotunda.png" alt="v3.5 placas rotunda" title="v3.5 placas rotunda" width="380"> <img src="screenshots/2026-12-08-v3.5-chegada-pela-estrada.png" alt="v3.5 chegada pela estrada" title="v3.5 chegada pela estrada" width="380">

## 2026-12-08 · v3.6 inglês por omissão, com botão EN/PT
- Decisão minha: o World Tour passa a ser o meu **portefólio oficial**, por isso o site abre em **inglês**. O português continua disponível com o botão EN/PT, a tecla **L** ou `?lang=pt` (a escolha fica guardada), para a avaliação da cadeira. A documentação do repositório fica em português, exceto o **README**, que passou a inglês (com um resumo em português no fim).
- **`i18n.js`:** dicionário EN/PT com `t('chave', { variáveis })`; `applyDom()` traduz o HTML estático pelos atributos `data-i18n` / `data-i18n-html` / `data-i18n-title` / `data-i18n-aria`. O texto escrito no HTML é o inglês, para não haver um "flash" de português antes do JavaScript correr. `localize()` junta as substituições do objeto `pt` de cada entrada de `content/zones.json` e `content/about.json`: os campos principais ficaram em inglês (os textos originais do meu site) e o português está ao lado, no mesmo ficheiro (fonte única para a API e para o fallback).
- **Mudar de língua recarrega a página:** as placas, os carimbos e as tábuas do Destino por visitar são desenhados em canvas no arranque, já na língua certa. Para não obrigar a ver outra vez os ~5.5 s do terminal, o recarregamento usa o **arranque rápido** (flag em `sessionStorage`): ~1 s até ao cartaz.
- Os níveis de qualidade continuam com as chaves internas `alta`/`baixa`/`mínima` (usadas em `?q=` e nos testes); só o texto mostrado é traduzido ("quality low").
- **Correu mal:** depois da tradução, o HUD deixou de atualizar com o erro `t is not a function`. Dentro do ciclo de animação há uma variável local `t` (o tempo em segundos) que escondia a função de tradução `t`. Na linha das estatísticas passa a usar-se um alias, `tr`. O teste e2e "sem erros na consola" teria apanhado o erro, mas o teste manual apanhou-o primeiro.
- Testes: `npm test` 23/23; `npm run test:e2e` 13/13 (o teste do Q passou a procurar "quality low").
- Capturas:

  <img src="screenshots/2026-12-08-v3.6-entrada-ingles.png" alt="v3.6 entrada ingles" title="v3.6 entrada ingles" width="380"> <img src="screenshots/2026-12-08-v3.6-cartao-ingles.png" alt="v3.6 cartao ingles" title="v3.6 cartao ingles" width="380">

## 2026-12-08 · v3.7 placas mais discretas: postes indicadores
- Feedback meu: as placas da v3.5 eram "brutas e grandes, parecem outdoors". Tinha razão: um painel de 3.6 × 1.8 u num poste duplo, ao lado de um carro com ~1 u de altura.
- Passaram a **postes indicadores**: um poste fino (2.2 u) com uma **tábua estreita em forma de seta** por destino (1.7 × 0.36 u), a apontar para a estrada, como as placas de trilhos. O conteúdo é o mesmo (tecla, nome, distância) e o Dijkstra não mudou.
- **Forma da seta sem geometria extra:** cada tábua continua a ser um quadrilátero. A seta está desenhada no atlas, com o canvas transparente fora dela, e o material corta esses píxeis com `alphaTest: 0.5`. Continuam a ser 2 draw calls (tábuas + postes instanciados).
- **Escritas dos dois lados:** com as costas lisas, a câmara de seguimento (atrás do carro, quase sempre fora da rotunda) via muitas placas por trás. As costas têm agora uma célula própria no atlas, com a forma **espelhada** (ponta à direita, porque vista de fora a estrada fica do outro lado) e o texto direito. Espelhar só as UV também espelharia as letras; por isso, nas costas, as UV são invertidas em u (u0 ↔ u1) **e** a célula já vem desenhada com a forma espelhada.
- Testes: `npm test` 23/23; `npm run test:e2e` 13/13 (SwiftShader 21.2 fps, sem alteração).
- Capturas:

  <img src="screenshots/2026-12-08-v3.7-postes-indicadores.png" alt="v3.7 postes indicadores" title="v3.7 postes indicadores" width="380">

## 2026-12-08 · v3.8 carro e Sky mais pequenos, câmara mais perto
- O que pedi: reduzir um pouco o carro e o Sky e aproximar a câmara, sem cortar os monumentos.
- **Escala −20%:** carro 1 → 0.8 (`CAR_SCALE` em `car.js`, aplicada na matriz do objeto: faróis e luzes de travão são filhos do modelo e encolhem com ele; o raio de colisão passa a 1.25 × 0.8 = 1.0) e Sky 0.6 → 0.48. **O pelo não encolhe sozinho:** o comprimento é somado ao longo da normal DEPOIS da `modelMatrix`, em unidades do mundo, por isso `FUR.length` também passou de 0.09 para 0.072; sem isso o cão ficava proporcionalmente mais peludo. O Sky corre um pouco mais perto do carro (posição-alvo 2.6 atrás, 1.15 ao lado, era 3.2/1.4).
- **Câmara 14/16 → 12/13.5.** Verificação da silhueta (regra da v1.1): D = √(52² + 13.5²) ≈ 53.7, cone asin(40/53.7) = 48.2°, olhar↔centro 36.2° → soma **84.4° < 90°**, elipse com folga.
- **Os monumentos eram cortados no topo, e já antes da mudança:** comparei 4 variantes com o parâmetro `?cam=`, à chegada ao farol, à Lumen, à Elite e à Cozinha. Com a câmara antiga o topo do farol já saía do ecrã, e piorava ao aproximar. Olhar 3 u à frente do carro resolvia, mas a soma chegava a **89.9°**, o limite a partir do qual o horizonte se projeta como hipérbole (o "monte" da v0.5). Solução: o olhar só se adianta **perto dos monumentos** (`near = 1 − smoothstep(d, 10, 20)` com a distância ao monumento mais próximo, e aproximação exponencial para não haver saltos). Aí o horizonte fica escondido atrás do monumento; em campo aberto o olhar volta ao carro.
- Testes: `npm test` 23/23; `npm run test:e2e` 13/13.
- Capturas:

  <img src="screenshots/2026-12-08-v3.8-camera-antes-farol-cortado.png" alt="v3.8 camera antes farol cortado" title="v3.8 camera antes farol cortado" width="380"> <img src="screenshots/2026-12-08-v3.8-camera-depois-farol-inteiro.png" alt="v3.8 camera depois farol inteiro" title="v3.8 camera depois farol inteiro" width="380"> <img src="screenshots/2026-12-08-v3.8-sky-escala.png" alt="v3.8 sky escala" title="v3.8 sky escala" width="380">

## 2026-12-08 · v3.9 preparar a publicação: telemóveis → site clássico, Vercel
- **Plano de publicação (decisão minha):** `iamfernando.dev` passa a ser o World Tour (projeto Vercel novo, a partir deste repositório) e o site atual (Next.js, projeto Vercel `fernando-os`) passa para `classic.iamfernando.dev`. O World Tour publica-se como ficheiros estáticos (`apps/web/dist`): não precisa da API, porque usa o `zones.json` incluído no build. `vercel.json` na raiz: `npm run build`, pasta `apps/web/dist`, cache longa para `/assets/` (os nomes dos ficheiros já trazem um hash).
- **Telemóveis e tablets → site clássico:** um script pequeno no `<head>` do `index.html` corre antes de se descarregar o 3D (~650 KB). Se houver ecrã tátil (`any-pointer: coarse`) e **nenhum** rato ou trackpad (`any-pointer: fine`), faz `location.replace` para o site clássico. Um iPad com teclado e trackpad, ou um portátil com ecrã tátil, fica no World Tour. Exceções: em `localhost` não faz nada (desenvolvimento, avaliação e testes) e `?tour=1` força o World Tour durante a sessão.
- Testado com um domínio falso (`tour.test`, servido a partir do servidor local, com o Playwright a intercetar os pedidos): desktop fica; telemóvel vai para o clássico; telemóvel com `?tour=1` fica; telemóvel em `localhost` fica.
- Os links para o site e o CV passaram para `classic.iamfernando.dev` (depois da migração, `iamfernando.dev` é o próprio World Tour).
- **Notas técnicas:** cabeçalho e `docs/CREDITS.md` atualizados. O conteúdo é do autor (diário); a redação, a formatação e a formalização tiveram o apoio do Claude, com revisão do autor.
- Testes: `npm test` 23/23; `npm run test:e2e` 13/13.

## 2026-12-08 · v4.0 GPS para o próximo destino (feedback de um utilizador)
- **Feedback de quem experimentou:** "falta um caminho para seguir; passa-se várias vezes pelo mesmo monumento, porque há muitas estradas a ligar ao mesmo". Com 15 estradas e 11 nós, sem um objetivo à vista, anda-se em círculos.
- **GPS** (`nav.js`): escolhe o destino **ainda sem carimbo** mais perto **pela estrada** e mostra-o no HUD, por cima do minimapa (`NEXT STOP [2] Lumen · 32 m`; ao chegar, `YOU ARE AT InkFlow CRM · Enter`). O caminho é desenhado a laranja no minimapa, com contorno escuro, até sair do alcance (o último ponto fica na borda, a indicar a direção). O anel a pulsar passa a marcar o destino do GPS. Depois do carimbo (Enter), o GPS passa sozinho para o seguinte; com os 8 carimbados, desaparece.
- **Como:**
  - **Distâncias entre nós:** Floyd-Warshall no grafo das estradas (o das placas), uma vez no arranque: 11³ ≈ 1 300 passos, com `next[i][j]` (1.º nó do caminho) para reconstruir o percurso.
  - **Onde está o carro:** cada amostra de estrada passou a saber onde está. Uma amostra de rotunda ou parque guarda o **nó**; uma amostra de estrada a→b guarda o **índice i de n**, e daí faltam `(i/n)·len` até a e `(1 − i/n)·len` até b. Custo = `min(até a + D[a][alvo], até b + D[b][alvo])`, mais a distância até à estrada se o carro estiver fora dela.
  - **Ritmo:** recalcula 4×/s (é barato, mas não precisa de mais).
- **Porquê Floyd-Warshall aqui e Dijkstra nas placas?** O GPS consulta distâncias entre muitos pares a cada atualização: a tabela de todos os pares (O(V³), uma vez) responde em O(1). As placas só precisam de "a partir deste nó" uma vez por nó. Os testes confirmam que os dois dão as mesmas distâncias.
- **Correu mal (pequeno):** a etiqueta do minimapa passou a mostrar o nome do destino do GPS, mas ainda com a distância em linha reta ao destino **mais próximo** ("Lumen · 5 m" com o carro na InkFlow). Passou a usar a mesma distância pela estrada do HUD. Também quase chamei à variável `navigator`, o que esconderia o `window.navigator` usado no arranque (`navigator.webdriver`).
- Testes: `npm test` 26/26 (novos em `nav.test.js`: distâncias iguais às do Dijkstra das placas; escolhe o candidato mais perto e o caminho acaba nele; a meio de uma estrada, as distâncias às duas pontas somam o comprimento da estrada); `npm run test:e2e` 14/14 (novo: o GPS aparece no início).
- Capturas:

  <img src="screenshots/2026-12-08-v4.0-gps-proximo-destino.png" alt="v4.0 gps proximo destino" title="v4.0 gps proximo destino" width="380">

## 2026-12-08 · v4.1 uma só volta ao mundo: circuito único por todos os destinos
- Proposta minha, depois do GPS: em vez de uma rede com atalhos (onde é preciso olhar sempre para o GPS), **uma só estrada que passa obrigatoriamente por todos**.
- Num grafo, um ciclo que visita cada vértice uma vez é um **ciclo hamiltoniano**. Encontrei um **dentro da rede que já existia**: só foi preciso remover 4 estradas (InkFlow–Contactos, Lumen–Antártida, Elite–Energy, OnlyDevs–Destino), sem construir nenhuma. A volta: **Início → InkFlow → Lumen → Cozinha → Elite → Farol dos Contactos (polo norte) → OnlyDevs → ilha → Energy → Antártida (polo sul) → Destino por visitar → Início**. Vai de polo a polo e acaba no "próximo capítulo" (mestrado, Brasil…), antes de voltar a casa.
- Ficam 11 estradas para 11 nós: cada rotunda tem só duas saídas ("seguir" e "voltar"). A rede passou de 490 m para 367 m de estrada (118 m de pontes) e as placas de 30 para 22.
- **Teclas 1-8 e passaporte pela ordem da volta** (o `zones.json` foi reordenado): 1 InkFlow · 2 Lumen · 3 Cozinha · 4 Elite · 5 Contactos · 6 OnlyDevs · 7 Energy · 8 Destino. O GPS continua: de cada destino aponta sempre para o seguinte do circuito (verificado a percorrer a volta toda: 1 → 2 → … → 8 e depois desaparece).
- **GPS pela ordem da volta** (pedido meu): o alvo deixou de ser o destino por visitar *mais perto* e passou a ser o **primeiro por visitar na ordem do circuito**. O mais perto podia puxar para trás (ao saltar um destino, ou ao entrar na volta pelo outro lado). Verificado: depois de saltar para a Elite (4) sem visitar 1-3, o GPS aponta para a InkFlow (1); depois desta, para a Lumen (2). A linha no minimapa continua a seguir a estrada.
- O nome curto do último destino em inglês passou de "Next stop" para "Next chapter": no HUD lia-se "NEXT STOP [8] Next stop".
- O teste e2e procurava o cartão do Energy pela posição (4.º destino); passou a procurar pelo nome, para não depender da ordem.
- Testes: `npm test` 26/26; `npm run test:e2e` 14/14.
- Capturas:

  <img src="screenshots/2026-12-08-v4.1-volta-unica-orbita.png" alt="v4.1 volta unica orbita" title="v4.1 volta unica orbita" width="380">

## 2026-12-08 · v4.2 placas a acompanhar a volta: uma por rotunda
- Observação minha: com uma só volta, as placas "já não estão de acordo". Tinha razão. Cada rotunda tinha uma placa por saída, com os destinos pelo **caminho mais curto** (Dijkstra). Num ciclo, isso divide os destinos em "para a frente" e "para trás", e a placa da saída de trás mandava fazer a volta ao contrário (na InkFlow: "Start · Next chapter · Zürich Energy").
- Passou a haver **uma placa por rotunda**, na saída que segue a volta, com **o próximo destino** e a distância **ao longo da volta** (`tourSigns`: percorre a sequência `TOUR`, os nós pela ordem do circuito, até ao primeiro nó com etiqueta). Fica coerente com o GPS, e há menos ruído visual: 11 placas com uma tábua cada, em vez de 22 com até três.
- O desenho não mudou (atlas, alphaTest, 2 draw calls). O `exitSigns` (Dijkstra) continua no código e nos testes: é a referência contra a qual se verificam as distâncias do GPS.
- Testes: `npm test` 27/27 (novo: uma placa por nó, na saída para o nó seguinte, com o próximo destino da volta); `npm run test:e2e` 14/14.

## 2026-12-09 · v4.3 laboratório de afinação (lab.html) e créditos revistos
- **Laboratório** (`apps/web/lab.html` + `src/lab.js`): uma segunda página, só de desenvolvimento (`npm run dev` → `localhost:5173/lab.html`; o build publicado continua a ter só o `index.html`), para ver e afinar **um objeto de cada vez** fora do planeta: Sky, carro, portal e os 8 monumentos, numa plataforma que roda. Usa os mesmos módulos e shaders do jogo.
  - **Sliders** (lil-gui): pelo do Sky (comprimento, densidade, espessura, cascas, velocidade para o trote e a inércia, cores do manto); carro (tinta, partes pretas, escala, rodas, luzes de travão e de marcha-atrás); portal (abertura, distorção de ecrã ligada ou desligada).
  - **Gizmo** (TransformControls) para mexer numa peça com nome. As peças do Sky (`earL`, `tail`, `legFL`…) e do carro (`spoiler`, `wheelFL`…) passaram a ter nome no `_build()`.
  - **Ações:** captura PNG, copiar ou guardar o JSON com os parâmetros e as posições das peças, exportar `.glb` (ponte para o Blender; os shaders próprios, como o pelo e o portal, saem como material base).
  - **Porque é que os objetos ficam em (0, R, 0):** a luz do planeta (`injectPlanetLight`) e o pelo assumem que "cima" = `normalize(posição)`. No topo do planeta, esse cima coincide com +Y e tudo se ilumina como no jogo, sem desenhar o planeta.
  - **Decisão:** os números afinados **colam-se no código**; nada é carregado em runtime. O jogo continua 100% procedural.
- **Créditos** revistos por mim (secções: bibliotecas, uso de IA, recursos, conteúdo). Acrescentei o lil-gui e os addons do three usados só no laboratório, o LinkedIn nas redes e o novo endereço do site clássico.
- Testes: `npm test` 27/27; `npm run test:e2e` 14/14.
- Capturas:

  <img src="screenshots/2026-12-09-v4.3-laboratorio-sky.png" alt="v4.3 laboratorio sky" title="v4.3 laboratorio sky" width="380"> <img src="screenshots/2026-12-09-v4.3-laboratorio-portal.png" alt="v4.3 laboratorio portal" title="v4.3 laboratorio portal" width="380">

## Estado final e limitações
- [x] Destaques 1 a 3 (movimento na esfera, portal, pelo do Sky) com nota técnica em `docs/notas/`.
- [x] Cozinha do Chef, som procedural e ecrã de arranque.
- [x] Papéis, datas e ligações dos projetos nos cartões (algumas datas são aproximadas).
- [ ] **Medir num portátil fraco** (GPU integrada): só medi numa RTX 5060 Ti (120 fps) e em SwiftShader (22 fps, sem GPU, o pior caso), onde a qualidade automática desce para "mínima" (ver `docs/perf/e2e-report.json`).
- [ ] **Por explicar:** o salto fixo de ~1.2 a 2 ms entre "sem cão" e "com 1 casca" no custo de GPU (v0.3).
