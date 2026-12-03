import * as THREE from 'three';

// v1.1: 28 → 40 (o Fernando quer o mundo maior e as zonas mais afastadas). A redondez vem agora
// da câmara (silhueta elíptica, v0.9) e da esfera de água, perfeitamente redonda.
export const RADIUS = 40;
// escala dos objetos desenhados para R=40 (faróis das zonas, alcance das luzes)
export const WORLD_SCALE = RADIUS / 40;
export const SEA = 0;           // nível do mar (altura relativa a RADIUS)

// ---------------------------------------------------------------------------
//  Ruído 3D determinístico (para a costa e o relevo não dependerem de Math.random)
// ---------------------------------------------------------------------------
function hash3(x, y, z) {
  const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453;
  return s - Math.floor(s);
}
// Value noise 3D: hash nos 8 cantos do cubo da grelha, interpolação trilinear com a curva
// suave u = f²(3−2f) (derivada nula nos cantos → sem vincos da grelha).
function vnoise3(x, y, z) {
  const ix = Math.floor(x), iy = Math.floor(y), iz = Math.floor(z);
  const fx = x - ix, fy = y - iy, fz = z - iz;
  const ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy), uz = fz * fz * (3 - 2 * fz);
  const L = (a, b, t) => a + (b - a) * t;
  const c = (dx, dy, dz) => hash3(ix + dx, iy + dy, iz + dz);
  return L(L(L(c(0, 0, 0), c(1, 0, 0), ux), L(c(0, 1, 0), c(1, 1, 0), ux), uy),
           L(L(c(0, 0, 1), c(1, 0, 1), ux), L(c(0, 1, 1), c(1, 1, 1), ux), uy), uz);
}
// fBm: 4 oitavas, cada uma com o dobro da frequência e metade da amplitude. Média ≈ 0.47.
function fbm3(x, y, z) {
  let s = 0, a = 0.5;
  for (let k = 0; k < 4; k++) { s += a * vnoise3(x, y, z); x *= 2.03; y *= 2.03; z *= 2.03; a *= 0.5; }
  return s;
}

// lat/lon (graus) -> direção unitária
export function latLonToDir(lat, lon) {
  const la = THREE.MathUtils.degToRad(lat), lo = THREE.MathUtils.degToRad(lon);
  return new THREE.Vector3(Math.cos(la) * Math.cos(lo), Math.sin(la), Math.cos(la) * Math.sin(lo));
}

// ---------------------------------------------------------------------------
//  Continentes e biomas
// ---------------------------------------------------------------------------
// v2.2: continentes nos VÉRTICES DE UM TETRAEDRO (4 pontos o mais afastados possível numa esfera):
// um no polo norte (Ártico nevado, com o Farol dos Contactos) e três à latitude −15°, a 120° de
// longitude uns dos outros. Antes estavam todos a 25°N e o hemisfério sul era só mar.
//   entre os do sul: acos(sin²15° + cos²15°·cos120°) = 113.5° de centro a centro → ~13.5° (≈9 u) de mar
//   Ártico ↔ cada um: 105° → com raios 35° e 50°, ~20° (≈14 u) de mar → pontes maiores
//   polo sul: a 75° dos centros do sul → sobra uma calote de oceano de ~25°
export const CONTINENTS = [
  { id: 'plains', name: 'Planície', lat: -15, lon: 30, r: 50 },
  { id: 'forest', name: 'Floresta', lat: -15, lon: 150, r: 50 },
  { id: 'desert', name: 'Deserto', lat: -15, lon: -90, r: 50 },
  { id: 'isle', name: 'Ártico', lat: 90, lon: 0, r: 35 },
  // Os "buracos" de um arranjo tetraédrico ficam nos ANTÍPODAS dos 4 vértices (o tetraedro dual):
  // polo sul e (15°, lon + 180°) de cada continente do sul. Cada antípoda está a 180° − 109.5° = 70.5°
  // dos outros três vértices. Lá ficam ilhas: três tropicais e a Antártida (nevada, como o Ártico).
  { id: 'tropic', name: 'Ilha Tropical Este', lat: 15, lon: 90, r: 16 },
  { id: 'tropic', name: 'Ilha Tropical Sul', lat: 15, lon: 210, r: 16 },
  { id: 'tropic', name: 'Ilha Tropical Oeste', lat: 15, lon: 330, r: 16 },
  { id: 'isle', name: 'Antártida', lat: -90, lon: 0, r: 18 },
].map((c) => ({ ...c, dir: latLonToDir(c.lat, c.lon), rRad: THREE.MathUtils.degToRad(c.r) }));

