import * as THREE from 'three';
import { RADIUS } from './planet.js';
import { world } from './world.js';

// ============================================================================
//  Sky — o cão do Fernando, com pelo em SHELL TEXTURING (destaque 3)
// ============================================================================
//
//  Ideia do shell texturing: em vez de modelar milhares de pelos (geometria cara),
//  desenhamos a MESMA malha N vezes, cada cópia ("casca") ligeiramente inflada ao
//  longo da normal:   posição_i = posição + normal · comprimento · h_i,  h_i = i/N.
//  Em cada casca, o fragment shader decide píxel a píxel se há pelo àquela altura:
//    - a superfície (UV) é dividida numa grelha; cada célula = UM pelo;
//    - cada pelo tem uma altura aleatória (hash da célula) entre 0.35 e 1;
//    - se a casca está acima da altura do pelo → discard;
//    - o pelo afina até à ponta: raio permitido = espessura · (1 - h/altura).
//  Vistas de lado, as cascas empilhadas parecem fios (a ilusão funciona pior
//  de raspão, onde se veem os "degraus" entre cascas: ver nota técnica).
//
//  Custo: N × (triângulos da malha) vértices e muito overdraw de fragmentos.
//  Truque de desempenho: uma só draw call por peça, com InstancedBufferGeometry
//  e instanceCount = N; o shader sabe qual é a casca por gl_InstanceID.
// ============================================================================

export const FUR = {
  shellsHigh: 32,
  shellsLow: 12,
  length: 0.072,    // comprimento do pelo em unidades do MUNDO (é somado depois da modelMatrix); era 0.09 com SCALE 0.6
  density: 26,      // pelos por unidade do modelo, em cada eixo de UV (cão escalado 0.6 → célula ≈ 0.03 u)
  thickness: 1.1,   // raio do pelo na raiz, em "meias células" (1.7 fundia pelos vizinhos em "escamas")
};

// Sky é uma husky siberiana: manto branco, cinza e preto.
// Padrão típico: dorso/"sela" preto, flancos cinza, barriga/patas/peito brancos,
// boné escuro na cabeça com máscara branca e uma risca escura na testa.
// exportadas para o laboratório (lab.html) afinar o manto; as peças leem-nas ao serem construídas
export const BLACK = new THREE.Color(0x1f2024);
export const GREY = new THREE.Color(0x7c7f87);
export const DARKGREY = new THREE.Color(0x3d3f46); // v0.7: dorso mais escuro (cinzento-escuro → preto)
export const WHITE = new THREE.Color(0xeeeeea);
// Mistura suave entre duas cores numa faixa [a,b] (evita fronteiras serrilhadas entre vértices).
const band = (c1, c2, x, a, b) => c1.clone().lerp(c2, THREE.MathUtils.smoothstep(x, a, b));

const furVertex = /* glsl */ `
attribute vec3 furColor;
attribute float furScale;   // multiplicador do comprimento por peça (orelhas curtas, cauda longa)
uniform float uShells, uFurLen, uTime;
uniform vec3 uWind, uMotion, uGravity;
varying vec2 vUv;
varying float vH;
varying vec3 vN, vWP, vCol;
#include <fog_pars_vertex>

void main() {
  // Índice da casca → altura normalizada h ∈ [0, 1). h = 0 é a "pele" (sempre opaca).
  float h = float(gl_InstanceID) / uShells;

  // Sem escalas não-uniformes no cão, por isso mat3(modelMatrix) serve para normais.
  vec3 wN = normalize(mat3(modelMatrix) * normal);
  vec4 wp = modelMatrix * vec4(position, 1.0);

  // Dobra do pelo: o deslocamento cresce com h² — a raiz fica presa, a ponta mexe mais
  // (aproxima a deformação de uma viga encastrada; linear em h parecia "pelo rígido inclinado").
  // Rajadas: seno no tempo com fase dependente da posição → a onda percorre o corpo.
  float gust = 0.5 + 0.5 * sin(uTime * 2.3 + dot(wp.xyz, vec3(1.7, 0.9, 1.3)) * 3.0);
  vec3 bend = (uWind * gust + uMotion + uGravity) * (h * h);

  wp.xyz += (wN * h + bend) * uFurLen * furScale;

  vUv = uv; vH = h; vN = wN; vWP = wp.xyz; vCol = furColor;
  vec4 mvPosition = viewMatrix * wp;
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`;

