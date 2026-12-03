import * as THREE from 'three';

export const RADIUS = 40;

// Altura do terreno numa direção (vetor unitário). Soma de senos = colinas suaves.
// Determinística: a mesma função gera a malha E dá a altura ao carro.
export function heightAt(d) {
  const h =
    Math.sin(d.x * 3.1 + 1.3) * Math.sin(d.y * 2.7) * 1.4 +
    Math.sin(d.z * 4.3 + d.x * 2.0) * 0.8 +
    Math.sin(d.y * 7.0 + d.z * 5.0) * 0.25;
  return h;
}

export function createPlanet() {
  // Icosaedro subdividido + flatShading = aspeto low-poly
  const geo = new THREE.IcosahedronGeometry(RADIUS, 24);
  const pos = geo.attributes.position;
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i).normalize();
    const r = RADIUS + heightAt(v);
    pos.setXYZ(i, v.x * r, v.y * r, v.z * r);
  }
  geo.computeVertexNormals();
  const mat = new THREE.MeshStandardMaterial({
    color: 0x1c1c1f, roughness: 0.95, metalness: 0.0, flatShading: true,
  });
  return new THREE.Mesh(geo, mat);
}

export function createStars(count = 1500) {
  const p = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    const d = new THREE.Vector3().randomDirection().multiplyScalar(300 + Math.random() * 200);
    p.set([d.x, d.y, d.z], i * 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(p, 3));
  return new THREE.Points(g, new THREE.PointsMaterial({ color: 0xe4e4e7, size: 1.2, sizeAttenuation: false }));
}

// lat/lon (graus) -> direção unitária
export function latLonToDir(lat, lon) {
  const la = THREE.MathUtils.degToRad(lat), lo = THREE.MathUtils.degToRad(lon);
  return new THREE.Vector3(Math.cos(la) * Math.cos(lo), Math.sin(la), Math.cos(la) * Math.sin(lo));
}
