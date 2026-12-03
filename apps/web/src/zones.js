import * as THREE from 'three';
import { RADIUS, WORLD_SCALE, heightAt, latLonToDir } from './planet.js';
import fallback from '../../../content/zones.json';

// Tenta a API; se não estiver a correr, usa o JSON estático (o site funciona na mesma).
export async function loadZones() {
  try {
    const r = await fetch('/api/zones', { signal: AbortSignal.timeout(1500) });
    if (r.ok) return await r.json();
  } catch { /* usa fallback */ }
  return fallback;
}

export function buildBeacons(zones) {
  const group = new THREE.Group();
  const out = [];
  for (const z of zones) {
    const dir = latLonToDir(z.lat, z.lon);
    const base = dir.clone().multiplyScalar(RADIUS + heightAt(dir));
    const pillar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.25, 0.25, 9, 8, 1, true),
      new THREE.MeshBasicMaterial({ color: 0xff4500, transparent: true, opacity: 0.55, side: THREE.DoubleSide }));
    pillar.position.y = 4.5;
    const ring = new THREE.Mesh(new THREE.TorusGeometry(3, 0.12, 8, 32),
      new THREE.MeshBasicMaterial({ color: 0xff4500 }));
    ring.rotation.x = Math.PI / 2; ring.position.y = 0.2;
    // o alcance de uma luz NÃO é afetado pela escala do grupo: escalar à mão
    const light = new THREE.PointLight(0xff4500, 80, 25 * WORLD_SCALE); light.position.y = 3;
    const g = new THREE.Group(); g.add(pillar, ring, light);
    g.scale.setScalar(WORLD_SCALE); // pilar, anel e luz desenhados para R=40
    g.position.copy(base);
    g.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
    group.add(g);
    out.push({ zone: z, dir, ring, pillar });
  }
  return { group, beacons: out };
}