const furFragment = /* glsl */ `
uniform float uDensity, uThickness;
uniform vec3 uLightDir, uMoon, uSky, uGround, uRimColor;
varying vec2 vUv;
varying float vH;
varying vec3 vN, vWP, vCol;
#include <common>
#include <fog_pars_fragment>

// "Hash without Sine" (Dave Hoskins, licença MIT): vec2 → [0,1) estável em todas as GPUs.
float hash12(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * .1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

void main() {
  vec2 suv = vUv * uDensity;
  vec2 cell = floor(suv);                       // qual pelo
  vec2 local = fract(suv) * 2.0 - 1.0;          // posição dentro da célula, [-1,1]²
  float len = mix(0.35, 1.0, hash12(cell));     // altura deste pelo (relativa)

  if (vH > 0.0) {
    // acima do pelo, ou fora do cone que afina até à ponta → não há nada aqui
    if (vH > len || length(local) > uThickness * (1.0 - vH / len)) discard;
  }

  vec3 N = normalize(vN);
  vec3 up = normalize(vWP);                     // "cima" radial, como no terreno
  // Wrap lighting: (N·L + w)/(1 + w). O pelo espalha luz, não tem terminador duro.
  float diff = max((dot(N, uLightDir) + 0.5) / 1.5, 0.0);
  float hemi = dot(N, up) * 0.5 + 0.5;
  // Oclusão "de graça": a raiz recebe pouca luz (está tapada pelos outros pelos).
  float ao = mix(0.3, 1.0, vH);
  // Pontas ligeiramente mais claras, com variação por pelo.
  float tip = 1.0 + 0.25 * vH * hash12(cell + 7.0);

  vec3 col = vCol * tip * (mix(uGround, uSky, hemi) + uMoon * diff) * ao;

  vec3 V = normalize(cameraPosition - vWP);
  col += uRimColor * pow(1.0 - clamp(dot(N, V), 0.0, 1.0), 4.0) * 0.1 * vH;

  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <fog_fragment>
}`;

// Uniforms partilhados por todas as peças (um só objeto → atualizar uma vez por frame).
export const furUniforms = {
  uShells: { value: FUR.shellsHigh },
  uFurLen: { value: FUR.length },
  uDensity: { value: FUR.density },
  uThickness: { value: FUR.thickness },
  uTime: { value: 0 },
  uWind: { value: new THREE.Vector3() },
  uMotion: { value: new THREE.Vector3() },
  uGravity: { value: new THREE.Vector3() },
  uLightDir: { value: new THREE.Vector3(60, 80, 40).normalize() },
  uMoon: { value: new THREE.Color(0x9aa8ff).multiplyScalar(0.9) },
  uSky: { value: new THREE.Color(0x5a6a9a).multiplyScalar(0.5) },
  uGround: { value: new THREE.Color(0x120c10) },
  uRimColor: { value: new THREE.Color(0xff4500) },
};

const furMaterial = new THREE.ShaderMaterial({
  uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {}]),
  vertexShader: furVertex,
  fragmentShader: furFragment,
  fog: true,
});
// merge() clona; queremos os NOSSOS objetos partilhados, por isso juntamos por referência.
Object.assign(furMaterial.uniforms, furUniforms);

