import * as THREE from 'three';
import { RADIUS, SEA, heightAt } from './planet.js';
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
export const ROUTES = [
  ['inkflow', 'lumen'], ['elite', 'energy'], ['onlydevs', 'future'],     // dentro de cada continente
  ['lumen', 'elite'], ['energy', 'onlydevs'], ['future', 'inkflow'],     // entre continentes (pontes)
];
const STEP = 0.5, HALF = 1.6, BRIDGE_H = 0.7, SLOPE = 0.12, LIFT = 0.1, RAIL_H = 0.35;
const ASPHALT = new THREE.Color(0x2b2b31), DECK = new THREE.Color(0x6b5238), RAIL = new THREE.Color(0x8a6a48);

function slerp(a, b, t) {
  const th = Math.acos(THREE.MathUtils.clamp(a.dot(b), -1, 1));
  if (th < 1e-6) return a.clone();
  const s = Math.sin(th);
  return a.clone().multiplyScalar(Math.sin((1 - t) * th) / s).addScaledVector(b, Math.sin(t * th) / s);
}

export function buildRoads(beacons) {
  const dirOf = new Map(beacons.map((b) => [b.zone.id, b.dir]));
  const pos = [], col = [], idx = [];
  const dash = [];
  const pillars = [];
  let bridgeLen = 0, roadLen = 0;

  const vert = (p, c) => { pos.push(p.x, p.y, p.z); col.push(c.r, c.g, c.b); return pos.length / 3 - 1; };

  for (const [ia, ib] of ROUTES) {
    const a = dirOf.get(ia), b = dirOf.get(ib);
    if (!a || !b) continue;
    const n = Math.ceil((Math.acos(THREE.MathUtils.clamp(a.dot(b), -1, 1)) * RADIUS) / STEP);
    const dirs = [], h = [], raw = [];
    for (let i = 0; i <= n; i++) {
      const d = slerp(a, b, i / n).normalize();
      dirs.push(d);
      h.push(heightAt(d));
      raw.push(h[i] < SEA + 0.05 ? BRIDGE_H : h[i] + LIFT);
    }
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

    let prevL = -1, prevR = -1, prevRailL = -1, prevRailR = -1;
    for (let i = 0; i <= n; i++) {
      const d = dirs[i];
      const bridge = nearWater[i] && deck[i] > h[i] + LIFT + 0.05;   // levantado E junto à água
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

      // traço central: 1 u pintado a cada 2.5 u
      if (i % 5 === 0 && i + 2 <= n) dash.push({ i, dirs, deck, side, t });

      world.road.push({ dir: d, deck: deck[i], bridge });
    }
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
  return { group, roadLen, bridgeLen, samples: world.road.length };
}
