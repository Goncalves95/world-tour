// ============================================================================
//  Placas de direção nos entroncamentos (rotundas e parque do Início)
//
//  1) QUE DESTINOS VÃO EM CADA SAÍDA? Grafo da rede: nós = zonas + pontos de passagem, arestas = estradas
//     com o comprimento do arco (θ·R). Para cada nó A corre-se Dijkstra e guarda-se, para cada destino Z,
//     a PRIMEIRA aresta do caminho mais curto A → Z. A placa de uma saída lista os destinos cujo caminho
//     mais curto começa por ela (até 3, do mais perto para o mais longe), com a distância pela estrada.
//
//  2) COMO É? Um POSTE INDICADOR: poste fino com uma tábua estreita em forma de seta por destino, a
//     apontar para a estrada (v3.5 tinha painéis de 3.6 × 1.8 u; "pareciam outdoors", v3.7).
//     Fica à saída de cada estrada, logo depois do anel da rotunda, à direita da estrada vista de dentro,
//     com as tábuas viradas para o centro (lê-se enquanto se dá a volta e se escolhe a saída).
//     Ponto à distância r na direção tangente t a partir do centro c:  d = normalize(c + t·r/R)
//
//  3) COMO SE DESENHA? Todas as tábuas partilham UMA textura (atlas em canvas, uma célula por tábua; fora
//     da seta o canvas é transparente e o material corta-o com alphaTest) e UMA geometria (um quadrilátero
//     por tábua, com as UV da sua célula): 1 draw call para as tábuas + 1 InstancedMesh para os postes.
// ============================================================================
import * as THREE from 'three';
import { RADIUS, SEA, heightAt } from './planet.js';
import { world } from './world.js';
import { RB_OUT, PLAZA_R } from './roads.js';

const HALF = 1.6;                      // meia largura da estrada (igual a roads.js)
const BOARD_W = 1.7, BOARD_H = 0.36;   // tábua no mundo (proporção = célula do atlas, 512 × 108)
const BOARD_GAP = 0.08;                // espaço vertical entre tábuas
const TOP = 2.1;                       // altura do topo da tábua de cima acima do chão
const GAP = 0.45;                      // a ponta da seta fica GAP fora da berma
const CELL_W = 512, CELL_H = 108, COLS = 4;
const TIP = 46;                        // comprimento da ponta da seta, em px do atlas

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

