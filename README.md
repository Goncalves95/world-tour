# Fernando OS · World Tour

Portefólio 3D em tempo real para a unidade de Computação Gráfica (e-fólio B, entrega 14/12/2026).
Um planeta noturno que se conduz: cada zona é um destino com projetos. Evolução do "Fernando OS" (terminal) para um mundo.

## Como correr
Requisitos: Node 20+ e um browser atual com WebGL2 (Chrome, Edge, Firefox).

```bash
npm install
npm run dev        # frontend em http://localhost:5173 + API em :3001
```
Produção local (build + servidor único): `npm start` -> http://localhost:3001

O frontend funciona também sem a API (usa `content/zones.json` como fallback).

## Arranque
O "Fernando OS" mostra os passos reais do carregamento e os controlos; entra-se com o botão ou qualquer tecla (é também o gesto que liga o som). `?autostart=1` salta este ecrã.

## Controlos
WASD / setas conduzir · Shift turbo · Q alterna qualidade alta/baixa/mínima (automática por omissão) ·
C câmara do Sky (esquerda/direita) · V vista orbital (por cima do carro) · O / botão "órbita livre" (rodar o planeta todo) · 1-8 viajar para uma zona (portal; 7 = Farol dos Contactos, 8 = Cozinha do Chef) · H voltar ao Início · P passaporte (carimbos dos destinos visitados) · M som (procedural, Web Audio) · rato: arrastar roda a câmara, roda faz zoom (volta para trás do carro ao arrancar).

Medição: o HUD mostra FPS e o tempo de GPU por frame (timer queries); `?shells=N` força o nº de cascas do pelo; `?portal=hold` mantém um portal aberto; `?cam=altura,distância,olharÀFrente` muda a câmara.

## Testes
```bash
npm test          # testes unitários (node:test, sem browser): geometria, mundo, estradas, carro, qualidade
npm run test:e2e  # build + teste ponta-a-ponta no Chrome/Edge do sistema + benchmark (GPU e SwiftShader)
```
O teste e2e grava `docs/perf/e2e-report.json`. Parâmetros de diagnóstico no URL: `?q=alta|baixa|minima`,
`?off=lights,fur,water,props`, `?shells=N`, `?portal=hold`, `?cam=…`, `?at=…`.

## Qualidade
Três níveis (alta, baixa, mínima) com **qualidade automática**: desce de nível se os fps forem baixos. `Q` alterna à mão.

## Estrutura
```
apps/web   Vite + Three.js: toda a gráfica (planeta, carro, câmara, HUD)
apps/api   Express mínimo: serve /api/zones e o build em produção
content/   zones.json - conteúdo dos projetos (fonte única)
docs/      PROCESS.md (diário), notas técnicas, screenshots/
```

## Estado
Ver `docs/PROCESS.md`. Declaração de ferramentas e licenças: `docs/CREDITS.md`.
