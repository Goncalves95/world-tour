import { RADIUS, SEA, heightAt } from './planet.js';

// ============================================================================
//  Mundo: perguntas sobre a superfície que o carro, o Sky e o portal fazem.
//  As estradas (roads.js) e os obstáculos (props.js) registam-se aqui depois de criados.
// ============================================================================
//  Distâncias na esfera: para dois vetores unitários a e b, o ângulo entre eles é acos(a·b)
//  e a distância AO LONGO da superfície é esse ângulo × R. Para testes "mais perto do que d"
//  não precisamos do acos: a·b > cos(d/R) é equivalente e mais barato.
// ============================================================================

export const world = {
  road: [],            // amostras da rede de estradas: { dir, deck, bridge }
  roadHalfWidth: 1.6,
  obstacles: [],       // { dir, r } (árvores, rochas)

  // Amostra de estrada mais próxima (força bruta: ~600 amostras, barato).
  nearestRoad(dir) {
    let best = null, bestDot = -2;
    for (const s of this.road) {
      const d = s.dir.dot(dir);
      if (d > bestDot) { bestDot = d; best = s; }
    }
    return best ? { sample: best, dist: Math.acos(Math.min(bestDot, 1)) * RADIUS } : null;
  },

  // Em cima da estrada? (com 0.3 u de folga lateral)
  roadAt(dir) {
    const n = this.nearestRoad(dir);
    return n && n.dist < this.roadHalfWidth + 0.3 ? n.sample : null;
  },

  // Altura da superfície onde se assenta: tabuleiro da estrada/ponte, senão terreno ou mar.
  surfaceAt(dir) {
    const r = this.roadAt(dir);
    if (r) return r.deck;
    return Math.max(heightAt(dir), SEA);
  },

  // Pode-se conduzir aqui? Terra firme ou estrada (as pontes são estrada).
  drivable(dir) {
    return heightAt(dir) > SEA + 0.03 || this.roadAt(dir) !== null;
  },

  // Penetração máxima de um círculo de raio 'radius' (centrado em dir) nos obstáculos.
  // 0 = sem contacto. Devolve também o obstáculo, para efeitos.
  penetration(dir, radius) {
    let worst = 0, hit = null;
    for (const o of this.obstacles) {
      const reach = (radius + o.r) / RADIUS;            // ângulo máximo de contacto
      const dot = o.dir.dot(dir);
      if (dot < Math.cos(reach)) continue;               // teste barato, sem acos
      const pen = reach - Math.acos(Math.min(dot, 1));
      if (pen > worst) { worst = pen; hit = o; }
    }
    return { pen: worst * RADIUS, hit };
  },
};
