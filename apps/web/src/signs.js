// ============================================================================
//  Placas de direção nos entroncamentos (rotundas e parque do Início)
//
//  1) QUE DESTINOS VÃO EM CADA SAÍDA? Grafo da rede: nós = zonas + pontos de passagem, arestas = estradas
//     com o comprimento do arco (θ·R). Para cada nó A corre-se Dijkstra e guarda-se, para cada destino Z,
//     a PRIMEIRA aresta do caminho mais curto A → Z. A placa de uma saída lista os destinos cujo caminho
//     mais curto começa por ela (até 3, do mais perto para o mais longe), com a distância pela estrada.
//
//  2) ONDE FICA A PLACA? À saída de cada estrada, logo depois do anel da rotunda, deslocada para a
//     direita da estrada (vista de dentro da rotunda) e virada para o centro: lê-se enquanto se dá a
//     volta e se escolhe a saída. A seta aponta para a estrada (que fica à esquerda da placa).
//     Ponto à distância r na direção tangente t a partir do centro c:  d = normalize(c + t·r/R)
//
//  3) COMO SE DESENHA? Todas as placas partilham UMA textura (atlas em canvas, uma célula por placa)
//     e UMA geometria (os quadriláteros de todos os painéis, cada um com as UV da sua célula):
//     1 draw call para os painéis + 1 InstancedMesh para os postes, seja qual for o nº de placas.
// ============================================================================
import * as THREE from 'three';
import { RADIUS, SEA, heightAt } from './planet.js';
import { world } from './world.js';
import { RB_OUT, PLAZA_R } from './roads.js';

const HALF = 1.6;                    // meia largura da estrada (igual a roads.js)
const PANEL_W = 3.6, PANEL_H = 1.8;  // tamanho do painel no mundo (proporção 2:1 = célula do atlas)
const POST_H = 1.5;                  // altura da base do painel acima do chão
// o poste do lado da estrada fica a GAP da berma: centro da placa a HALF + GAP + PANEL_W/2 do eixo
const GAP = 0.6;
const CELL_W = 512, CELL_H = 256, COLS = 4;

// Dijkstra simples (O(V²); a rede tem ~11 nós): devolve dist e a 1.ª aresta do caminho para cada nó
function shortestFrom(src, nodes, adj) {
  const dist = new Map([...nodes].map((n) => [n, Infinity])), first = new Map(), done = new Set();
  dist.set(src, 0);
  while (done.size < nodes.length) {
    let u = null;
    for (const n of nodes) if (!done.has(n) && (u === null || dist.get(n) < dist.get(u))) u = n;
    if (u === null || dist.get(u) === Infinity) break;
    done.add(u);
    for (const { to, len, edge } of adj.get(u) || []) {
      const nd = dist.get(u) + len;
      if (nd < dist.get(to)) { dist.set(to, nd); first.set(to, u === src ? edge : first.get(u)); }
    }
  }
  return { dist, first };
}

// desenha uma placa numa célula do atlas: moldura laranja, uma linha por destino (seta, tecla, nome, distância)
function drawPanel(ctx, x0, y0, rows) {
  ctx.save(); ctx.translate(x0, y0);
  ctx.fillStyle = '#121216'; ctx.fillRect(0, 0, CELL_W, CELL_H);
  ctx.strokeStyle = '#ff4500'; ctx.lineWidth = 10; ctx.strokeRect(9, 9, CELL_W - 18, CELL_H - 18);
  const lh = 66, top = (CELL_H - rows.length * lh) / 2 + lh / 2;
  rows.forEach((r, i) => {
    const y = top + i * lh;
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ff4500'; ctx.font = 'bold 46px ui-monospace, Consolas, monospace';
    ctx.fillText('←', 30, y + 2);
    // tecla de viagem num quadrado (como as teclas do HUD)
    ctx.strokeStyle = '#e4e4e7'; ctx.lineWidth = 3; ctx.strokeRect(84, y - 22, 44, 44);
    ctx.fillStyle = '#e4e4e7'; ctx.font = 'bold 30px ui-monospace, Consolas, monospace';
    ctx.textAlign = 'center'; ctx.fillText(r.key, 106, y + 1); ctx.textAlign = 'left';
    // nomes longos: primeiro encolhe a letra (até 26 px), só depois corta com "…"
    let fs = 36; ctx.font = `bold ${fs}px ui-monospace, Consolas, monospace`;
    while (ctx.measureText(r.name).width > 250 && fs > 26) ctx.font = `bold ${--fs}px ui-monospace, Consolas, monospace`;
    let name = r.name; while (ctx.measureText(name).width > 250 && name.length > 3) name = name.slice(0, -1);
    if (name !== r.name) name = name.slice(0, -1) + '…';
    ctx.fillText(name, 146, y + 1);
    ctx.fillStyle = '#a1a1aa'; ctx.font = '30px ui-monospace, Consolas, monospace';
    ctx.textAlign = 'right'; ctx.fillText(`${Math.round(r.dist)} m`, CELL_W - 30, y + 1); ctx.textAlign = 'left';
  });
  ctx.restore();
}

