# Destaques

Os três destaques deste e-fólio: onde estão, o que os torna distintos e onde está a nota técnica de cada um.

## 1. Conduzir numa esfera
- **Onde está:** `W A S D` / setas (conduzir) em qualquer ponto do jogo. Com `O` ou `V` (órbita) vê-se o planeta inteiro e o carro a contorná-lo.
- **O que o torna distinto:** o carro não guarda uma posição (x, y, z), guarda dois vetores unitários (o "cima" local e a direção da frente) e avança por rotações ao longo de círculos máximos. Por isso não há polos nem costuras, e o carro acompanha o relevo do planeta inteiro, com colisões que deslizam.
- **Nota técnica:** [`docs/notas/destaque-1-movimento-na-esfera.md`](notas/destaque-1-movimento-na-esfera.md)

## 2. Portal de teletransporte
- **Onde está:** teclas `1`–`8` (viajar para cada destino) e `H` (voltar ao início). Também aparece no vídeo quando viajo entre destinos.
- **O que o torna distinto:** são dois shaders próprios: o disco do portal (remoinho polar com ruído fBm e anéis) e um passe de ecrã que deforma o horizonte como uma lente, sobre um render target HalfFloat com MSAA. O passe só corre quando há um portal ativo.
- **Nota técnica:** [`docs/notas/destaque-2-portal.md`](notas/destaque-2-portal.md)

## 3. O pelo da Sky
- **Onde está:** a Sky corre ao lado do carro; `C` põe a câmara nela e `Q` muda a qualidade (32, 12 ou 4 cascas de pelo).
- **O que o torna distinto:** pelo volumétrico por shell texturing, com uma única chamada de desenho por parte do corpo. As pontas dobram com o vento, a inércia e uma gravidade radial (força proporcional a h²). O custo foi medido com timer queries da GPU: cerca de 0.002 ms por casca.
- **Nota técnica:** [`docs/notas/destaque-3-pelo-do-sky.md`](notas/destaque-3-pelo-do-sky.md)