// "Continentalidade" s de cada continente: (r − ângulo ao centro) / r → 1 no centro, 0 na costa,
// negativo no mar. A costa é perturbada por fBm 3D (±0.1·r ≈ ±4.6°) para não ser um círculo.
// Fica o continente com maior s. O ruído entra uma vez só (é o mesmo campo para os três).
export function biomeAt(d) {
  const n = (fbm3(d.x * 3 + 7, d.y * 3, d.z * 3) - 0.47) * 0.16 + (fbm3(d.x * 9, d.y * 9 + 3, d.z * 9) - 0.47) * 0.04;
  let best = null, s = -Infinity;
  for (const c of CONTINENTS) {
    const ang = Math.acos(THREE.MathUtils.clamp(d.dot(c.dir), -1, 1));
    const si = (c.rRad - ang) / c.rRad + n;
    if (si > s) { s = si; best = c; }
  }
  return { s, biome: best.id };
}

const sstep = THREE.MathUtils.smoothstep;
// Altura do terreno (relativa a RADIUS). Determinística: gera a malha E dá a altura ao carro.
// Relevo total ≈ [−1.0, +0.85] = ±2.5% do raio (lição da v0.8/v0.9: mais do que isto vê-se na silhueta).
export function heightAt(d) {
  const { s, biome } = biomeAt(d);
  if (s < 0) return -0.15 - 0.85 * sstep(-s, 0, 0.25);          // fundo do mar: −0.15 na costa → −1.0
  const inland = sstep(s, 0, 0.08);                               // praia plana junto ao mar
  let h = 0.12 + 0.35 * sstep(s, 0, 0.5);                         // o terreno sobe para o interior
  if (biome === 'plains') h += (fbm3(d.x * 14, d.y * 14, d.z * 14) - 0.47) * 0.25 * inland;
  else if (biome === 'forest') h += (fbm3(d.x * 10 + 5, d.y * 10, d.z * 10) - 0.47) * 0.7 * inland;
  else if (biome === 'isle') h += (fbm3(d.x * 18, d.y * 18, d.z * 18) - 0.47) * 0.2 * inland;
  else if (biome === 'tropic') h += (fbm3(d.x * 16 + 2, d.y * 16, d.z * 16) - 0.47) * 0.35 * inland;
  else {
    // dunas: cristas paralelas |sin|² (comprimento de onda 2πR/40 ≈ 6.3 u), torcidas pelo ruído
    const w = fbm3(d.x * 6, d.y * 6, d.z * 6 + 9);
    h += (Math.abs(Math.sin((d.x * 0.8 + d.z * 0.6) * 40 + w * 5)) ** 2 * 0.3 - 0.1) * inland;
  }
  return h;
}
export const H_MAX = 0.85;

// Parâmetros de iluminação do terreno (expostos como uniforms para afinar em tempo real).
// Porquê estes valores: ver docs/PROCESS.md, entrada v0.2.
export const terrainLight = {
  uSky:      { value: new THREE.Color(0x5a6a9a) }, // "céu": luz fria que vem de cima (radial)
  uGround:   { value: new THREE.Color(0x120c10) }, // "chão": quase nada nas faces viradas para baixo
  uHemi:     { value: 0.55 },                      // força da hemisférica (multiplica o albedo)
  uRimColor: { value: new THREE.Color(0xff4500) }, // acento da identidade
  uRimPower: { value: 6.0 },                       // expoente do Fresnel: maior = rim mais fino
  uRimStrength: { value: 0.55 },
  // A câmara anda a ~5.5 u do chão: QUASE TODO o terreno visível é visto de raspão,
  // por isso o Fresnel sozinho pintava tudo de laranja (v0.2a). Só deixamos o rim
  // aparecer a partir de uRimNear e com força total em uRimFar.
  // v1.1 (R=40, câmara 14/16): horizonte a ~39.6 u da câmara (√(D²−R²), D≈56.3), chão a ~16 u.
  uRimNear: { value: 24.0 },
  uRimFar: { value: 40.0 },
};

// Paleta por bioma (cores "de dia"; a luz noturna azulada escurece-as).
const PAL = {
  deep: new THREE.Color(0x0d2233), shallow: new THREE.Color(0x24505c), beach: new THREE.Color(0xd2c08e),
  plains: new THREE.Color(0x7a9a45), plainsHi: new THREE.Color(0x9bb35a),
  forest: new THREE.Color(0x2c5a2e), forestHi: new THREE.Color(0x3f7038),
  desert: new THREE.Color(0xc89a5a), desertHi: new THREE.Color(0xe0b878),
  // polo norte: neve (branco-azulado, mais branco nas zonas altas) e gelo na margem
  isle: new THREE.Color(0xdfe7f0), isleHi: new THREE.Color(0xffffff), ice: new THREE.Color(0xbfd3e6),
  // ilhas tropicais: areia clara nas zonas baixas → verde vivo no interior mais alto
  tropic: new THREE.Color(0xdcc994), tropicHi: new THREE.Color(0x4f9a52),
};

