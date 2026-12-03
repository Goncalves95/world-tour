import * as THREE from 'three';
import { RADIUS, WORLD_SCALE, heightAt, latLonToDir } from './planet.js';
import fallback from '../../../content/zones.json';
import { buildLandmark } from './landmarks.js';

// Tenta a API; se não estiver a correr, usa o JSON estático (o site funciona na mesma).
export async function loadZones() {
  try {
    const r = await fetch('/api/zones', { signal: AbortSignal.timeout(1500) });
    if (r.ok) return await r.json();
  } catch { /* usa fallback */ }
  return fallback;
}

// Feixe de luz para encontrar as zonas DE LONGE: cilindro aberto, mistura aditiva.
//   alfa = smoothstep(near, far, distância à câmara) · (1 − y)^1.5
// → invisível de perto (não tapa o monumento), aparece ao afastar-se, e desvanece para o alto.
function beamMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: { uColor: { value: new THREE.Color(0xff4500) }, uNear: { value: 32 }, uFar: { value: 60 } },
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    vertexShader: /* glsl */ `
      varying float vY; varying vec3 vW;
      void main() {
        vY = uv.y;                                         // 0 na base → 1 no topo
        vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz;
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor; uniform float uNear, uFar;
      varying float vY; varying vec3 vW;
      void main() {
        float a = smoothstep(uNear, uFar, distance(cameraPosition, vW)) * pow(1.0 - vY, 1.5) * 0.8;
        gl_FragColor = vec4(uColor * a, 1.0);
        #include <colorspace_fragment>
      }`,
  });
}

export function buildBeacons(zones) {
  const group = new THREE.Group();
  const out = [];
  const beamGeo = new THREE.CylinderGeometry(0.14, 0.14, 30, 8, 1, true).translate(0, 15, 0);
  for (const z of zones) {
    const dir = latLonToDir(z.lat, z.lon);
    const base = dir.clone().multiplyScalar(RADIUS + heightAt(dir));
    // anel no rebordo da ilha da rotunda (raio 2.35, um pouco acima do lancil)
    const ring = new THREE.Mesh(new THREE.TorusGeometry(2.35, 0.1, 8, 40),
      new THREE.MeshBasicMaterial({ color: 0xff4500 }));
    ring.rotation.x = Math.PI / 2; ring.position.y = 0.32;
    // o alcance de uma luz NÃO é afetado pela escala do grupo: escalar à mão
    const light = new THREE.PointLight(0xff4500, 60, 22 * WORLD_SCALE); light.position.y = 4;
    const beam = new THREE.Mesh(beamGeo, beamMaterial());
    beam.frustumCulled = false;
    // monumento próprio do projeto, assente no topo da ilha (0.25 acima do terreno)
    const landmark = buildLandmark(z.id, z);
    landmark.group.position.y = 0.25;
    landmark.group.scale.setScalar(1.3);   // a câmara está a ~21 u: em tamanho 1 ficavam pequenos
    const g = new THREE.Group(); g.add(ring, light, beam, landmark.group);
    g.scale.setScalar(WORLD_SCALE);
    g.position.copy(base);
    g.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
    group.add(g);
    out.push({
      zone: z, dir, ring, light,
      // near ∈ [0,1]: 1 com o carro a < 5 u do centro, 0 a > 9 u
      update(t, carDir, dt) {
        const d = carDir.angleTo(dir) * RADIUS;
        landmark.update(t, 1 - THREE.MathUtils.smoothstep(d, 5, 9), dt);
      },
    });
  }
  return { group, beacons: out };
}
