import * as THREE from 'three';
import { RADIUS } from './planet.js';
import { world } from './world.js';

// ============================================================================
//  Portal de teletransporte (destaque 2)
// ============================================================================
//  Duas peças, ambas em shader próprio:
//   1) PortalMesh — o disco do portal no mundo: remoinho em coordenadas polares,
//      ruído fBm e anéis que fluem para dentro. Mistura aditiva por cima da cena.
//   2) PostWarp   — distorção RADIAL do que está atrás do portal. A cena é desenhada
//      para uma textura (render target) e um passe de ecrã inteiro remapeia as UVs à
//      volta do centro projetado do portal: rotação (remoinho) + contração (lente) + ruído.
//      Só corre enquanto há um portal ativo (custo zero no resto do tempo).
//  E a máquina de estados da viagem (Teleport): abrir → aproximar → salto → saída.
// ============================================================================

// Ruído partilhado pelos dois shaders.
const NOISE_GLSL = /* glsl */ `
// "Hash without Sine" (Dave Hoskins, MIT)
float hash12(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * .1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}
// Value noise: hash nos 4 cantos da célula, interpolado com a curva suave f = t²(3−2t)
// (derivada 0 nos cantos → sem "vincos" na grelha).
float vnoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash12(i), hash12(i + vec2(1, 0)), u.x),
             mix(hash12(i + vec2(0, 1)), hash12(i + vec2(1, 1)), u.x), u.y);
}
// fBm (fractional Brownian motion): soma de 4 oitavas, cada uma com o dobro da frequência
// e metade da amplitude → detalhe a várias escalas (como nuvens/fumo).
float fbm(vec2 p) {
  float s = 0.0, a = 0.5;
  for (int k = 0; k < 4; k++) { s += a * vnoise(p); p *= 2.03; a *= 0.5; }
  return s;
}`;

// ---------------------------------------------------------------------------
//  1) Disco do portal
// ---------------------------------------------------------------------------
const PORTAL_RADIUS = 2.2;      // u (o carro tem 1.4 de largura e ~1.25 de altura)
const PORTAL_LIFT = 2.0;        // centro do disco acima do chão

function portalMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uOpen: { value: 0 } },
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */ `
      uniform float uTime, uOpen;
      varying vec2 vUv;
      ${NOISE_GLSL}
      void main() {
        vec2 p = vUv * 2.0 - 1.0;               // [-1,1]², centro do disco = 0
        float r = length(p);
        float a = atan(p.y, p.x);
        // Remoinho: o ângulo é torcido mais perto do centro (1−r) e roda com o tempo.
        float swirl = a + 3.0 * (1.0 - r) + uTime * 1.6;
        // Ruído amostrado em (cos, sin)·r em vez de (a, r): atan salta de +π para −π,
        // e amostrar diretamente em 'a' criava uma costura visível numa semirreta.
        vec2 q = vec2(cos(swirl), sin(swirl)) * r * 2.5;
        float n = fbm(q * 1.7 + vec2(0.0, -uTime * 1.2));
        // Borda irregular: o raio efetivo é perturbado pelo ruído.
        float rr = r + (n - 0.5) * 0.18;
        if (rr > 1.0) discard;
        // Anéis a fluir para dentro: sin(k·r + ω·t) com fase perturbada pelo ruído.
        float rings = 0.5 + 0.5 * sin(rr * 22.0 + uTime * 7.0 + n * 6.0);
        float rim = smoothstep(0.72, 0.97, rr);              // aro brilhante
        float core = pow(1.0 - r, 3.0);                       // núcleo quente
        vec3 orange = vec3(1.0, 0.27, 0.0), hot = vec3(1.0, 0.85, 0.6);
        vec3 col = orange * (0.25 + 0.75 * rings) * (0.35 + 0.65 * n) * (0.4 + rim * 1.6)
                 + hot * core * 0.9;
        // Aditivo: alfa escala tudo. No meio é mais transparente → vê-se o mundo distorcido.
        float alpha = uOpen * (0.35 + 0.65 * rim);
        gl_FragColor = vec4(col * alpha, 1.0);
        #include <colorspace_fragment>
      }`,
  });
}

