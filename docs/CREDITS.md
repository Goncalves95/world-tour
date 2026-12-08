# Ferramentas e recursos de terceiros

| Item | Uso | Licença |
|---|---|---|
| Three.js | renderização WebGL; addon `BufferGeometryUtils.mergeGeometries` (árvores/rochas) | MIT |
| Vite | build/dev server | MIT |
| Express | API | MIT |
| concurrently | correr web+api | MIT |
| "Hash without Sine" (Dave Hoskins) | função `hash12` no shader do pelo (`apps/web/src/sky.js`) | MIT |
| Playwright (playwright-core) | devDependency: teste ponta-a-ponta e benchmark (`npm run test:e2e`), screenshots e medições; usa o Chrome/Edge do sistema, não descarrega browsers. Não faz parte do site | Apache-2.0 |
| Claude (Anthropic), via Claude Code | assistente de IA: planeamento, scaffolding e implementação de partes do código (incluindo os shaders de iluminação do terreno e do pelo, a partir da v0.2), sob a direção e revisão do autor. O autor percebe e sabe explicar todo o código entregue. Notas técnicas (`docs/notas/`): conteúdo do autor (decisões, parâmetros, falhas e medições, registados no diário); redação, formatação e formalização com o apoio do Claude, revistas pelo autor | n/a |

Modelos 3D, texturas e sons: nenhum (tudo procedural; o som é sintetizado em tempo real com a Web Audio API). O texto das placas e os carimbos do passaporte são desenhados em canvas 2D com a fonte monoespaçada do sistema (nenhum ficheiro de fonte incluído). O nome no cartaz de abertura usa uma fonte condensada do sistema (Impact, com Arial Narrow como alternativa); não é incluído nenhum ficheiro de fonte. O cartaz inspira-se no estilo de cartaz de cinema ao pôr do sol, sem usar logótipos, fontes ou imagens de qualquer jogo. Os textos do perfil e das descrições dos projetos vêm do site do autor (iamfernando.dev), traduzidos para pt-PT.

Redes sociais (GitHub, Instagram, YouTube): só ligações em texto e símbolos genéricos desenhados por mim (`</>`, câmara, ▶ em canvas/SVG); nenhum logótipo oficial incluído.