// Função pura (testada em test/signs.test.js): uma entrada por (nó, saída) com os destinos dessa saída.
// graph: { nodes: Map(id → dir), edges: [{a, b, len}] } · labels: Map(id → { name, key })
export function exitSigns(graph, labels, maxRows = 3) {
  const ids = [...graph.nodes.keys()];
  const adj = new Map();
  graph.edges.forEach((e, k) => {
    (adj.get(e.a) || adj.set(e.a, []).get(e.a)).push({ to: e.b, len: e.len, edge: k });
    (adj.get(e.b) || adj.set(e.b, []).get(e.b)).push({ to: e.a, len: e.len, edge: k });
  });
  const signs = [];
  for (const A of ids) {
    const { dist, first } = shortestFrom(A, ids, adj);
    const byEdge = new Map();
    for (const [Z, lab] of labels) {
      if (Z === A || !first.has(Z)) continue;
      const k = first.get(Z);
      (byEdge.get(k) || byEdge.set(k, []).get(k)).push({ id: Z, ...lab, dist: dist.get(Z) });
    }
    for (const [k, rows] of byEdge) {
      rows.sort((p, q) => p.dist - q.dist);
      const e = graph.edges[k], B = e.a === A ? e.b : e.a;
      signs.push({ at: A, to: B, rows: rows.slice(0, maxRows) });
    }
  }
  return signs;
}

// graph: { nodes: Map(id → dir), edges: [{a, b, len}], plazaIds }
// labels: Map(id → { name, key }) com os destinos que aparecem nas placas (zonas + Início)
export function buildSigns(graph, labels) {
  // 1) uma placa por (nó, saída) com destinos
  const signs = exitSigns(graph, labels);

  // 2) atlas: uma célula por placa + uma célula lisa para as costas dos painéis
  const rowsN = Math.ceil((signs.length + 1) / COLS);
  const canvas = document.createElement('canvas');
  canvas.width = CELL_W * COLS; canvas.height = CELL_H * rowsN;
  const ctx = canvas.getContext('2d');
  signs.forEach((s, i) => drawPanel(ctx, (i % COLS) * CELL_W, Math.floor(i / COLS) * CELL_H, s.rows));
  const blank = signs.length;
  ctx.fillStyle = '#1b1b20'; ctx.fillRect((blank % COLS) * CELL_W, Math.floor(blank / COLS) * CELL_H, CELL_W, CELL_H);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  // UV de uma célula (flipY: o y do canvas cresce para baixo, o v da textura para cima); recuo de 3 px
  // para os níveis de mipmap não misturarem a célula vizinha
  const cellUV = (i) => {
    const c = i % COLS, r = Math.floor(i / COLS), ix = 3 / canvas.width, iy = 3 / canvas.height;
    return { u0: c / COLS + ix, u1: (c + 1) / COLS - ix, v0: 1 - (r + 1) / rowsN + iy, v1: 1 - r / rowsN - iy };
  };

  // 3) geometria: painel (frente com a célula da placa, costas lisas) + 2 postes por placa
  const pos = [], uv = [], idx = [];
  const postGeo = new THREE.CylinderGeometry(0.06, 0.06, 1, 6).translate(0, 0.5, 0);
  const posts = new THREE.InstancedMesh(postGeo, new THREE.MeshStandardMaterial({ color: 0x8a8a92, roughness: 0.6, metalness: 0.4 }), signs.length * 2);
  const m4 = new THREE.Matrix4(), S = new THREE.Vector3(1, POST_H + PANEL_H * 0.9, 1);
  const quad = (corners, u, flip) => {
    const b = pos.length / 3;
    for (const p of corners) pos.push(p.x, p.y, p.z);
    uv.push(u.u0, u.v0, u.u1, u.v0, u.u1, u.v1, u.u0, u.v1);
    if (flip) idx.push(b, b + 2, b + 1, b, b + 3, b + 2); else idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
  };
  signs.forEach((s, i) => {
    const c = graph.nodes.get(s.at), far = graph.nodes.get(s.to);
    const t = far.clone().addScaledVector(c, -far.dot(c)).normalize();          // saída: tangente para o destino
    const r = graph.plazaIds.has(s.at) ? PLAZA_R - 0.6 : RB_OUT + 0.9;
    const onRoad = c.clone().addScaledVector(t, r / RADIUS).normalize();
    const right = new THREE.Vector3().crossVectors(t, onRoad).normalize();      // direita de quem olha para fora
    const d = onRoad.clone().addScaledVector(right, (HALF + GAP + PANEL_W / 2 - 0.2) / RADIUS).normalize();
    const up = d.clone();
    // base local no ponto da placa: x = direita (para quem lê, de dentro), y = cima, a normal aponta para o centro
    const out = t.clone().addScaledVector(up, -t.dot(up)).normalize();
    const x = new THREE.Vector3().crossVectors(out, up).normalize();
    const ground = Math.max(heightAt(d), SEA) + 0.05;
    const base = up.clone().multiplyScalar(RADIUS + ground);
    const C = base.clone().addScaledVector(up, POST_H + PANEL_H / 2);
    const corner = (sx, sy, dz) => C.clone().addScaledVector(x, sx * PANEL_W / 2).addScaledVector(up, sy * PANEL_H / 2).addScaledVector(out, dz);
    // frente (virada para o centro da rotunda, ligeiramente à frente) e costas (lisas, ligeiramente atrás)
    quad([corner(-1, -1, -0.02), corner(1, -1, -0.02), corner(1, 1, -0.02), corner(-1, 1, -0.02)], cellUV(i), false);
    quad([corner(-1, -1, 0.02), corner(1, -1, 0.02), corner(1, 1, 0.02), corner(-1, 1, 0.02)], cellUV(blank), true);
    for (const sx of [-1, 1]) {
      const pd = base.clone().addScaledVector(x, sx * (PANEL_W / 2 - 0.2));
      m4.makeBasis(x, up, out).scale(S).setPosition(pd);
      posts.setMatrixAt(i * 2 + (sx > 0 ? 1 : 0), m4);
      world.obstacles.push({ dir: pd.clone().normalize(), r: 0.2, type: 'sign' });
    }
  });
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  // MeshBasic: as placas "refletem" os faróis do carro à noite, por isso ficam sempre legíveis (sem depender das luzes)
  const panels = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: tex }));
  const group = new THREE.Group(); group.add(panels, posts);
  return { group, count: signs.length, signs };
}
