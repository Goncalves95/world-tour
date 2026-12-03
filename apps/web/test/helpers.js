// Utilitários partilhados pelos testes (correm em Node, sem browser: só a matemática e o mundo).
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { latLonToDir } from '../src/planet.js';

export const zones = JSON.parse(fs.readFileSync(fileURLToPath(new URL('../../../content/zones.json', import.meta.url)), 'utf8'));
export const beacons = () => zones.map((z) => ({ zone: z, dir: latLonToDir(z.lat, z.lon) }));

// direções aleatórias uniformes na esfera, reprodutíveis (PRNG com semente)
export function randomDirs(n, seed = 1) {
  let s = seed;
  const r = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
  return Array.from({ length: n }, () => {
    const z = 2 * r() - 1, a = 2 * Math.PI * r(), q = Math.sqrt(1 - z * z);
    return new THREE.Vector3(q * Math.cos(a), z, q * Math.sin(a));
  });
}
