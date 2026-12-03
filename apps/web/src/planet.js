import * as THREE from 'three';

// v0.5: 40 → 28. Com R=40 e a câmara a 5.5 u do chão, o horizonte só "caía" 31° e o planeta
// parecia um chão plano com uma curva ao fundo. Ver docs/PROCESS.md (conta do horizonte).
export const RADIUS = 28;
// escala dos objetos que foram desenhados para R=40 (faróis das zonas, alcance das luzes)
export const WORLD_SCALE = RADIUS / 40;

// Altura do terreno numa direção d (vetor unitário). Soma de senos = colinas suaves.
// Determinística: a mesma função gera a malha E dá a altura ao carro.
//
// Frequência e escala: como d é unitário, sin(k·d.x) repete-se a cada Δ(d.x) = 2π/k, ou seja,
// um comprimento de onda de ≈ 2π·R/k na superfície. Com R=28: k≈3 → ~59 u (metade do planeta:
// deforma a SILHUETA); k≈7 → ~25 u (colinas); k≈16 → ~11 u (textura; a malha tem arestas de ~1.2 u,
// por isso ainda há ~9 triângulos por onda).
//
// v0.8: a v0.5 multiplicou tudo por 1.5 → ±3.7 u = 13% do raio, com quase todo o peso em k≈3:
// visto da órbita o planeta era uma batata. Agora o relevo total é ±1.3 u ≈ 4.6% do raio e o peso
// passou para as frequências altas: a silhueta fica quase um círculo e o chão continua com textura.
// v0.9: oitava k≈16 baixou 0.3 → 0.12 (serrilhava o horizonte, realçado pelo rim); peso passou para k≈8.6.
// e o relevo total desceu de ±1.3 (4.6% de R) para ±0.75 (2.7%): com ±1.3 a silhueta na órbita ainda
// mostrava ~8 lóbulos (k≈8.6), realçados pelo rim laranja. Ver PROCESS v0.9.
export const H_MAX = 0.15 + 0.2 + 0.3 + 0.1; // = 0.75 (soma das amplitudes = pior caso)
export function heightAt(d) {
  return (
    Math.sin(d.x * 3.1 + 1.3) * Math.sin(d.y * 2.7) * 0.15 +  // k≈3  (era 1.4×1.5 = 2.1)
    Math.sin(d.z * 4.3 + d.x * 2.0) * 0.2 +                   // k≈4.7 (era 0.8×1.5 = 1.2)
    Math.sin(d.y * 7.0 + d.z * 5.0) * 0.3 +                   // k≈8.6 (era 0.25×1.5 = 0.375)
    Math.sin(d.x * 16.0 + 2.1) * Math.sin(d.y * 13.0 + d.z * 11.0) * 0.1 // oitava k≈16 (textura fina)
  );
}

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
  // v0.9: horizonte a ~32 u da câmara (√(D²−R²), D≈42.7) e chão mais próximo a ~12 u.
  uRimNear: { value: 18.0 },
  uRimFar: { value: 33.0 },
};

// Paleta por altura: vale (azul-ardósia escuro) → cume (cinza-lavanda claro).
const LOW = new THREE.Color(0x1b2233);
const MID = new THREE.Color(0x2e3548);
const HIGH = new THREE.Color(0x5b6078);

// Hash determinístico 3D → [0,1). Serve para variar ligeiramente cada face
// (aspeto low-poly "facetado") sem Math.random, para o planeta ser sempre igual.
function hash3(x, y, z) {
  const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453;
  return s - Math.floor(s);
}

