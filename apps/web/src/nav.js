// ============================================================================
//  GPS: caminho pela estrada até ao próximo destino por visitar
//
//  Feedback de quem experimentou: com tantas estradas entre os mesmos destinos, faltava um fio condutor
//  e passava-se várias vezes pelo mesmo monumento. O GPS escolhe o destino AINDA SEM CARIMBO mais perto
//  PELA ESTRADA e devolve o caminho (para o minimapa) e a distância (para o HUD).
//
//  - Distâncias entre nós: Floyd-Warshall no grafo das estradas (o mesmo das placas), uma vez no arranque.
//    Com ~11 nós são 11³ ≈ 1 300 passos; guarda-se next[i][j] = 1.º nó do caminho i → j para o reconstruir.
//  - Onde está o carro: amostra de estrada mais próxima. Numa rotunda/parque, a amostra diz o nó; a meio
//    de uma estrada a→b, diz o índice i de n → faltam (i/n)·len até a e (1 − i/n)·len até b. O custo é
//    min(até a + D[a][alvo], até b + D[b][alvo]); fora de estrada soma-se a distância até à amostra.
// ============================================================================
import { world } from './world.js';

export class Navigator {
  // graph: { nodes: Map(id → dir), edges: [{a, b, key, pts, len}] }
  constructor(graph) {
    this.graph = graph;
    this.ids = [...graph.nodes.keys()];
    const N = this.ids.length, ix = new Map(this.ids.map((id, k) => [id, k]));
    this.ix = ix;
    this.edgeByKey = new Map(graph.edges.map((e) => [e.key, e]));
    // Floyd-Warshall: D[i][j] = distância mínima pela estrada; nxt[i][j] = próximo nó no caminho
    const D = Array.from({ length: N }, (_, i) => Array.from({ length: N }, (_, j) => (i === j ? 0 : Infinity)));
    const nxt = Array.from({ length: N }, () => new Array(N).fill(-1));
    this.edgeBetween = new Map();
    for (const e of graph.edges) {
      const a = ix.get(e.a), b = ix.get(e.b);
      if (e.len < D[a][b]) { D[a][b] = D[b][a] = e.len; nxt[a][b] = b; nxt[b][a] = a; }
      this.edgeBetween.set(`${a},${b}`, e); this.edgeBetween.set(`${b},${a}`, e);
    }
    for (let k = 0; k < N; k++) for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
      if (D[i][k] + D[k][j] < D[i][j]) { D[i][j] = D[i][k] + D[k][j]; nxt[i][j] = nxt[i][k]; }
    }
    this.D = D; this.nxt = nxt;
  }

  // pontos de uma estrada no sentido from → to
  _edgePts(from, to) {
    const e = this.edgeBetween.get(`${from},${to}`);
    const fwd = this.ix.get(e.a) === from;
    return fwd ? e.pts : [...e.pts].reverse();
  }

  // caminho entre dois nós (lista de direções), reconstruído com nxt
  _nodePath(from, to) {
    const out = [];
    for (let u = from; u !== to && u !== -1; ) {
      const v = this.nxt[u][to];
      if (v === -1) break;
      out.push(...this._edgePts(u, v));
      u = v;
    }
    return out;
  }

  // Pontos de partida possíveis a partir do carro: [{ node, cost, pts }] (pts = do carro até ao nó)
  _starts(carDir) {
    const near = world.nearestRoad(carDir);
    if (!near) return [];
    const s = near.sample, off = near.dist;
    if (s.node) return [{ node: this.ix.get(s.node), cost: off, pts: [carDir, this.graph.nodes.get(s.node)] }];
    const e = this.edgeByKey.get(s.edge);
    if (!e) return [];
    const k = s.i / s.n;
    return [
      { node: this.ix.get(e.a), cost: off + k * e.len, pts: [carDir, ...e.pts.slice(0, s.i + 1).reverse()] },
      { node: this.ix.get(e.b), cost: off + (1 - k) * e.len, pts: [carDir, ...e.pts.slice(s.i)] },
    ];
  }

  // Próximo destino: entre os candidatos (ids), o mais perto pela estrada. Devolve { id, dist, pts } ou null.
  route(carDir, candidates) {
    const starts = this._starts(carDir);
    let best = null;
    for (const id of candidates) {
      const t = this.ix.get(id);
      if (t === undefined) continue;
      for (const st of starts) {
        const cost = st.cost + this.D[st.node][t];
        if (!best || cost < best.dist) best = { id, dist: cost, st, t };
      }
    }
    if (!best) return null;
    return { id: best.id, dist: best.dist, pts: [...best.st.pts, ...this._nodePath(best.st.node, best.t)] };
  }
}