class PortalMesh {
  constructor() {
    this.material = portalMaterial();
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(2 * PORTAL_RADIUS, 2 * PORTAL_RADIUS), this.material);
    this.mesh.matrixAutoUpdate = false;
    this.mesh.visible = false;
    this.mesh.frustumCulled = false;
    this.center = new THREE.Vector3();
    this.open = 0;
  }
  // Coloca o disco de pé no ponto 'dir' da superfície, com a face virada para 'facing'
  // (tangente). Base: x = lado, y = cima local, z = normal do disco.
  place(dir, facing) {
    const up = dir.clone().normalize();
    const z = facing.clone().addScaledVector(up, -facing.dot(up)).normalize();
    const x = new THREE.Vector3().crossVectors(up, z);
    this.center.copy(up).multiplyScalar(RADIUS + world.surfaceAt(up) + PORTAL_LIFT);
    this._basis = [x, up, z];
    this.mesh.visible = true;
    this.setOpen(this.open);
  }
  setOpen(v) {
    this.open = v;
    this.material.uniforms.uOpen.value = Math.min(v, 1);
    const s = Math.max(v, 1e-3);
    const [x, y, z] = this._basis || [new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, 1)];
    this.mesh.matrix.makeBasis(x, y, z).scale(new THREE.Vector3(s, s, s)).setPosition(this.center);
    this.mesh.matrixWorldNeedsUpdate = true;
    this.mesh.visible = v > 0.001;
  }
}