export function createPlanet() {
  // Icosaedro subdividido + flatShading = aspeto low-poly.
  // Nota: a IcosahedronGeometry do three NÃO é indexada: cada triângulo tem os seus
  // 3 vértices próprios. Isso permite dar UMA cor por face (os 3 vértices iguais).
  const geo = new THREE.IcosahedronGeometry(RADIUS, 24);
  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const v = new THREE.Vector3(), c = new THREE.Vector3(), col = new THREE.Color();

  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i).normalize();
    const r = RADIUS + heightAt(v);
    pos.setXYZ(i, v.x * r, v.y * r, v.z * r);
  }

  for (let f = 0; f < pos.count; f += 3) {
    // centro da face → altura média dessa face, normalizada para t ∈ [0,1]
    c.set(0, 0, 0);
    for (let k = 0; k < 3; k++) c.add(v.fromBufferAttribute(pos, f + k));
    c.divideScalar(3);
    const h = c.length() - RADIUS;
    let t = THREE.MathUtils.clamp((h + H_MAX) / (2 * H_MAX), 0, 1);
    t = t * t * (3 - 2 * t); // smoothstep: concentra o contraste nas encostas
    // rampa de 2 segmentos LOW→MID→HIGH
    if (t < 0.5) col.lerpColors(LOW, MID, t * 2);
    else col.lerpColors(MID, HIGH, (t - 0.5) * 2);
    // ±8% de variação por face
    const j = 0.92 + hash3(c.x, c.y, c.z) * 0.16;
    col.multiplyScalar(j);
    for (let k = 0; k < 3; k++) colors.set([col.r, col.g, col.b], (f + k) * 3);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();

  const mat = new THREE.MeshStandardMaterial({
    vertexColors: true, roughness: 0.95, metalness: 0.0, flatShading: true,
  });

  // Em vez de escrever um material do zero (e perder as luzes do three: faróis do carro,
  // luzes pontuais dos faróis laranja, nevoeiro), INJETAMOS código no shader standard.
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, terrainLight);

    // Vertex: passar a posição no MUNDO ao fragment shader.
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWorldPos;')
      .replace('#include <worldpos_vertex>',
        '#include <worldpos_vertex>\nvWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;');

    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
varying vec3 vWorldPos;
uniform vec3 uSky, uGround, uRimColor;
uniform float uHemi, uRimPower, uRimStrength, uRimNear, uRimFar;`)
      // Depois do emissive, somamos a nossa luz ao "totalEmissiveRadiance":
      // é luz que não depende das luzes da cena, por isso entra como emissão.
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
{
  // 1) Normal da face em espaço-mundo, a partir das derivadas de ecrã.
  //    dFdx/dFdy dão quanto vWorldPos muda de um píxel para o vizinho: dois vetores
  //    TANGENTES ao triângulo. O produto vetorial deles é perpendicular ao triângulo
  //    = normal da face (é exatamente o truque que o three usa para flatShading).
  vec3 wN = normalize(cross(dFdx(vWorldPos), dFdy(vWorldPos)));

  // 2) Hemisférica RADIAL. Num planeta, "cima" não é +Y: é a direção do centro
  //    (origem) até ao ponto. up·N = 1 face virada para o céu, -1 para o chão.
  //    Mapeamos [-1,1] → [0,1] e misturamos chão→céu.
  vec3 up = normalize(vWorldPos);
  float hemi = dot(wN, up) * 0.5 + 0.5;
  vec3 hemiLight = mix(uGround, uSky, hemi) * uHemi;

  // 3) Rim light (aproximação de Fresnel). V = direção do ponto para a câmara.
  //    N·V ≈ 1 quando olhamos a face de frente, ≈ 0 de raspão (silhuetas, horizonte).
  //    (1 - N·V)^p fica perto de 0 quase sempre e sobe depressa só no rebordo.
  vec3 toCam = cameraPosition - vWorldPos;
  vec3 V = normalize(toCam);
  float rim = pow(1.0 - clamp(dot(wN, V), 0.0, 1.0), uRimPower);
  //    Fade por distância: smoothstep(a,b,x) = 0 antes de a, 1 depois de b, curva S no meio.
  rim *= smoothstep(uRimNear, uRimFar, length(toCam));

  totalEmissiveRadiance += diffuseColor.rgb * hemiLight + uRimColor * rim * uRimStrength;
}`);
  };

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
  // fog:false — as estrelas estão a 300-500 unidades e o nevoeiro termina aos 160:
  // com fog ligado ficavam pintadas exatamente da cor do fundo (bug da v0.1).
  return new THREE.Points(g, new THREE.PointsMaterial({ color: 0xe4e4e7, size: 1.2, sizeAttenuation: false, fog: false }));
}

// lat/lon (graus) -> direção unitária
export function latLonToDir(lat, lon) {
  const la = THREE.MathUtils.degToRad(lat), lo = THREE.MathUtils.degToRad(lon);
  return new THREE.Vector3(Math.cos(la) * Math.cos(lo), Math.sin(la), Math.cos(la) * Math.sin(lo));
}