function faceColor(c, col) {
  const d = c.clone().normalize();
  const h = c.length() - RADIUS;
  const { s, biome } = biomeAt(d);
  if (s < 0) col.lerpColors(PAL.shallow, PAL.deep, sstep(-s, 0, 0.15));
  else if (s < 0.035) col.copy(biome === 'isle' ? PAL.ice : PAL.beach);
  else {
    const t = sstep(h, 0.1, 0.7); // mais claro nas zonas altas (cristas das dunas, topos das colinas)
    col.lerpColors(PAL[biome], PAL[biome + 'Hi'], t);
  }
  return col.multiplyScalar(0.92 + hash3(c.x, c.y, c.z) * 0.16); // ±8% por face (aspeto facetado)
}

// Injeta a iluminação do planeta (hemisférica radial + rim) num MeshStandardMaterial.
// faceNormal=true: normal da face por derivadas de ecrã (terreno low-poly);
// false: normal = direção radial (esfera de água lisa).
export function injectPlanetLight(mat, faceNormal = true) {
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, terrainLight);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWorldPos;')
      // posição no mundo; num InstancedMesh é preciso aplicar também a matriz da instância
      .replace('#include <worldpos_vertex>', `#include <worldpos_vertex>
{ vec4 wp = vec4(transformed, 1.0);
#ifdef USE_INSTANCING
  wp = instanceMatrix * wp;
#endif
  vWorldPos = (modelMatrix * wp).xyz; }`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
varying vec3 vWorldPos;
uniform vec3 uSky, uGround, uRimColor;
uniform float uHemi, uRimPower, uRimStrength, uRimNear, uRimFar;`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
{
  // 1) Normal: da face (derivadas de ecrã: dFdx/dFdy de vWorldPos são 2 tangentes do triângulo,
  //    o produto vetorial é a normal) ou radial (água).
  vec3 wN = ${faceNormal ? 'normalize(cross(dFdx(vWorldPos), dFdy(vWorldPos)))' : 'normalize(vWorldPos)'};
  // 2) Hemisférica RADIAL: "cima" = direção do centro até ao ponto (não +Y).
  vec3 up = normalize(vWorldPos);
  float hemi = dot(wN, up) * 0.5 + 0.5;
  vec3 hemiLight = mix(uGround, uSky, hemi) * uHemi;
  // 3) Rim (Fresnel (1−N·V)^p), só ao longe (smoothstep da distância).
  vec3 toCam = cameraPosition - vWorldPos;
  float rim = pow(1.0 - clamp(dot(wN, normalize(toCam)), 0.0, 1.0), uRimPower);
  rim *= smoothstep(uRimNear, uRimFar, length(toCam));
  totalEmissiveRadiance += diffuseColor.rgb * hemiLight + uRimColor * rim * uRimStrength;
}`);
  };
  return mat;
}

export function createPlanet() {
  // Icosaedro subdividido (detalhe 48 → 20·49² = 48 020 triângulos, arestas de ~0.9 u: chega
  // para a costa ficar recortada). Não é indexado: cada triângulo tem vértices próprios →
  // podemos dar UMA cor por face.
  const geo = new THREE.IcosahedronGeometry(RADIUS, 48);
  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const v = new THREE.Vector3(), c = new THREE.Vector3(), col = new THREE.Color();
  // O mesmo vértice aparece em ~6 triângulos: cache por posição para calcular heightAt 1× só.
  const cache = new Map();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i).normalize();
    const key = `${v.x.toFixed(5)},${v.y.toFixed(5)},${v.z.toFixed(5)}`;
    let r = cache.get(key);
    if (r === undefined) { r = RADIUS + heightAt(v); cache.set(key, r); }
    pos.setXYZ(i, v.x * r, v.y * r, v.z * r);
  }
  for (let f = 0; f < pos.count; f += 3) {
    c.set(0, 0, 0);
    for (let k = 0; k < 3; k++) c.add(v.fromBufferAttribute(pos, f + k));
    c.divideScalar(3);
    faceColor(c, col);
    for (let k = 0; k < 3; k++) colors.set([col.r, col.g, col.b], (f + k) * 3);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  const mat = injectPlanetLight(new THREE.MeshStandardMaterial({
    vertexColors: true, roughness: 0.95, metalness: 0.0, flatShading: true,
  }));
  return new THREE.Mesh(geo, mat);
}