// ---------------------------------------------------------------------------
//  2) Distorção radial em ecrã
// ---------------------------------------------------------------------------
export class PostWarp {
  constructor(renderer) {
    this.renderer = renderer;
    // HalfFloat: a cena é muito escura; em 8 bits lineares os gradientes escuros ficariam
    // em "degraus" (banding) depois da conversão para sRGB. samples:4 = MSAA no render target
    // (sem isto o passe intermédio perdia o antialiasing do canvas).
    this.rt = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 });
    this.size = new THREE.Vector2();
    this.material = new THREE.ShaderMaterial({
      uniforms: {
        tScene: { value: this.rt.texture },
        uCenter: { value: new THREE.Vector2(0.5, 0.5) },
        uRadius: { value: 0.2 },      // raio do portal no ecrã, em unidades de altura do ecrã
        uAspect: { value: 1 },
        uStrength: { value: 0 },
        uFlash: { value: 0 },
        uTime: { value: 0 },
      },
      depthTest: false, depthWrite: false,
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`,
      fragmentShader: /* glsl */ `
        uniform sampler2D tScene;
        uniform vec2 uCenter;
        uniform float uRadius, uAspect, uStrength, uFlash, uTime;
        varying vec2 vUv;
        ${NOISE_GLSL}
        void main() {
          // Vetor do centro do portal até este píxel, com x multiplicado pelo aspeto
          // para que a distorção seja CIRCULAR no ecrã (e não elíptica).
          vec2 d = vUv - uCenter; d.x *= uAspect;
          float r = length(d) / uRadius;            // 0 no centro, 1 na borda do portal
          // Peso da distorção: 1 no centro → 0 a 1.6 raios (smoothstep = transição suave,
          // sem "costura" na fronteira da zona afetada).
          float k = 1.0 - smoothstep(0.0, 1.6, r);
          k *= k;
          // a) Remoinho: rodar d por um ângulo que cresce para o centro.
          float ang = uStrength * 2.2 * k;
          float c = cos(ang), s = sin(ang);
          vec2 w = mat2(c, s, -s, c) * d;
          // b) Lente: amostrar MAIS PERTO do centro = a imagem parece puxada para dentro.
          w *= 1.0 - 0.5 * uStrength * k;
          // c) Ruído: tremura que anima a distorção (amplitude ∝ peso).
          w += (vec2(fbm(d * 9.0 + uTime), fbm(d * 9.0 - uTime + 4.0)) - 0.5) * 0.04 * uStrength * k;
          w.x /= uAspect;
          vec2 uv = uCenter + w;
          // d) Aberração cromática radial: R e B amostrados ligeiramente deslocados.
          vec2 ca = (uv - uCenter) * 0.012 * uStrength * k;
          vec3 col = vec3(texture2D(tScene, uv + ca).r, texture2D(tScene, uv).g, texture2D(tScene, uv - ca).b);
          // Clarão do salto: mistura com branco-quente.
          col = mix(col, vec3(1.0, 0.82, 0.68), uFlash);
          gl_FragColor = vec4(col, 1.0);
          #include <colorspace_fragment>
        }`,
    });
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.material);
    this.quad.frustumCulled = false;
    this.quadScene = new THREE.Scene();
    this.quadScene.add(this.quad);
    this.quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this._ndc = new THREE.Vector3();
    this._edge = new THREE.Vector3();
  }

  // MSAA do render target (qualidade): mudar 'samples' obriga a recriar os buffers (dispose).
  setSamples(n) { if (this.rt.samples !== n) { this.rt.samples = n; this.rt.dispose(); } }

  // Projeta o centro e um ponto da borda do portal para o ecrã → centro e raio em UV.
  aim(camera, center, worldRadius) {
    const u = this.material.uniforms;
    this._ndc.copy(center).project(camera);              // NDC ∈ [-1,1]³
    const behind = this._ndc.z > 1;                       // atrás da câmara
    const right = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 0);
    this._edge.copy(center).addScaledVector(right, worldRadius).project(camera);
    u.uCenter.value.set(this._ndc.x * 0.5 + 0.5, this._ndc.y * 0.5 + 0.5);
    // raio em unidades de ALTURA do ecrã (x em NDC tem de ser multiplicado pelo aspeto)
    u.uRadius.value = Math.max(Math.abs(this._edge.x - this._ndc.x) * 0.5 * camera.aspect, 1e-3);
    u.uAspect.value = camera.aspect;
    return !behind;
  }

  render(scene, camera) {
    const r = this.renderer;
    r.getDrawingBufferSize(this.size);
    if (this.rt.width !== this.size.x || this.rt.height !== this.size.y) this.rt.setSize(this.size.x, this.size.y);
    r.setRenderTarget(this.rt);
    r.render(scene, camera);
    r.setRenderTarget(null);
    r.render(this.quadScene, this.quadCam);
  }
}

// ---------------------------------------------------------------------------
//  3) A viagem
// ---------------------------------------------------------------------------
// Avançar 'dist' u ao longo do círculo máximo definido por (dir, fwd) — a mesma
// rotação que move o carro: eixo = dir × fwd, ângulo = dist / R.
function along(dir, fwd, dist) {
  const axis = new THREE.Vector3().crossVectors(dir, fwd).normalize();
  return [dir.clone().applyAxisAngle(axis, dist / RADIUS).normalize(), fwd.clone().applyAxisAngle(axis, dist / RADIUS)];
}
const easeOutBack = (t) => { const c = 1.7; return 1 + (c + 1) * (t - 1) ** 3 + c * (t - 1) ** 2; }; // abre com ligeiro "overshoot"

// chegada: 8.5 u antes do centro da zona (dentro da área sem árvores, fora da rotunda), a 4 u/s
const T_OPEN = 0.5, T_JUMP = 0.3, T_EXIT = 0.7, AHEAD = 9, EXIT_SPEED = 4, EXIT_BACK = 8.5;

export class Teleport {
  constructor(scene, renderer, { hold = false } = {}) {
    this.entry = new PortalMesh();
    this.exit = new PortalMesh();
    scene.add(this.entry.mesh, this.exit.mesh);
    this.warp = new PostWarp(renderer);
    this.state = 'idle';
    this.t = 0;
    this.hold = hold;
    this.flash = 0;
    this.focus = null;   // portal que a distorção segue
  }

  get justArrived() { return this.state === 'exit' && this.t < 0.05; }

  get busy() { return this.state !== 'idle' && this.state !== 'hold'; }

  // Iniciar a viagem para a direção 'target' (unitária) da zona.
  // pose = { dir, fwd, speed? } opcional: chegar exatamente ali (tecla H → Início, parado; destinos → pela estrada).
  start(car, target, pose = null) {
    if (this.busy) return false;
    if (car.dir.angleTo(target) * RADIUS < 12) return false;   // já está perto: não vale a pena
    this.target = target.clone();
    this.pose = pose;
    const [pd, pf] = along(car.dir, car.fwd, AHEAD);
    this.entry.place(pd, pf.clone().negate());                    // face virada para o carro
    this.entry.setOpen(0);
    this.entryDir = pd;
    this.focus = this.entry;
    this.state = 'open'; this.t = 0;
    return true;
  }

  // Para medir: um portal aberto à frente do carro, sem viagem.
  startHold(car) {
    const [pd, pf] = along(car.dir, car.fwd, AHEAD);
    this.entry.place(pd, pf.clone().negate());
    this.entry.setOpen(1);
    this.focus = this.entry;
    this.state = 'hold';
  }

  // Durante a viagem o jogador não conduz: o carro acelera a direito para o portal.
  overrideInput(input) {
    if (this.state === 'open' || this.state === 'approach' || this.state === 'jump') return { up: true };
    if (this.state === 'exit') return {};
    return input;
  }

  // Devolve true na frame em que o carro foi teletransportado (a câmara deve saltar).
  update(dt, time, car) {
    let teleported = false;
    this.t += dt;
    this.entry.material.uniforms.uTime.value = time;
    this.exit.material.uniforms.uTime.value = time;
    this.warp.material.uniforms.uTime.value = time;

    if (this.state === 'open') {
      this.entry.setOpen(easeOutBack(Math.min(this.t / T_OPEN, 1)));
      if (this.t >= T_OPEN) { this.state = 'approach'; this.t = 0; }
    } else if (this.state === 'approach') {
      // entrou quando a distância (arco) ao portal < 0.8 u; timeout de segurança 3 s
      // (ou se bater em algo pelo caminho — ex.: a ilha da rotunda — ou ao fim de 1.6 s)
      if (car.dir.angleTo(this.entryDir) * RADIUS < 0.8 || car.touching || this.t > 1.6) { this.state = 'jump'; this.t = 0; }
    } else if (this.state === 'jump') {
      this.flash = Math.min(this.t / T_JUMP, 1) ** 2;
      if (this.t >= T_JUMP) {
        // Teletransporte: chegar 6 u antes do farol, a apontar para ele.
        const up = this.target;
        let tangent = new THREE.Vector3(0, 1, 0).addScaledVector(up, -up.y);
        if (tangent.lengthSq() < 1e-4) tangent.set(1, 0, 0).addScaledVector(up, -up.x);
        tangent.normalize();
        const [ed, ef] = this.pose ? [this.pose.dir.clone(), this.pose.fwd.clone()] : along(up, tangent, -EXIT_BACK);
        car.placeAt(ed, ef, this.pose ? (this.pose.speed ?? 0) : EXIT_SPEED);
        // portal de saída 1.5 u atrás do carro, de costas para ele, a fechar
        const [xd, xf] = along(ed, ef, -1.5);
        this.exit.place(xd, xf);
        this.exit.setOpen(1);
        this.entry.setOpen(0);
        this.focus = this.exit;
        this.state = 'exit'; this.t = 0;
        teleported = true;
      }
    } else if (this.state === 'exit') {
      const k = Math.min(this.t / T_EXIT, 1);
      this.flash = (1 - k) ** 2;
      this.exit.setOpen(1 - k * k);
      if (k >= 1) { this.exit.setOpen(0); this.flash = 0; this.focus = null; this.state = 'idle'; }
    }
    return teleported;
  }

  // Desenhar a frame: com distorção se houver um portal ativo, senão direto (sem custo extra).
  render(renderer, scene, camera) {
    const f = this.focus;
    const active = f && (f.open > 0.001 || this.flash > 0);
    if (!active) { renderer.render(scene, camera); return false; }
    const u = this.warp.material.uniforms;
    const visible = this.warp.aim(camera, f.center, PORTAL_RADIUS * Math.max(f.open, 0.01));
    u.uStrength.value = visible ? Math.min(f.open, 1) * (1 + this.flash) : 0;
    u.uFlash.value = this.flash;
    this.warp.render(scene, camera);
    return true;
  }
}