// desenha uma tábua em seta: tecla, nome e distância. A ponta aponta para a estrada: à esquerda na frente
// (vista de dentro da rotunda) e à DIREITA nas costas (vista de fora). Por isso as costas têm a sua própria
// célula, com a forma espelhada e o texto direito; espelhar só as UV também espelharia as letras.
function drawBoard(ctx, x0, y0, row, tipRight = false) {
  ctx.save(); ctx.translate(x0, y0);
  if (tipRight) { ctx.translate(CELL_W, 0); ctx.scale(-1, 1); }   // espelhar SÓ a forma
  const w = CELL_W - 4, h = CELL_H - 4;
  ctx.beginPath();
  ctx.moveTo(2, CELL_H / 2); ctx.lineTo(2 + TIP, 2); ctx.lineTo(w, 2); ctx.lineTo(w, h); ctx.lineTo(2 + TIP, h); ctx.closePath();
  ctx.fillStyle = '#16161a'; ctx.fill();
  ctx.lineWidth = 5; ctx.strokeStyle = '#ff4500'; ctx.stroke();
  if (tipRight) { ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.translate(x0 - TIP + 4, y0); }   // texto direito, encostado à esquerda
  {
    const y = CELL_H / 2 + 1;
    ctx.textBaseline = 'middle';
    // tecla de viagem num quadrado pequeno
    ctx.strokeStyle = '#e4e4e7'; ctx.lineWidth = 3; ctx.strokeRect(TIP + 10, y - 21, 42, 42);
    ctx.fillStyle = '#e4e4e7'; ctx.font = 'bold 28px ui-monospace, Consolas, monospace';
    ctx.textAlign = 'center'; ctx.fillText(row.key, TIP + 31, y + 1); ctx.textAlign = 'left';
    // nome: encolhe a letra até caber (até 28 px), só depois corta com "…"
    let fs = 40; ctx.font = `bold ${fs}px ui-monospace, Consolas, monospace`;
    while (ctx.measureText(row.name).width > 270 && fs > 28) ctx.font = `bold ${--fs}px ui-monospace, Consolas, monospace`;
    let name = row.name; while (ctx.measureText(name).width > 270 && name.length > 3) name = name.slice(0, -1);
    if (name !== row.name) name = name.slice(0, -1) + '…';
    ctx.fillText(name, TIP + 66, y + 1);
    ctx.fillStyle = '#ff8a5c'; ctx.font = 'bold 30px ui-monospace, Consolas, monospace';
    ctx.textAlign = 'right'; ctx.fillText(`${Math.round(row.dist)}m`, w - 14, y + 1);
  }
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
// v4.2: com UMA só volta (ciclo), as placas por caminho mais curto contradiziam a volta (a placa da saída
// "para trás" mandava fazer a volta ao contrário). Passa a haver UMA placa por nó, na saída que segue a
// volta, com o próximo destino e a distância AO LONGO da volta. order = nós pela ordem do circuito.
export function tourSigns(graph, labels, order) {
  const len = new Map(graph.edges.flatMap((e) => [[`${e.a}|${e.b}`, e.len], [`${e.b}|${e.a}`, e.len]]));
  const N = order.length, out = [];
  for (let i = 0; i < N; i++) {
    let dist = 0;
    for (let k = 1; k <= N; k++) {
      const from = order[(i + k - 1) % N], to = order[(i + k) % N];
      dist += len.get(`${from}|${to}`) ?? 0;
      if (labels.has(to)) { out.push({ at: order[i], to: order[(i + 1) % N], rows: [{ id: to, ...labels.get(to), dist }] }); break; }
    }
  }
  return out;
}

export function buildSigns(graph, labels, order = null) {
  const signs = order ? tourSigns(graph, labels, order) : exitSigns(graph, labels);
  const boards = signs.flatMap((s, i) => s.rows.map((row, j) => ({ sign: i, row, j })));

  // atlas: duas células por tábua (frente com a ponta à esquerda, costas com a ponta à direita)
  const rowsN = Math.ceil((boards.length * 2) / COLS);
  const canvas = document.createElement('canvas');
  canvas.width = CELL_W * COLS; canvas.height = CELL_H * rowsN;
  const ctx = canvas.getContext('2d');
  const cellXY = (i) => [(i % COLS) * CELL_W, Math.floor(i / COLS) * CELL_H];
  boards.forEach((b, i) => { drawBoard(ctx, ...cellXY(2 * i), b.row); drawBoard(ctx, ...cellXY(2 * i + 1), b.row, true); });
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  // UV de uma célula (flipY: o y do canvas cresce para baixo, o v da textura para cima); recuo de 2 px
  // para os níveis de mipmap não misturarem a célula vizinha
  const cellUV = (i) => {
    const c = i % COLS, r = Math.floor(i / COLS), ix = 2 / canvas.width, iy = 2 / canvas.height;
    return { u0: c / COLS + ix, u1: (c + 1) / COLS - ix, v0: 1 - (r + 1) / rowsN + iy, v1: 1 - r / rowsN - iy };
  };

  const pos = [], uv = [], idx = [];
  const quad = (corners, u, flip) => {
    const b = pos.length / 3;
    for (const p of corners) pos.push(p.x, p.y, p.z);
    uv.push(u.u0, u.v0, u.u1, u.v0, u.u1, u.v1, u.u0, u.v1);
    if (flip) idx.push(b, b + 2, b + 1, b, b + 3, b + 2); else idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
  };
  const postGeo = new THREE.CylinderGeometry(0.05, 0.06, 1, 6).translate(0, 0.5, 0);
  const posts = new THREE.InstancedMesh(postGeo, new THREE.MeshStandardMaterial({ color: 0x8a8a92, roughness: 0.6, metalness: 0.4 }), signs.length);
  const m4 = new THREE.Matrix4();
  // base de cada placa: poste à direita da estrada; as tábuas estendem-se do poste para a estrada
  const frames = signs.map((s, i) => {
    const c = graph.nodes.get(s.at), far = graph.nodes.get(s.to);
    const t = far.clone().addScaledVector(c, -far.dot(c)).normalize();          // saída: tangente para o destino
    const r = graph.plazaIds.has(s.at) ? PLAZA_R - 0.6 : RB_OUT + 0.7;
    const onRoad = c.clone().addScaledVector(t, r / RADIUS).normalize();
    const right = new THREE.Vector3().crossVectors(t, onRoad).normalize();      // direita de quem olha para fora
    const d = onRoad.clone().addScaledVector(right, (HALF + GAP + BOARD_W) / RADIUS).normalize();
    const up = d.clone();
    const out = t.clone().addScaledVector(up, -t.dot(up)).normalize();
    const x = new THREE.Vector3().crossVectors(out, up).normalize();            // direita de quem lê (de dentro)
    const base = up.clone().multiplyScalar(RADIUS + Math.max(heightAt(d), SEA) + 0.05);
    const height = TOP + 0.12;
    m4.makeBasis(x, up, out).scale(new THREE.Vector3(1, height, 1)).setPosition(base);
    posts.setMatrixAt(i, m4);
    world.obstacles.push({ dir: d.clone(), r: 0.2, type: 'sign' });
    return { base, up, out, x };
  });
  boards.forEach((b, i) => {
    const { base, up, out, x } = frames[b.sign];
    const yTop = TOP - b.j * (BOARD_H + BOARD_GAP);
    // a tábua vai do poste (x = 0) até BOARD_W para a esquerda (−x), onde está a estrada
    const corner = (sx, sy, dz) => base.clone().addScaledVector(x, -BOARD_W + sx * BOARD_W + 0.03)
      .addScaledVector(up, yTop - BOARD_H + sy * BOARD_H).addScaledVector(out, dz);
    quad([corner(0, 0, -0.07), corner(1, 0, -0.07), corner(1, 1, -0.07), corner(0, 1, -0.07)], cellUV(2 * i), false);   // frente
    // costas: vistas de fora, a esquerda e a direita trocam → u invertido (u0 ↔ u1) com a célula espelhada
    const u = cellUV(2 * i + 1);
    quad([corner(0, 0, -0.05), corner(1, 0, -0.05), corner(1, 1, -0.05), corner(0, 1, -0.05)], { ...u, u0: u.u1, u1: u.u0 }, true);
  });
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  // MeshBasic: legíveis à noite sem depender das luzes; alphaTest corta o canvas transparente fora da seta
  const mat = new THREE.MeshBasicMaterial({ map: tex, alphaTest: 0.5 });
  const group = new THREE.Group(); group.add(new THREE.Mesh(geo, mat), posts);
  return { group, count: signs.length, signs };
}
