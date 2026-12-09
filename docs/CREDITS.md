# Créditos

## Bibliotecas e código de terceiros

| Item | Uso | Licença |
|---|---|---|
| Three.js | renderização WebGL; addon `BufferGeometryUtils.mergeGeometries` (árvores/rochas) | MIT |
| Vite | build e servidor de desenvolvimento | MIT |
| Express | API | MIT |
| concurrently | correr web e API com um só comando | MIT |
| "Hash without Sine" (Dave Hoskins) | função `hash12` nos shaders do pelo (`apps/web/src/sky.js`) e do portal (`apps/web/src/portal.js`) | MIT |
| lil-gui, OrbitControls, TransformControls, GLTFExporter (incluídos no three) | só no laboratório de desenvolvimento (`lab.html`, `npm run dev`): sliders, gizmo e exportação .glb. Não fazem parte do site publicado | MIT |
| Playwright (playwright-core) | devDependency: teste ponta-a-ponta e benchmark (`npm run test:e2e`), screenshots e medições; usa o Chrome/Edge do sistema e não descarrega browsers. Não faz parte do site | Apache-2.0 |

## Uso de IA

Usei o Claude (Anthropic), através do Claude Code, como assistente: planeamento, estrutura do projeto e ajuda a escrever e a depurar código, incluindo o código que gera as formas procedurais e os shaders de iluminação do terreno e do pelo do Sky. Li, corri e testei o que usei, e consigo explicá-lo.

As decisões são minhas: o conceito, o desenho de cada zona e monumento, as proporções, os parâmetros, as medições de desempenho e os testes.

As notas técnicas (`docs/notas/`) têm conteúdo meu (decisões, parâmetros, falhas e medições, registados no diário). A redação, a formatação e a formalização foram feitas com apoio do Claude e revistas por mim.

## Modelos, texturas, sons e fontes

Modelos 3D, texturas e sons: nenhum. Tudo é procedural, e o som é sintetizado em tempo real com a Web Audio API.

O texto das placas e os carimbos do passaporte são desenhados em canvas 2D com a fonte monoespaçada do sistema. O nome no cartaz de abertura usa uma fonte condensada do sistema (Impact, com Arial Narrow como alternativa). Nenhum ficheiro de fonte está incluído.

O cartaz inspira-se no estilo dos cartazes de cinema ao pôr do sol, sem usar logótipos, fontes ou imagens de qualquer jogo.

## Conteúdo e redes sociais

A maior parte dos textos do perfil e das descrições dos projetos vem do site clássico do autor (classic.iamfernando.dev), traduzidos para pt-PT.

Redes sociais (GitHub, LinkedIn, Instagram, YouTube): só ligações em texto e símbolos genéricos desenhados por mim (`</>`, câmara, ▶ em canvas/SVG). Nenhum logótipo oficial incluído.
