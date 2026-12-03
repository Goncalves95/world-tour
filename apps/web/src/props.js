import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RADIUS, SEA, heightAt, biomeAt, injectPlanetLight } from './planet.js';
import { world } from './world.js';

// ============================================================================
//  Árvores, cactos e rochas — com colisão (o carro bate neles)
// ============================================================================
//  Distribuição: ESPIRAL DE FIBONACCI na esfera. Para i = 0..N−1:
//     y = 1 − 2(i + ½)/N          (fatias de igual área: em latitude, a área é proporcional a Δy)
//     φ = i · π(3 − √5)           (ângulo de ouro ≈ 137.5°: nunca alinha pontos em "raios")
//  → N pontos quase uniformes, sem aglomerados nem polos densos (ao contrário de lat/lon aleatórias).
//  Cada ponto é deslocado um pouco (PRNG com semente fixa) para não parecer uma grelha,
//  e "sorteia" um objeto conforme o bioma.
//
//  Desenho: um InstancedMesh por tipo → 1 draw call para centenas de objetos.
//  Colisão: cada objeto é um círculo (dir, r) registado em world.obstacles.
// ============================================================================

// PRNG determinístico (mulberry32): o mesmo mundo em todas as execuções.
function mulberry32(seed) {
  return () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Junta peças com uma cor por peça (atributo 'color') numa só geometria.
function colored(geo, hex) {
  const g = geo.index ? geo.toNonIndexed() : geo;   // os poliedros do three já não são indexados
  const c = new THREE.Color(hex);
  const arr = new Float32Array(g.attributes.position.count * 3);
  for (let i = 0; i < arr.length; i += 3) arr.set([c.r, c.g, c.b], i);
  g.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  g.deleteAttribute('uv');
  return g;
}

// Modelos low-poly (frente irrelevante; base em y=0). r = raio de colisão para escala 1.
const MODELS = {
  pine: {
    r: 0.45,
    geo: () => mergeGeometries([
      colored(new THREE.CylinderGeometry(0.12, 0.17, 0.9, 5).translate(0, 0.45, 0), 0x4a3423),
      colored(new THREE.ConeGeometry(0.95, 1.5, 6).translate(0, 1.45, 0), 0x2f5d34),
      colored(new THREE.ConeGeometry(0.7, 1.2, 6).translate(0, 2.2, 0), 0x3a6e3c),
    ]),
  },
  round: {
    r: 0.45,
    geo: () => mergeGeometries([
      colored(new THREE.CylinderGeometry(0.12, 0.16, 1.0, 5).translate(0, 0.5, 0), 0x5a3d26),
      colored(new THREE.IcosahedronGeometry(0.85, 0).translate(0, 1.55, 0), 0x6f9440),
    ]),
  },
  cactus: {
    r: 0.3,
    geo: () => mergeGeometries([
      colored(new THREE.CylinderGeometry(0.18, 0.2, 1.7, 6).translate(0, 0.85, 0), 0x4f7a3a),
      colored(new THREE.CylinderGeometry(0.1, 0.1, 0.6, 5).translate(0.32, 1.0, 0), 0x4f7a3a),
      colored(new THREE.CylinderGeometry(0.1, 0.1, 0.36, 5).rotateZ(Math.PI / 2).translate(0.18, 0.72, 0), 0x4f7a3a),
      colored(new THREE.CylinderGeometry(0.09, 0.09, 0.5, 5).translate(-0.3, 1.2, 0), 0x4f7a3a),
      colored(new THREE.CylinderGeometry(0.09, 0.09, 0.3, 5).rotateZ(Math.PI / 2).translate(-0.16, 0.95, 0), 0x4f7a3a),
    ]),
  },
  snowpine: {
    r: 0.45,
    geo: () => mergeGeometries([
      colored(new THREE.CylinderGeometry(0.12, 0.17, 0.9, 5).translate(0, 0.45, 0), 0x4a3423),
      colored(new THREE.ConeGeometry(0.95, 1.5, 6).translate(0, 1.45, 0), 0x2f5d44),
      colored(new THREE.ConeGeometry(0.7, 1.2, 6).translate(0, 2.2, 0), 0xf2f6fb),    // copa nevada
    ]),
  },
  palm: {
    r: 0.35,
    // tronco inclinado em 3 segmentos (cada vez mais torto) + 6 folhas a cair à volta do topo
    geo: () => {
      const parts = [];
      let x = 0, y = 0;
      for (let k = 0; k < 3; k++) {
        const seg = new THREE.CylinderGeometry(0.1 - k * 0.015, 0.13 - k * 0.015, 0.8, 6).rotateZ(-0.12 * (k + 1)).translate(x + 0.05 * (k + 1), y + 0.4, 0);
        parts.push(colored(seg, 0x8a6a45));
        x += 0.1 * (k + 1); y += 0.78;
      }
      for (let k = 0; k < 6; k++) {
        const leaf = new THREE.BoxGeometry(1.1, 0.04, 0.26).translate(0.55, 0, 0).rotateZ(-0.45).rotateY((k / 6) * Math.PI * 2).translate(x, y + 0.05, 0);
        parts.push(colored(leaf, k % 2 ? 0x3f8a3a : 0x4fa045));
      }
      return mergeGeometries(parts);
    },
  },
  rock: {
    r: 0.6,
    geo: () => colored(new THREE.DodecahedronGeometry(0.65, 0).translate(0, 0.25, 0), 0x77736e),
  },
};

// Probabilidade de cada objeto por bioma (por ponto da espiral, ~1.3 u de espaçamento).
const ODDS = {
  forest: [['pine', 0.42], ['rock', 0.03]],
  plains: [['round', 0.06], ['rock', 0.03]],
  desert: [['cactus', 0.04], ['rock', 0.08]],
  isle: [['snowpine', 0.15], ['rock', 0.03]],
  tropic: [['palm', 0.16], ['rock', 0.02]],
};

export function scatterProps({ zones, avoid = [], N = 12000, seed = 7 }) {
  const rand = mulberry32(seed);
  const golden = Math.PI * (3 - Math.sqrt(5));
  const items = { pine: [], round: [], cactus: [], rock: [], snowpine: [], palm: [] };
  const zoneCos = Math.cos(9 / RADIUS), avoidCos = Math.cos(6 / RADIUS);
  const d = new THREE.Vector3(), e1 = new THREE.Vector3(), e2 = new THREE.Vector3();

  for (let i = 0; i < N; i++) {
    const y = 1 - (2 * (i + 0.5)) / N, rr = Math.sqrt(1 - y * y), phi = i * golden;
    d.set(Math.cos(phi) * rr, y, Math.sin(phi) * rr);
    // desvio aleatório no plano tangente (±0.5 u)
    e1.set(0, 1, 0).cross(d); if (e1.lengthSq() < 1e-6) e1.set(1, 0, 0); e1.normalize();
    e2.crossVectors(d, e1);
    d.addScaledVector(e1, (rand() - 0.5) / RADIUS).addScaledVector(e2, (rand() - 0.5) / RADIUS).normalize();
    const roll = rand(), sc = 0.8 + rand() * 0.5, yaw = rand() * Math.PI * 2;

    const { s, biome } = biomeAt(d);
    if (s < 0.05) continue;                                        // mar e praia
    const h = heightAt(d);
    if (h < SEA + 0.08) continue;                                  // lagos interiores
    if (zones.some((z) => z.dot(d) > zoneCos)) continue;           // espaço à volta dos faróis
    if (avoid.some((a) => a.dot(d) > avoidCos)) continue;          // ponto de partida do carro
    // escolher o objeto: percorre as probabilidades acumuladas
    let pick = null, acc = 0;
    for (const [type, p] of ODDS[biome]) { acc += p; if (roll < acc) { pick = type; break; } }
    if (!pick) continue;
    const road = world.nearestRoad(d);
    if (road && road.dist < world.roadHalfWidth + 1.8) continue;   // estrada livre
    items[pick].push({ dir: d.clone(), h, sc, yaw });
  }

  const group = new THREE.Group();
  const m = new THREE.Matrix4(), x = new THREE.Vector3(), z = new THREE.Vector3(), q = new THREE.Vector3();
  const tint = new THREE.Color();
  let count = 0;
  for (const [type, list] of Object.entries(items)) {
    if (!list.length) continue;
    const mat = injectPlanetLight(new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.9 }));
    const mesh = new THREE.InstancedMesh(MODELS[type].geo(), mat, list.length);
    list.forEach((it, k) => {
      // base local: y = "cima" (dir), x e z tangentes rodadas pelo yaw aleatório
      const up = it.dir;
      q.set(0, 1, 0).cross(up); if (q.lengthSq() < 1e-6) q.set(1, 0, 0); q.normalize();
      const q2 = new THREE.Vector3().crossVectors(up, q);
      x.copy(q).multiplyScalar(Math.cos(it.yaw)).addScaledVector(q2, Math.sin(it.yaw));
      z.crossVectors(x, up);
      // rochas: escala não uniforme (achatadas/alongadas) para não parecerem todas iguais
      const sy = type === 'rock' ? it.sc * (0.6 + 0.5 * ((k * 0.618) % 1)) : it.sc;
      m.makeBasis(x, up, z).scale(new THREE.Vector3(it.sc, sy, it.sc))
        .setPosition(up.clone().multiplyScalar(RADIUS + it.h - 0.05));
      mesh.setMatrixAt(k, m);
      // ±12% de brilho por instância (multiplica a cor por vértice)
      mesh.setColorAt(k, tint.setScalar(0.88 + ((k * 0.381) % 1) * 0.24));
      world.obstacles.push({ dir: it.dir, r: MODELS[type].r * it.sc, type });
    });
    group.add(mesh);
    count += list.length;
  }
  return { group, count, byType: Object.fromEntries(Object.entries(items).map(([k, v]) => [k, v.length])) };
}
