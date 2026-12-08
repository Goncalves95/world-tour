import * as THREE from 'three';
import { RADIUS, SEA, heightAt, latLonToDir } from './planet.js';
import { world } from './world.js';

// ============================================================================
//  Estradas entre zonas, com pontes sobre o mar
// ============================================================================
//  Cada estrada é o arco de círculo máximo entre duas zonas, amostrado a cada STEP u com slerp:
//     p(t) = a·sin((1−t)θ)/sin θ + b·sin(tθ)/sin θ,   θ = acos(a·b)
//  (anda SOBRE a esfera a velocidade constante; um lerp normal cortaria por dentro do planeta).
//
//  Altura do tabuleiro: sobre água fica a BRIDGE_H acima do mar; em terra, LIFT acima do chão.
//  Rampas: "dilatação max-plus" da altura bruta com um declive máximo:
//     deck_i = max_j ( raw_j − SLOPE·|i−j|·STEP )
//  → cada ponto fica pelo menos tão alto como qualquer vizinho menos o declive × distância,
//  o que transforma o degrau terra→ponte numa rampa de declive SLOPE (12%).
// ============================================================================

// Pares de zonas ligadas: uma estrada dentro de cada continente + um anel entre continentes.
// Pontos de passagem sem farol (ilhas): também têm rotunda. Ver CONTINENTS em planet.js.
export const WAYPOINTS = [
  // a ilha tropical a leste (15°, 90°) é a Cozinha do Chef (uma zona, com farol próprio)
  { id: 'isl-s', lat: 15, lon: 210 },
  // ilha tropical a oeste = INÍCIO: em vez de rotunda, um parque de estacionamento (sem ilha central)
  { id: 'inicio', lat: 15, lon: 330, plaza: true },
  { id: 'antarctica', lat: -90, lon: 0 },
];
// v4.1: UM SÓ CIRCUITO que passa uma vez por cada destino e volta ao início (ciclo hamiltoniano), em vez
// de uma rede com atalhos. Feedback de quem experimentou: com várias estradas a ligar o mesmo destino,
// passava-se várias vezes pelo mesmo monumento. Todos os troços já existiam; só se removeram 4
// (InkFlow–Contactos, Lumen–Antártida, Elite–Energy, OnlyDevs–Destino).
// Volta: Início → InkFlow → Lumen → Cozinha → Elite → Farol (polo norte) → OnlyDevs → ilha → Energy
//        → Antártida (polo sul) → Destino por visitar → Início.
export const ROUTES = [
  ['inicio', 'inkflow'], ['inkflow', 'lumen'], ['lumen', 'kitchen'], ['kitchen', 'elite'],
  ['elite', 'contacts'], ['contacts', 'onlydevs'], ['onlydevs', 'isl-s'], ['isl-s', 'energy'],
  ['energy', 'antarctica'], ['antarctica', 'future'], ['future', 'inicio'],
];
// nós pela ordem da volta (para as placas e para o GPS): a sequência que os ROUTES encadeiam
export const TOUR = ROUTES.map(([a]) => a);
const STEP = 0.5, HALF = 1.6, BRIDGE_H = 0.7, SLOPE = 0.12, LIFT = 0.1, RAIL_H = 0.35;
const ASPHALT = new THREE.Color(0x2b2b31), DECK = new THREE.Color(0x6b5238), RAIL = new THREE.Color(0x8a6a48);
const CURB = new THREE.Color(0x9a9aa2), ISLAND = new THREE.Color(0x4a4840), PLAZA = new THREE.Color(0x34343b);
// Rotunda em cada zona: ilha central (onde fica o monumento do projeto) e anel de asfalto.
export const RB_IN = 2.6, RB_MID = 4.0, RB_OUT = 5.4;
export const PLAZA_R = 8;   // raio do parque de estacionamento do Início

function slerp(a, b, t) {
  const th = Math.acos(THREE.MathUtils.clamp(a.dot(b), -1, 1));
  if (th < 1e-6) return a.clone();
  const s = Math.sin(th);
  return a.clone().multiplyScalar(Math.sin((1 - t) * th) / s).addScaledVector(b, Math.sin(t * th) / s);
}