// ---------------------------------------------------------------------------
//  Olho procedural: tudo calculado a partir da posição na esfera do olho.
//  O olho olha para -Z. Para cada fragmento p (unitário, espaço do olho):
//    θ = ângulo entre p e o eixo do olhar  → pupila (θ pequeno), íris, contorno
//    φ = atan(p.y, p.x), ângulo À VOLTA do eixo → permite um SETOR da íris
//  Heterocromia setorial = parte da íris (fração uSector de 2π) com outra cor.
// ---------------------------------------------------------------------------
const IRIS_BLUE = new THREE.Color(0x7cc4f0);
const IRIS_BROWN = new THREE.Color(0x6a3c1c);
function eyeMaterial(baseIsBrown, sector) {
  return new THREE.ShaderMaterial({
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {
      uBase: { value: baseIsBrown ? IRIS_BROWN : IRIS_BLUE },
      uOther: { value: baseIsBrown ? IRIS_BLUE : IRIS_BROWN },
      uSector: { value: baseIsBrown ? sector : 0.0 },   // fração da íris com a "outra" cor
    }]),
    fog: true,
    vertexShader: /* glsl */ `
      varying vec3 vP;
      #include <fog_pars_vertex>
      void main() {
        vP = normalize(position);
        vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uBase, uOther;
      uniform float uSector;
      varying vec3 vP;
      #include <common>
      #include <fog_pars_fragment>
      float hash11(float x) { return fract(sin(x * 91.3458) * 47453.5453); }
      void main() {
        float theta = acos(clamp(-vP.z, -1.0, 1.0));     // 0 no centro do olhar
        float phi = atan(vP.y, vP.x);                     // [-π, π]
        float u = fract((phi + PI) / (2.0 * PI) + 0.62);  // [0,1) à volta; +0.62 roda o setor para cima/fora
        vec3 iris = (u < uSector) ? uOther : uBase;
        // estrias radiais: variação ao longo de φ (como as fibras da íris)
        iris *= 0.75 + 0.35 * hash11(floor(phi * 18.0));
        // anel escuro no limite da íris (limbo) e pupila preta
        iris *= 1.0 - smoothstep(0.6, 0.8, theta) * 0.7;
        vec3 col = mix(vec3(0.0), iris, smoothstep(0.2, 0.25, theta));
        col = mix(col, vec3(0.01), smoothstep(0.8, 0.86, theta)); // contorno escuro (huskies têm "eyeliner")
        // brilho (catchlight): ponto branco fixo no espaço do olho, centrado em cima (serve aos dois olhos)
        float glint = smoothstep(0.985, 0.995, dot(vP, normalize(vec3(0.0, 0.45, -1.0))));
        col += vec3(glint);
        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
  });
}

// Constrói uma peça com pelo a partir de uma geometria-base.
//  uvScale: converte UV [0,1] em "unidades de superfície" (perímetro × comprimento),
//  para a densidade de pelos ser parecida em peças de tamanhos diferentes.
const furPieces = [];
function furPiece(baseGeo, color, uvScale, furScale = 1) {
  const uv = baseGeo.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * uvScale[0], uv.getY(i) * uvScale[1]);
  const n = baseGeo.attributes.position.count;
  const cols = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const c = typeof color === 'function' ? color(baseGeo.attributes.position, i) : color;
    cols.set([c.r, c.g, c.b], i * 3);
  }
  baseGeo.setAttribute('furColor', new THREE.BufferAttribute(cols, 3));
  const fs = new Float32Array(n);
  for (let i = 0; i < n; i++) fs[i] = typeof furScale === 'function' ? furScale(baseGeo.attributes.position, i) : furScale;
  baseGeo.setAttribute('furScale', new THREE.BufferAttribute(fs, 1));
  const geo = new THREE.InstancedBufferGeometry().copy(baseGeo);
  geo.instanceCount = furUniforms.uShells.value;
  // o pelo sai fora da bounding sphere da malha-base: alargar para o frustum culling não cortar
  geo.computeBoundingSphere();
  geo.boundingSphere.radius += FUR.length * 2;
  const mesh = new THREE.Mesh(geo, furMaterial);
  furPieces.push(mesh);
  return mesh;
}

export function setFurShells(n) {
  furUniforms.uShells.value = n;
  for (const m of furPieces) m.geometry.instanceCount = n;
}

// --------------------------------------------------------------------------
//  Cão: modelo local com frente em -Z e cima em +Y (igual ao carro).
// --------------------------------------------------------------------------
// v3.8: 0.6 → 0.48 (−20%, como o carro). O pelo é somado DEPOIS da modelMatrix (unidades do mundo),
// por isso FUR.length também encolhe na mesma proporção; senão o cão ficava proporcionalmente mais peludo.
export const SCALE = 0.48;
const ACC = 5, MAX_SPEED = 30;
const BODY_Y = 0.95, LEG_LEN = 0.8;

export class Sky {
  constructor() {
    this.dir = new THREE.Vector3(0, 1, 0);
    this.fwd = new THREE.Vector3(0, 0, -1);
    this.speed = 0;
    this.position = new THREE.Vector3();
    this.velocity = new THREE.Vector3();   // velocidade em mundo (suavizada) para a inércia do pelo
    this.gait = 0;
    this.mesh = this._build();
    this._placed = false;
  }

  _build() {
    const g = new THREE.Group();
    const PI = Math.PI;
    const ss = THREE.MathUtils.smoothstep;
    // v0.7: proporções de husky (corpo comprido e estreito, patas ~40% da altura total ≈ 1.9 u
    // até à ponta das orelhas). Pelo do tronco a metade; mais longo no peito, pescoço e cauda.

    // --- Corpo: elipsoide estreito, depois deformado vértice a vértice ---
    const bodyGeo = new THREE.SphereGeometry(1, 32, 20).scale(0.3, 0.3, 0.9);
    const bp = bodyGeo.attributes.position;
    for (let i = 0; i < bp.count; i++) {
      let x = bp.getX(i), y = bp.getY(i);
      const z = bp.getZ(i);                         // z<0 = frente (peito), z>0 = trás (garupa)
      // metade de baixo: peito fundo à frente (×1.3), barriga recolhida atrás (×0.5)
      if (y < 0) y *= THREE.MathUtils.lerp(1.3, 0.5, ss(z, -0.45, 0.35));
      // garupa ligeiramente mais estreita que o peito
      x *= THREE.MathUtils.lerp(1.0, 0.85, ss(z, 0.0, 0.9));
      bp.setXY(i, x, y);
    }
    bodyGeo.computeVertexNormals();
    const body = furPiece(bodyGeo, (p, i) => {
      const y = p.getY(i), z = p.getZ(i);
      if (z < -0.5 && y < 0.12) return WHITE;                        // peito
      // barriga branca → flancos cinzento-escuro → dorso preto
      return y < 0.05 ? band(WHITE, DARKGREY, y, -0.1, 0.03) : band(DARKGREY, BLACK, y, 0.1, 0.26);
    }, [2 * PI * 0.3, PI * 0.9],
    // tronco: pelo a METADE (0.5); peito (frente, em baixo) mais comprido
    (p, i) => THREE.MathUtils.lerp(0.5, 1.1, ss(-p.getZ(i), 0.4, 0.8) * ss(-p.getY(i), -0.1, 0.2)));
    body.position.set(0, BODY_Y, 0);

    // --- Pescoço: tronco de cone inclinado para a frente, com "gola" de pelo comprido ---
    const neckGeo = new THREE.CylinderGeometry(0.15, 0.22, 0.5, 14, 4);
    const neck = furPiece(neckGeo, (p, i) => (p.getZ(i) > 0.02 ? BLACK : WHITE), [2 * PI * 0.19, 0.5], 1.3);
    neck.position.set(0, 1.25, -0.82);
    neck.rotation.x = -0.65;          // Rx(θ)·(0,1,0) = (0, cos θ, sin θ): θ<0 inclina o topo para -Z (frente)

    // --- Cabeça ---
    const head = new THREE.Group();
    head.position.set(0, 1.5, -1.05);
    const skullGeo = new THREE.SphereGeometry(0.24, 26, 18).scale(1, 0.92, 1.1);
    const skull = furPiece(skullGeo, (p, i) => {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      if (z > 0.04 || y > 0.08) return z > 0.12 ? BLACK : band(DARKGREY, BLACK, y, 0.08, 0.15); // boné/nuca
      if (z < 0 && Math.abs(x) < 0.04 && y > 0.03) return DARKGREY; // risca na testa
      return WHITE;                                                 // máscara
    }, [2 * PI * 0.24, PI * 0.25], (p, i) => (p.getZ(i) < -0.1 ? 0.3 : 0.6));
    // Focinho em cunha: cilindro com raio de cima < raio de baixo, deitado para a frente
    // (Rx(-π/2) leva +Y para -Z) e achatado na vertical.
    const snoutGeo = new THREE.CylinderGeometry(0.055, 0.14, 0.34, 12, 3)
      .rotateX(-PI / 2).scale(1, 0.72, 1).translate(0, -0.07, -0.3);
    const snout = furPiece(snoutGeo, (p, i) => (p.getY(i) > -0.02 && p.getZ(i) > -0.3 ? DARKGREY : WHITE),
      [2 * PI * 0.1, 0.34], 0.25);
    // Orelhas triangulares em pé: cone com 3 segmentos = pirâmide triangular; achatada em z
    const earGeo = new THREE.ConeGeometry(0.1, 0.3, 3, 2).rotateY(PI / 6).scale(1, 1, 0.45);
    const earL = furPiece(earGeo.clone(), BLACK, [2 * PI * 0.1, 0.3], 0.3);
    const earR = furPiece(earGeo, BLACK, [2 * PI * 0.1, 0.3], 0.3);
    earL.position.set(-0.12, 0.26, 0.04); earL.rotation.z = 0.12;
    earR.position.set(0.12, 0.26, 0.04); earR.rotation.z = -0.12;
    // olhos e nariz: sem pelo
    const black = new THREE.MeshStandardMaterial({ color: 0x050505, roughness: 0.25 });
    const nose = new THREE.Mesh(new THREE.SphereGeometry(0.05, 10, 8), black);
    nose.position.set(0, -0.06, -0.48);
    // Heterocromia do Sky: esquerdo azul; direito castanho com um setor azul (15% da íris).
    const eyeGeo = new THREE.SphereGeometry(0.05, 20, 14);
    const eyeL = new THREE.Mesh(eyeGeo, eyeMaterial(0.0, 1.0));
    const eyeR = new THREE.Mesh(eyeGeo, eyeMaterial(1.0, 0.15));
    // um pouco fora do crânio, na direção do olhar, para o pelo não os tapar
    eyeL.position.set(-0.1, 0.06, -0.22).normalize().multiplyScalar(0.26);
    eyeR.position.set(0.1, 0.06, -0.22).normalize().multiplyScalar(0.26);
    // rodar ~30° para fora: Ry(θ)·(0,0,-1) = (-sin θ, 0, -cos θ) → θ>0 vira o olhar para -X
    eyeL.rotation.y = 0.5; eyeR.rotation.y = -0.5;
    head.add(skull, snout, earL, earR, nose, eyeL, eyeR);

    // --- Patas: pivô no topo (anca/ombro); 0.8 u = ~42% da altura total ---
    const legs = [];
    for (const [x, z, phase] of [[-0.16, -0.58, 0], [0.16, -0.58, PI], [-0.15, 0.6, PI], [0.15, 0.6, 0]]) {
      const legGeo = new THREE.CylinderGeometry(0.075, 0.06, LEG_LEN, 12, 4).translate(0, -LEG_LEN / 2, 0);
      const leg = furPiece(legGeo, WHITE, [2 * PI * 0.07, LEG_LEN], 0.4);
      leg.position.set(x, LEG_LEN, z);
      leg.userData.phase = phase; // trote: pares diagonais em fase
      legs.push(leg);
    }

    // --- Cauda em pincel: tubo ao longo de uma curva enrolada para cima e para a frente ---
    // CatmullRomCurve3 passa por todos os pontos de controlo com tangentes suaves.
    const tailCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 0.22, 0.14), new THREE.Vector3(0, 0.45, 0.1),
      new THREE.Vector3(0, 0.55, -0.1), new THREE.Vector3(0, 0.48, -0.28),
    ]);
    const tailGeo = new THREE.TubeGeometry(tailCurve, 24, 0.065, 10, false);
    // TubeGeometry: uv.x = posição ao longo da curva (0 base → 1 ponta). Lido ANTES de furPiece reescalar as UVs.
    const tailU = Float32Array.from({ length: tailGeo.attributes.uv.count }, (_, i) => tailGeo.attributes.uv.getX(i));
    // Afinar até à ponta: o TubeGeometry constrói cada anel à volta de P = curve.getPointAt(u),
    // por isso v' = P + (v − P)·f encolhe o anel sem o deslocar. f: 1 → 0.15 nos últimos 25%.
    // (sem isto o tubo ficava aberto na ponta e o pelo do último anel parecia um "pente")
    const tp = tailGeo.attributes.position, P = new THREE.Vector3(), V = new THREE.Vector3();
    for (let i = 0; i < tp.count; i++) {
      tailCurve.getPointAt(tailU[i], P);
      const f = 1 - 0.85 * ss(tailU[i], 0.75, 1.0);
      V.fromBufferAttribute(tp, i).sub(P).multiplyScalar(f).add(P);
      tp.setXYZ(i, V.x, V.y, V.z);
    }
    tailGeo.computeVertexNormals();
    const tail = furPiece(tailGeo, (p, i) => {
      const u = tailU[i];
      if (u > 0.8) return WHITE;                                    // ponta branca
      return p.getY(i) > 0.3 || p.getZ(i) > 0.05 ? BLACK : WHITE;   // por fora escura, por dentro clara
    }, [tailCurve.getLength(), 2 * PI * 0.065],
    // pincel: pelo curto na base, comprido a meio e na ponta (até 1.4)
    (p, i) => THREE.MathUtils.lerp(0.6, 1.4, ss(tailU[i], 0.0, 0.5)));
    tail.position.set(0, 1.06, 0.78); // assente na garupa (topo do corpo em z=0.78 ≈ 1.08)

    // nomes: o gizmo do laboratório (lab.html) usa-os para saber que peça está a mexer
    Object.entries({ body, neck, head, skull, snout, earL, earR, nose, eyeL, eyeR, tail }).forEach(([n, o]) => { o.name = n; });
    legs.forEach((l, k) => { l.name = ['legFL', 'legFR', 'legBL', 'legBR'][k]; });
    g.add(body, neck, head, tail, ...legs);
    this.parts = { body, head, tail, legs };
    return g;
  }

  // Segue um ponto atrás e ao lado do carro.
  step(dt, t, car) {
    // alvo em mundo: 3.2 u atrás do carro e 1.4 u à direita; depois projetado na esfera
    const right = new THREE.Vector3().crossVectors(car.fwd, car.dir);
    // ao lado e um pouco atrás do carro (distâncias × 0.8, com o carro mais pequeno)
    const target = car.position.clone().addScaledVector(car.fwd, -2.6).addScaledVector(right, 1.15).normalize();

    if (!this._placed || this.dir.angleTo(target) * RADIUS > 30) {
      // primeira frame (ou teletransporte): aparecer logo no sítio
      this.dir.copy(target); this.fwd.copy(car.fwd); this._placed = true;
      // sem isto, a velocidade calculada a partir do salto de posição (dezenas de u numa frame)
      // despenteava o pelo todo para trás durante ~1 s depois de um teletransporte
      this._update(); this.velocity.set(0, 0, 0); this.speed = 0;
    }

    const prev = this.position.clone();
    const ang = this.dir.angleTo(target);
    const dist = ang * RADIUS;

    // velocidade desejada proporcional à distância (mola), com zona morta de 0.5 u.
    // Em regime (carro a v constante) o atraso extra é v/6: a 40 km/h ≈ 1.9 u.
    const want = THREE.MathUtils.clamp((dist - 0.5) * 6, 0, MAX_SPEED);
    this.speed += (want - this.speed) * (1 - Math.exp(-ACC * dt));

    if (ang > 1e-5) {
      // andar em círculo máximo na direção do alvo: rodar dir em torno de (dir × alvo)
      const axis = new THREE.Vector3().crossVectors(this.dir, target).normalize();
      const step = Math.min((this.speed * dt) / RADIUS, ang);
      this.dir.applyAxisAngle(axis, step).normalize();
    }

    // direção para onde olhar: para o alvo se está a correr, para o carro se está parado
    const look = this.speed > 1 ? target : car.dir;
    const tangent = look.clone().addScaledVector(this.dir, -look.dot(this.dir));
    if (tangent.lengthSq() > 1e-8) this.fwd.lerp(tangent.normalize(), 1 - Math.exp(-8 * dt));
    this.fwd.addScaledVector(this.dir, -this.fwd.dot(this.dir)).normalize();

    this._update();

    // velocidade em mundo, suavizada (o pelo reage com algum atraso = inércia)
    if (dt > 0) {
      const v = this.position.clone().sub(prev).divideScalar(dt);
      this.velocity.lerp(v, 1 - Math.exp(-6 * dt));
    }

    this._animate(dt, t);
    this._updateFurForces(t);
  }

  shells() { return furUniforms.uShells.value; }

  _update() {
    const r = RADIUS + world.surfaceAt(this.dir);
    this.position.copy(this.dir).multiplyScalar(r);
    const z = this.fwd.clone().negate();
    const x = new THREE.Vector3().crossVectors(this.dir, z).normalize();
    this.mesh.matrix.makeBasis(x, this.dir, z)
      .scale(new THREE.Vector3(SCALE, SCALE, SCALE))
      .setPosition(this.position);
    this.mesh.matrixAutoUpdate = false;
    this.mesh.matrixWorldNeedsUpdate = true;
  }

  _animate(dt, t) {
    const { body, head, tail, legs } = this.parts;
    const run = Math.min(this.speed / 6, 1);       // 0 parado → 1 a correr
    this.gait += this.speed * dt * 2.4;            // fase do trote avança com a distância
    for (const l of legs) l.rotation.x = Math.sin(this.gait + l.userData.phase) * 0.7 * run;
    body.position.y = BODY_Y + Math.abs(Math.sin(this.gait)) * 0.05 * run;
    head.rotation.x = Math.sin(this.gait * 2) * 0.05 * run + (1 - run) * Math.sin(t * 1.3) * 0.08;
    // parado: abana a cauda depressa (contente); a correr: cauda mais baixa e calma
    tail.rotation.y = Math.sin(t * (run > 0.5 ? 4 : 13)) * (run > 0.5 ? 0.2 : 0.6);
    tail.rotation.x = run * 0.5; // a correr a cauda abre para trás (Rx>0 inclina +Y para +Z)
  }

  _updateFurForces(t) {
    furUniforms.uTime.value = t;
    // gravidade RADIAL: puxa a ponta do pelo para o centro do planeta
    furUniforms.uGravity.value.copy(this.dir).multiplyScalar(-0.25);
    // inércia: a ponta fica para trás em relação ao movimento (oposto à velocidade)
    furUniforms.uMotion.value.copy(this.velocity).multiplyScalar(-0.05).clampLength(0, 1.2);
    // vento: direção tangente que roda lentamente
    const w = new THREE.Vector3(Math.cos(t * 0.1), 0, Math.sin(t * 0.1));
    w.addScaledVector(this.dir, -w.dot(this.dir));
    furUniforms.uWind.value.copy(w).multiplyScalar(0.35);
  }
}
