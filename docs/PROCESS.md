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

## A fazer
- [ ] Sky (cão) com pelo em shells (destaque 3)
- [ ] Portal/teletransporte em shader (destaque 2)
- [ ] Zona-cozinha, som, ecrã de carregamento final
- [ ] Papéis e datas reais em content/zones.json
- [ ] Notas técnicas dos destaques em docs/