export function buildRoads(beacons) {
  const wps = WAYPOINTS.map((w) => ({ id: w.id, dir: latLonToDir(w.lat, w.lon), plaza: !!w.plaza }));
  const plazaIds = new Set(wps.filter((w) => w.plaza).map((w) => w.id));
  const plazaRoads = {};   // id do parque → direções (tangentes) das estradas que saem dele
  const dirOf = new Map([...beacons.map((b) => [b.zone.id, b.dir]), ...wps.map((w) => [w.id, w.dir])]);
  const pos = [], col = [], idx = [];
  const dash = [];
  const pillars = [];
  let bridgeLen = 0, roadLen = 0;
  const routeDirs = new Map();   // 'a|b' → pontos do traçado (de a para b), para o GPS desenhar o caminho

  const vert = (p, c) => { pos.push(p.x, p.y, p.z); col.push(c.r, c.g, c.b); return pos.length / 3 - 1; };

  for (const [ia, ib] of ROUTES) {
    const a = dirOf.get(ia), b = dirOf.get(ib);
    if (!a || !b) continue;
    const n = Math.ceil((Math.acos(THREE.MathUtils.clamp(a.dot(b), -1, 1)) * RADIUS) / STEP);
    const dirs = [], h = [], raw = [];
    // Num círculo máximo, a direção LATERAL é a mesma em todo o arco: a normal do plano do
    // círculo, a×b. As bordas da estrada ficam em d ± nrm·HALF/R. Usar o máximo da altura no
    // eixo e nas duas bordas evita que, numa encosta (dunas), o terreno rompa pela beira da
    // estrada (aparecia como "dentes" escuros ao longo da berma — v1.5a).
    const nrm = new THREE.Vector3().crossVectors(a, b).normalize();
    const edge = (d, s) => d.clone().addScaledVector(nrm, (s * HALF) / RADIUS).normalize();
    for (let i = 0; i <= n; i++) {
      const d = slerp(a, b, i / n).normalize();
      dirs.push(d);
      h.push(heightAt(d));
      const top = Math.max(h[i], heightAt(edge(d, 1)), heightAt(edge(d, -1)));
      raw.push(h[i] < SEA + 0.05 ? BRIDGE_H : top + LIFT);
    }
    routeDirs.set(`${ia}|${ib}`, dirs);
    // dilatação max-plus (janela = distância a que a rampa já não importa)
    const W = Math.ceil(BRIDGE_H / (SLOPE * STEP)) + 1;
    const deck = raw.map((_, i) => {
      let m = -Infinity;
      for (let j = Math.max(0, i - W); j <= Math.min(n, i + W); j++) m = Math.max(m, raw[j] - SLOPE * Math.abs(i - j) * STEP);
      return m;
    });

    // Só é PONTE um troço levantado com água a menos de W amostras (a rampa de acesso).
    // Sem esta condição, a dilatação levantava o tabuleiro sobre as cavas entre dunas e o deserto
    // ficava cheio de "pontes" de 1-2 m com guardas de madeira (v1.2a).
    const water = h.map((v) => v < SEA + 0.05);
    const nearWater = water.map((_, i) => water.slice(Math.max(0, i - W), Math.min(n, i + W) + 1).some(Boolean));
    // Flags "é ponte" limpas com morfologia matemática 1D (v2.2): junto à costa, pequenas cavas
    // levantavam a rampa e criavam fragmentos de ponte de 0.5-2 m, com guardas soltas.
    //  - FECHO: preencher buracos < 8 amostras (4 u) entre troços de ponte (sem ponte-estrada-ponte);
    //  - ABERTURA: apagar troços de ponte < 6 amostras (3 u) → passam a estrada normal, sem guardas.
    let isBridge = h.map((_, i) => nearWater[i] && deck[i] > h[i] + LIFT + 0.05);
    const runs = (arr, val) => { const out = []; let st = -1;
      for (let i = 0; i <= arr.length; i++) { const v = i < arr.length && arr[i] === val;
        if (v && st < 0) st = i; if (!v && st >= 0) { out.push([st, i - 1]); st = -1; } } return out; };
    for (const [a0, a1] of runs(isBridge, false)) if (a0 > 0 && a1 < n && a1 - a0 + 1 < 8) for (let i = a0; i <= a1; i++) isBridge[i] = true;
    for (const [a0, a1] of runs(isBridge, true)) if (a1 - a0 + 1 < 6) for (let i = a0; i <= a1; i++) isBridge[i] = false;

    let prevL = -1, prevR = -1, prevRailL = -1, prevRailR = -1;
    // a estrada acaba no anel da rotunda (ou na borda do parque de estacionamento)
    // No parque a estrada entra 2.5 u para DENTRO: o fim da fita é um corte reto e a borda do parque é curva;
    // se a estrada acabasse na borda ficavam "buracos" triangulares nos cantos (visto pelo Fernando, v3.0a).
    const trimA = Math.cos((plazaIds.has(ia) ? PLAZA_R - 2.5 : RB_OUT - 0.5) / RADIUS);
    const trimB = Math.cos((plazaIds.has(ib) ? PLAZA_R - 2.5 : RB_OUT - 0.5) / RADIUS);
    for (const [pid, here, there] of [[ia, a, b], [ib, b, a]]) {
      if (plazaIds.has(pid)) (plazaRoads[pid] ||= []).push({ t: there.clone().addScaledVector(here, -there.dot(here)).normalize(), to: pid === ia ? ib : ia });
    }
    for (let i = 0; i <= n; i++) {
      const d = dirs[i];
      // dentro de uma rotunda: a estrada acaba no anel (sem fitas sobrepostas no centro da zona)
      if (d.dot(a) > trimA || d.dot(b) > trimB) { prevL = prevR = prevRailL = prevRailR = -1; continue; }
      const bridge = isBridge[i];   // levantado, junto à água, e depois de limpo (fecho + abertura)
      // tangente por diferenças centrais, projetada no plano tangente; lado = t × d
      const t = dirs[Math.min(n, i + 1)].clone().sub(dirs[Math.max(0, i - 1)]);
      t.addScaledVector(d, -t.dot(d)).normalize();
      const side = new THREE.Vector3().crossVectors(t, d).normalize();
      const c = d.clone().multiplyScalar(RADIUS + deck[i]);
      const L = vert(c.clone().addScaledVector(side, HALF), bridge ? DECK : ASPHALT);
      const Rv = vert(c.clone().addScaledVector(side, -HALF), bridge ? DECK : ASPHALT);
      if (prevL >= 0) idx.push(prevL, prevR, L, prevR, Rv, L);
      prevL = L; prevR = Rv;

      // guardas da ponte: faixas verticais nos dois lados
      if (bridge) {
        const up = d.clone().multiplyScalar(RAIL_H);
        const lb = c.clone().addScaledVector(side, HALF), rb = c.clone().addScaledVector(side, -HALF);
        const l0 = vert(lb, RAIL), l1 = vert(lb.clone().add(up), RAIL);
        const r0 = vert(rb, RAIL), r1 = vert(rb.clone().add(up), RAIL);
        if (prevRailL >= 0) {
          idx.push(prevRailL, l0, prevRailL + 1, l0, l1, prevRailL + 1);
          idx.push(prevRailR, r0, prevRailR + 1, r0, r1, prevRailR + 1);
        }
        prevRailL = l0; prevRailR = r0;
        bridgeLen += STEP;
        // pilares a cada 3 u, só sobre água: do fundo do mar até ao tabuleiro
        if (h[i] < SEA && i % 6 === 0) {
          for (const sgn of [1, -1]) pillars.push({ base: d, side, sgn, h0: h[i], h1: deck[i] });
        }
      } else { prevRailL = prevRailR = -1; }
      roadLen += STEP;

      // traço central: 1 u pintado a cada 2.5 u (sem entrar na rotunda)
      if (i % 5 === 0 && i + 2 <= n && dirs[i + 2].dot(a) <= trimA && dirs[i + 2].dot(b) <= trimB) dash.push({ i, dirs, deck, side, t });

      // edge/i/n: em que estrada está a amostra e onde (o GPS mede a distância até cada ponta)
      world.road.push({ dir: d, deck: deck[i], bridge, edge: `${ia}|${ib}`, i, n });
    }
  }

  // --- Rotundas: uma por zona. Anel de asfalto entre RB_IN e RB_OUT, ilha central elevada. ---
  // Ponto à distância r e ângulo θ do centro da zona: dir + (e1·cos θ + e2·sin θ)·r/R, normalizado
  // (e1, e2 = base do plano tangente; para r ≪ R o erro desta aproximação é desprezável).
  const dashRing = [];
  const at = (c, e1, e2, r, th) => c.clone().addScaledVector(e1, Math.cos(th) * r / RADIUS)
    .addScaledVector(e2, Math.sin(th) * r / RADIUS).normalize();
  // --- Parques de estacionamento (Início): disco pavimentado com lugares marcados, SEM ilha central ---
  const plazas = [];
  for (const w of wps.filter((x) => x.plaza)) {
    const c = w.dir;
    const ref = Math.abs(c.y) > 0.99 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0);
    const e1 = ref.clone().cross(c).normalize(), e2 = new THREE.Vector3().crossVectors(c, e1);
    const at = (r, th) => c.clone().addScaledVector(e1, Math.cos(th) * r / RADIUS).addScaledVector(e2, Math.sin(th) * r / RADIUS).normalize();
    const S = 48, radii = [PLAZA_R * 0.33, PLAZA_R * 0.66, PLAZA_R];
    // o pavimento fica 3 cm abaixo da estrada: onde se sobrepõem, a estrada fica sempre por cima (sem z-fighting)
    const PL = LIFT - 0.03;
    const ci = vert(c.clone().multiplyScalar(RADIUS + heightAt(c) + PL), PLAZA);
    const rings = radii.map((r) => Array.from({ length: S + 1 }, (_, s) => { const d = at(r, (s / S) * Math.PI * 2); return vert(d.multiplyScalar(RADIUS + heightAt(d.clone().normalize()) + PL), PLAZA); }));
    for (let s = 0; s < S; s++) idx.push(ci, rings[0][s], rings[0][s + 1]);
    for (let j = 0; j < rings.length - 1; j++) for (let s = 0; s < S; s++) {
      const a0 = rings[j][s], a1 = rings[j][s + 1], b0 = rings[j + 1][s], b1 = rings[j + 1][s + 1];
      idx.push(a0, b0, a1, b0, b1, a1);
    }
    // amostras de "estrada" numa grelha (o carro sabe que está em asfalto; velocidade máxima)
    for (let x = -PLAZA_R; x <= PLAZA_R; x += 1.5) for (let y = -PLAZA_R; y <= PLAZA_R; y += 1.5) {
      if (x * x + y * y > PLAZA_R * PLAZA_R) continue;
      const d = c.clone().addScaledVector(e1, x / RADIUS).addScaledVector(e2, y / RADIUS).normalize();
      world.road.push({ dir: d, deck: heightAt(d) + LIFT, bridge: false, node: w.id });
    }
    plazas.push({ id: w.id, dir: c.clone(), roads: plazaRoads[w.id] || [] });
  }

  for (const { dir: c, id: nodeId } of [...beacons.map((b) => ({ dir: b.dir, id: b.zone.id })), ...wps.filter((x) => !x.plaza)]) {
    // base do plano tangente; no polo, (0,1,0)×c ≈ 0 → usar outro eixo de referência
    const ref = Math.abs(c.y) > 0.99 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0);
    const e1 = ref.cross(c).normalize(), e2 = new THREE.Vector3().crossVectors(c, e1);
    const S = 48, radii = [RB_IN - 0.25, RB_IN, RB_MID, RB_OUT];
    const ring = [];   // ring[j][s] = índice do vértice
    radii.forEach((r, j) => {
      ring.push([]);
      for (let s = 0; s <= S; s++) {
        const d = at(c, e1, e2, r, (s / S) * Math.PI * 2);
        const lift = j === 0 ? LIFT + 0.15 : LIFT;                       // lancil da ilha, mais alto
        ring[j].push(vert(d.multiplyScalar(RADIUS + heightAt(d.clone().normalize()) + lift), j === 0 ? CURB : ASPHALT));
      }
    });
    for (let j = 0; j < radii.length - 1; j++) {
      for (let s = 0; s < S; s++) {
        const a0 = ring[j][s], a1 = ring[j][s + 1], b0 = ring[j + 1][s], b1 = ring[j + 1][s + 1];
        idx.push(a0, b0, a1, b0, b1, a1);   // j=0: face do lancil (topo da ilha → asfalto); j≥1: anel
      }
    }
    // topo da ilha: leque a partir do centro
    const ci = vert(c.clone().multiplyScalar(RADIUS + heightAt(c) + LIFT + 0.15), ISLAND);
    const top = [];
    for (let s = 0; s <= S; s++) {
      const d = at(c, e1, e2, RB_IN - 0.25, (s / S) * Math.PI * 2);
      top.push(vert(d.multiplyScalar(RADIUS + heightAt(d.clone().normalize()) + LIFT + 0.15), ISLAND));
    }
    for (let s = 0; s < S; s++) idx.push(ci, top[s], top[s + 1]);
    // traço circular a meio do anel + amostras de estrada (para o carro saber que está em asfalto)
    for (let s = 0; s < 24; s++) {
      const t0 = (s / 24) * Math.PI * 2, t1 = t0 + Math.PI / 24;
      dashRing.push([at(c, e1, e2, RB_MID, t0), at(c, e1, e2, RB_MID, t1), c]);
      const d = at(c, e1, e2, RB_MID, t0);
      world.road.push({ dir: d, deck: heightAt(d) + LIFT, bridge: false, node: nodeId });   // amostra do anel: está no nó
    }
    // a ilha é um obstáculo (o carro dá a volta à rotunda, não passa por cima do monumento)
    world.obstacles.push({ dir: c.clone(), r: RB_IN - 0.2, type: 'island' });
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  // polygonOffset: puxa a estrada para a frente no depth buffer, para não "lutar" (z-fighting)
  // com as facetas do terreno, que é linear por partes e às vezes fica acima da altura analítica.
  const roadMat = new THREE.MeshStandardMaterial({
    vertexColors: true, roughness: 0.9, side: THREE.DoubleSide,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
  });
  const group = new THREE.Group();
  group.add(new THREE.Mesh(geo, roadMat));

  // traços: quadriláteros finos ao longo do eixo
  const dp = [];
  for (const { i, dirs, deck, side } of dash) {
    const p0 = dirs[i].clone().multiplyScalar(RADIUS + deck[i] + 0.02);
    const p1 = dirs[i + 2].clone().multiplyScalar(RADIUS + deck[i + 2] + 0.02);
    const w = side.clone().multiplyScalar(0.08);
    dp.push(...p0.clone().add(w).toArray(), ...p0.clone().sub(w).toArray(), ...p1.clone().add(w).toArray(),
            ...p0.clone().sub(w).toArray(), ...p1.clone().sub(w).toArray(), ...p1.clone().add(w).toArray());
  }
  // traços da rotunda: quadriláteros finos ao longo do círculo; largura na direção radial
  for (const [d0, d1, c] of dashRing) {
    const p0 = d0.clone().multiplyScalar(RADIUS + heightAt(d0) + LIFT + 0.02);
    const p1 = d1.clone().multiplyScalar(RADIUS + heightAt(d1) + LIFT + 0.02);
    const w = d0.clone().sub(c).addScaledVector(d0, -d0.clone().sub(c).dot(d0)).normalize().multiplyScalar(0.08);
    dp.push(...p0.clone().add(w).toArray(), ...p0.clone().sub(w).toArray(), ...p1.clone().add(w).toArray(),
            ...p0.clone().sub(w).toArray(), ...p1.clone().sub(w).toArray(), ...p1.clone().add(w).toArray());
  }
  const dashGeo = new THREE.BufferGeometry();
  dashGeo.setAttribute('position', new THREE.Float32BufferAttribute(dp, 3));
  group.add(new THREE.Mesh(dashGeo, new THREE.MeshBasicMaterial({
    color: 0xbfbfc6, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4,
  })));

  // pilares: um InstancedMesh (1 draw call para todos). Caixa com a base em y=0, escalada em y.
  if (pillars.length) {
    const pg = new THREE.BoxGeometry(0.3, 1, 0.3).translate(0, 0.5, 0);
    const pm = new THREE.InstancedMesh(pg, new THREE.MeshStandardMaterial({ color: 0x4a3a2a, roughness: 0.9 }), pillars.length);
    const m = new THREE.Matrix4(), z = new THREE.Vector3();
    pillars.forEach((p, k) => {
      const up = p.base, x = p.side, height = p.h1 - p.h0;
      z.crossVectors(x, up);
      const o = up.clone().multiplyScalar(RADIUS + p.h0).addScaledVector(x, p.sgn * HALF * 0.85);
      m.makeBasis(x, up, z).scale(new THREE.Vector3(1, height, 1)).setPosition(o);
      pm.setMatrixAt(k, m);
    });
    group.add(pm);
  }
  // grafo da rede (para as placas de direção): nós = zonas + pontos de passagem; arestas = estradas,
  // com o comprimento do arco entre os centros (θ·R)
  const edges = ROUTES.filter(([a, b]) => dirOf.has(a) && dirOf.has(b))
    .map(([a, b]) => ({ a, b, key: `${a}|${b}`, pts: routeDirs.get(`${a}|${b}`),
      len: Math.acos(THREE.MathUtils.clamp(dirOf.get(a).dot(dirOf.get(b)), -1, 1)) * RADIUS }));
  const graph = { nodes: dirOf, edges, plazaIds };
  return { group, roadLen, bridgeLen, samples: world.road.length, waypoints: wps.map((w) => w.dir), plazas, graph };
}
