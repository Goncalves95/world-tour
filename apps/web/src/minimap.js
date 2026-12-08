// ============================================================================
//  Minimapa: vista de cima à volta do carro, com mar, biomas, estradas, pontes e rotundas.
//
//  1) No arranque pinta-se UMA imagem do mundo inteiro em projeção EQUIRETANGULAR
//     (x = longitude, y = latitude), com as mesmas funções do terreno (biomeAt/heightAt),
//     e desenham-se as estradas por cima.
//  2) Em cada frame, o minimapa usa uma projeção AZIMUTAL EQUIDISTANTE centrada no carro e com a
//     frente para cima: para cada píxel (u, v) [unidades do mundo, u = direita, v = frente]
//        ρ = |(u, v)| / R                       (ângulo ao centro do planeta = arco / raio)
//        d = dir·cos ρ + (u·right + v·fwd)/|(u, v)| · sin ρ
//     e lê a cor da imagem em (longitude, latitude) de d. As distâncias a partir do carro são
//     exatas (é a projeção dos mapas "centrados num ponto").
// ============================================================================
import * as THREE from 'three';
import { RADIUS, biomeAt, heightAt, latLonToDir } from './planet.js';
import { world } from './world.js';

const C = (hex) => [(hex >> 16) & 255, (hex >> 8) & 255, hex & 255];
const COL = {
  deep: C(0x10283d), shallow: C(0x1f4a63), beach: C(0xcdb98a), lake: C(0x24536e),
  plains: C(0x6d8f3e), forest: C(0x2f5e33), desert: C(0xc49a5c), isle: C(0xdde6ef),
  tropicSand: C(0xd8c58f), tropic: C(0x4f9a52),
};

// Imagem equiretangular do mundo (W × H). Devolve { data, W, H } (RGBA).
export function buildWorldMap(W = 768, H = 384) {
  const canvas = document.createElement('canvas'); canvas.width = W; canvas.height = H;
  const ctx = canvas.getContext('2d');
  const img = ctx.createImageData(W, H), px = img.data;
  for (let j = 0; j < H; j++) {
    const lat = 90 - ((j + 0.5) * 180) / H;
    for (let i = 0; i < W; i++) {
      const d = latLonToDir(lat, -180 + ((i + 0.5) * 360) / W);
      const { s, biome } = biomeAt(d);
      let c;
      if (s < 0) c = s > -0.08 ? COL.shallow : COL.deep;
      else if (s < 0.035) c = biome === 'isle' ? COL.isle : COL.beach;
      else if (biome === 'forest' && heightAt(d) < 0) c = COL.lake;            // lagos interiores
      else if (biome === 'tropic') c = s < 0.25 ? COL.tropicSand : COL.tropic;
      else c = COL[biome] || COL.plains;
      // ligeiramente mais claro para o interior (dá relevo ao mapa)
      const k = s > 0 ? 1 + Math.min(s, 0.6) * 0.25 : 1;
      const o = (j * W + i) * 4;
      px[o] = c[0] * k; px[o + 1] = c[1] * k; px[o + 2] = c[2] * k; px[o + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  // estradas: uma elipse por amostra. Na equiretangular, 1 u na direção leste-oeste ocupa 1/cos(lat)
  // vezes mais píxeis do que na direção norte-sul → raio horizontal dividido por cos(latitude).
  const half = world.roadHalfWidth / RADIUS;                 // meia largura em radianos
  const pxPerRad = W / (2 * Math.PI);
  for (const r of world.road) {
    const lat = Math.asin(THREE.MathUtils.clamp(r.dir.y, -1, 1)), lon = Math.atan2(r.dir.z, r.dir.x);
    const x = ((lon + Math.PI) / (2 * Math.PI)) * W, y = ((Math.PI / 2 - lat) / Math.PI) * H;
    ctx.fillStyle = r.bridge ? '#8a6a48' : '#3a3a42';
    ctx.beginPath();
    ctx.ellipse(x, y, Math.min((half * pxPerRad) / Math.max(Math.cos(lat), 0.05), W / 4), half * pxPerRad, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  return { data: ctx.getImageData(0, 0, W, H).data, W, H };
}

export class Minimap {
  // ctx: contexto 2D do canvas do radar (já com setTransform(dpr)); size: tamanho em px CSS
  constructor(map, { size = 160, res = 120, range = 34 } = {}) {
    this.map = map; this.size = size; this.res = res; this.range = range;
    this.off = document.createElement('canvas'); this.off.width = this.off.height = res;
    this.offCtx = this.off.getContext('2d');
    this.img = this.offCtx.createImageData(res, res);
    this.last = { dir: new THREE.Vector3(), fwd: new THREE.Vector3() };
    this._right = new THREE.Vector3(); this._d = new THREE.Vector3();
  }

  // pinta o mapa à volta do carro no canvas auxiliar (só se o carro se mexeu)
  render(car) {
    if (this.last.dir.distanceToSquared(car.dir) < 1e-12 && this.last.fwd.distanceToSquared(car.fwd) < 1e-12) return;
    this.last.dir.copy(car.dir); this.last.fwd.copy(car.fwd);
    const { data: src, W, H } = this.map, out = this.img.data, N = this.res, half = N / 2;
    const dir = car.dir, fwd = car.fwd, right = this._right.crossVectors(fwd, dir).normalize();
    const scale = this.range / half;                       // unidades do mundo por píxel
    for (let py = 0; py < N; py++) {
      for (let px = 0; px < N; px++) {
        const o = (py * N + px) * 4;
        const u = (px + 0.5 - half) * scale, v = (half - py - 0.5) * scale;
        const dist = Math.hypot(u, v);
        if (dist > this.range) { out[o + 3] = 0; continue; }          // fora do círculo
        const rho = dist / RADIUS, cr = Math.cos(rho), sr = dist > 1e-9 ? Math.sin(rho) / dist : 0;
        // d = dir·cos ρ + (u·right + v·fwd)·(sin ρ / |(u,v)|)
        const dx = dir.x * cr + (right.x * u + fwd.x * v) * sr;
        const dy = dir.y * cr + (right.y * u + fwd.y * v) * sr;
        const dz = dir.z * cr + (right.z * u + fwd.z * v) * sr;
        const lat = Math.asin(Math.max(-1, Math.min(1, dy))), lon = Math.atan2(dz, dx);
        const sx = Math.min(W - 1, ((lon + Math.PI) / (2 * Math.PI) * W) | 0);
        const sy = Math.min(H - 1, ((Math.PI / 2 - lat) / Math.PI * H) | 0);
        const s = (sy * W + sx) * 4;
        out[o] = src[s]; out[o + 1] = src[s + 1]; out[o + 2] = src[s + 2]; out[o + 3] = 255;
      }
    }
    this.offCtx.putImageData(this.img, 0, 0);
  }

  // posição no minimapa (px CSS, relativa ao centro) de uma direção do mundo; clamp à borda
  project(car, d, margin = 8) {
    const right = this._right.crossVectors(car.fwd, car.dir).normalize();
    const ang = car.dir.angleTo(d);
    const rel = this._d.copy(d).addScaledVector(car.dir, -d.dot(car.dir));
    if (rel.lengthSq() < 1e-12) return { x: 0, y: 0, inside: true };
    rel.normalize();
    const R = this.size / 2 - margin;
    const r = Math.min((ang * RADIUS) / this.range, 1) * R;
    return { x: rel.dot(right) * r, y: -rel.dot(car.fwd) * r, inside: ang * RADIUS <= this.range };
  }
}