// Oceano: esfera lisa ao nível do mar, semitransparente (vê-se o fundo junto à costa,
// onde é pouco fundo). É a esfera que define o contorno do planeta na maior parte do horizonte.
export function createWater() {
  const mat = injectPlanetLight(new THREE.MeshStandardMaterial({
    color: 0x1b4f7a, roughness: 0.3, metalness: 0.0, transparent: true, opacity: 0.8,
  }), false);
  const m = new THREE.Mesh(new THREE.SphereGeometry(RADIUS + SEA, 128, 64), mat);
  m.renderOrder = 1;
  return m;
}

export function createStars(count = 1500) {
  const p = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    const d = new THREE.Vector3().randomDirection().multiplyScalar(300 + Math.random() * 200);
    p.set([d.x, d.y, d.z], i * 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(p, 3));
  // fog:false — as estrelas estão a 300-500 unidades e o nevoeiro termina aos 160:
  // com fog ligado ficavam pintadas exatamente da cor do fundo (bug da v0.1).
  return new THREE.Points(g, new THREE.PointsMaterial({ color: 0xe4e4e7, size: 1.2, sizeAttenuation: false, fog: false }));
}

// ---------------------------------------------------------------------------
//  Neve no polo norte: Points com shader próprio (nenhuma atualização no CPU por frame).
//  Cada floco tem uma direção aDir (dentro de um raio angular à volta do polo), uma altura
//  inicial aH0 e uma fase. No vertex shader:
//     h = mod(aH0 − v·t, H)      → cai a velocidade v e, ao chegar ao chão, "reaparece" no topo
//     p = aDir·(R + h) + t1·sin(ω·t + fase)·A      → balanço lateral (t1 = tangente)
//  gl_PointSize ∝ 1/distância (perspetiva); no fragment, gl_PointCoord dá um disco suave.
// ---------------------------------------------------------------------------
export function createSnow({ center = new THREE.Vector3(0, 1, 0), radiusDeg = 24, count = 2200, H = 14 } = {}) {
  const dirs = new Float32Array(count * 3), tans = new Float32Array(count * 3), h0 = new Float32Array(count), ph = new Float32Array(count);
  const e1 = new THREE.Vector3(1, 0, 0).cross(center).normalize(), e2 = new THREE.Vector3().crossVectors(center, e1);
  const maxA = THREE.MathUtils.degToRad(radiusDeg);
  for (let i = 0; i < count; i++) {
    // ponto uniforme numa calote: cos(ângulo) uniforme entre cos(maxA) e 1 (igual área por faixa)
    const ca = 1 - Math.random() * (1 - Math.cos(maxA)), a = Math.acos(ca), az = Math.random() * Math.PI * 2;
    const d = center.clone().multiplyScalar(ca).addScaledVector(e1, Math.sin(a) * Math.cos(az)).addScaledVector(e2, Math.sin(a) * Math.sin(az));
    dirs.set([d.x, d.y, d.z], i * 3);
    const t = new THREE.Vector3(0, 0, 1).cross(d); if (t.lengthSq() < 1e-6) t.set(1, 0, 0); t.normalize();
    tans.set([t.x, t.y, t.z], i * 3);
    h0[i] = Math.random() * H; ph[i] = Math.random() * Math.PI * 2;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(dirs, 3));   // (só para o bounding box; o shader usa aDir)
  g.setAttribute('aDir', new THREE.BufferAttribute(dirs, 3));
  g.setAttribute('aTan', new THREE.BufferAttribute(tans, 3));
  g.setAttribute('aH0', new THREE.BufferAttribute(h0, 1));
  g.setAttribute('aPh', new THREE.BufferAttribute(ph, 1));
  const mat = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uR: { value: RADIUS + 0.5 }, uH: { value: H }, uSize: { value: 70 } },
    transparent: true, depthWrite: false,
    vertexShader: /* glsl */ `
      attribute vec3 aDir, aTan; attribute float aH0, aPh;
      uniform float uTime, uR, uH, uSize;
      void main() {
        float h = mod(aH0 - uTime * 1.3, uH);
        vec3 p = aDir * (uR + h) + aTan * sin(uTime * 0.9 + aPh) * 0.45;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_PointSize = uSize / -mv.z;
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */ `
      void main() {
        float r = length(gl_PointCoord - 0.5);      // 0 no centro do ponto → 0.5 na borda
        if (r > 0.5) discard;
        gl_FragColor = vec4(vec3(0.95, 0.97, 1.0), 0.85 * (1.0 - smoothstep(0.25, 0.5, r)));
        #include <colorspace_fragment>
      }`,
  });
  const pts = new THREE.Points(g, mat);
  pts.frustumCulled = false;
  return { points: pts, update(t) { mat.uniforms.uTime.value = t; } };
}
