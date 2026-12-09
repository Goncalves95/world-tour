import * as THREE from 'three';
import { RADIUS, WORLD_SCALE, injectPlanetLight } from './planet.js';
import { world } from './world.js';

// v1.1: R=40 (volta = 2π·40 ≈ 251 u). Na estrada MAX=13 (volta em ~19 s); fora de estrada só 70%
// (terra/areia/relva): a estrada passa a valer a pena.
const _carScale = new THREE.Vector3(1, 1, 1);   // preenchido abaixo, depois de CAR_SCALE
const ACCEL = 15, BRAKE = 25, MAX = 13, TURBO = 1.8, TURN = 1.9, DRAG = 0.6, OFFROAD = 0.7;
const REV_OFF = new THREE.Color(0x2a2a2e), REV_ON = new THREE.Color(0xffffff);
const TAIL_DIM = new THREE.Color(0x8a1418), TAIL_BRAKE = new THREE.Color(0xff3030);
// Escala do modelo (v3.8: 1 → 0.8; ao lado das rotundas e dos monumentos o carro parecia grande).
// Aplicada na matriz do objeto: as luzes são filhas do modelo e encolhem com ele.
export const CAR_SCALE = 0.8;
const CAR_R = 1.25 * CAR_SCALE;
_carScale.setScalar(CAR_SCALE);  // raio de colisão (modelo com ~3.1 × 1.6 u à escala 1; meia diagonal ≈ 1.7, um pouco menos é mais justo)

// Estado do carro numa esfera:
//   dir  - direção unitária do centro do planeta até ao carro ("cima" local)
//   fwd  - vetor tangente unitário a apontar para onde o carro anda
// Mover = rodar dir e fwd em torno do eixo (dir x fwd) -> andar em círculo máximo.
export class Car {
  constructor() {
    this.dir = new THREE.Vector3(0, 1, 0);
    this.fwd = new THREE.Vector3(0, 0, -1);
    this.speed = 0;
    this.h = null;          // altura suavizada (para não "saltar" ao entrar/sair de uma ponte)
    this.bump = 0;          // velocidade do último choque (para a câmara tremer)
    this.position = new THREE.Vector3();
    this.mesh = this._build();
    this._update();
  }

  // Muscle car vermelho com partes pretas (inspiração de estilo; modelo original, sem emblemas).
  // Frente em −Z, cima em +Y, comprimento ~3.1 u, largura ~1.6 u.
  _build() {
    const g = new THREE.Group();
    // metalness baixo: sem mapa de ambiente, um material metálico quase não tem cor difusa e o vermelho
    // ficava bordeaux escuro à noite (1.ª versão com 0.45)
    const paint = injectPlanetLight(new THREE.MeshStandardMaterial({ color: 0xe3172f, metalness: 0.1, roughness: 0.35, emissive: 0x1a0000 }));
    paint.name = 'paint';   // o laboratório (lab.html) encontra os materiais pelo nome
    const black = injectPlanetLight(new THREE.MeshStandardMaterial({ color: 0x0c0c0e, metalness: 0.3, roughness: 0.25 }));
    black.name = 'black';
    const matte = injectPlanetLight(new THREE.MeshStandardMaterial({ color: 0x141416, roughness: 0.8 }));
    const box = (w, h, d, m, x, y, z) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z); return o; };

    // Extrudir um perfil LATERAL (s = posição ao longo do carro, y = altura) pela largura.
    // O Shape vive no plano XY e é extrudido em +Z; rotateY(−π/2) leva (x, y, z) → (−z, y, x):
    // o x do perfil passa a ser o z do carro (frente em −z) e a extrusão passa a ser a largura.
    const extrudeSide = (pts, width, bevel, arches = false) => {
      const s = new THREE.Shape();
      s.moveTo(pts[0][0], pts[0][1]);
      for (const [x, y] of pts.slice(1)) s.lineTo(x, y);
      if (arches) {
        // fundo da carroçaria, da frente para trás, com as cavas das rodas: arcos por cima
        // de cada roda (do ângulo π ao 0 no sentido dos ponteiros = passa pelo topo)
        for (const cz of [-0.98, 0.98]) { s.lineTo(cz - 0.46, 0.32); s.absarc(cz, 0.32, 0.46, Math.PI, 0, true); }
        s.lineTo(1.46, 0.32);
      }
      s.closePath();
      const geo = new THREE.ExtrudeGeometry(s, {
        depth: width - 2 * bevel, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 2, curveSegments: 10,
      });
      return geo.translate(0, 0, -(width - 2 * bevel) / 2).rotateY(-Math.PI / 2);
    };

    // carroçaria: traseira → mala → tejadilho (base) → capô comprido → nariz → fundo com cavas
    const body = new THREE.Mesh(extrudeSide([
      [1.46, 0.32], [1.53, 0.5], [1.49, 0.72], [0.9, 0.78], [-0.45, 0.77], [-1.35, 0.66], [-1.53, 0.58], [-1.56, 0.42], [-1.48, 0.32],
    ], 1.6, 0.05, true), paint);
    body.name = 'body'; g.add(body);
    // habitáculo: para-brisas inclinado, tejadilho, "fastback" a descer para a mala (preto brilhante)
    g.add(new THREE.Mesh(extrudeSide([[-0.45, 0.74], [1.1, 0.74], [0.5, 1.13], [-0.02, 1.13]], 1.26, 0.04), black));

    // riscas duplas pretas no capô e na mala (inclinadas como as superfícies)
    const hoodAng = Math.atan2(0.77 - 0.66, 1.35 - 0.45);
    for (const x of [-0.16, 0.16]) {
      const h = box(0.17, 0.02, 0.93, black, x, 0.77, -0.9); h.rotation.x = -hoodAng; g.add(h);
      g.add(box(0.17, 0.02, 0.58, black, x, 0.83, 1.2));
    }
    // grelha, splitter, para-choques, embaladeiras, spoiler, espelhos
    // (havia uma entrada de ar no capô, mas de frente juntava-se às riscas e parecia um "H")
    g.add(box(1.2, 0.17, 0.06, black, 0, 0.47, -1.6));                     // grelha
    g.add(box(1.5, 0.06, 0.25, matte, 0, 0.3, -1.5));                      // splitter
    g.add(box(1.4, 0.16, 0.06, black, 0, 0.42, 1.57));                     // painel traseiro
    for (const x of [-0.82, 0.82]) g.add(box(0.06, 0.1, 1.0, matte, x, 0.36, 0)); // embaladeiras
    const spoiler = box(1.45, 0.05, 0.22, black, 0, 0.84, 1.42); spoiler.name = 'spoiler'; g.add(spoiler);
    for (const x of [-0.72, 0.72]) g.add(box(0.14, 0.08, 0.12, black, x * 1.05, 0.86, -0.32));
    // faróis (emissivos, dentro da grelha) e farolins (barras vermelhas)
    const lamp = new THREE.MeshBasicMaterial({ color: 0xfff1d6 });
    // farolins: vermelho de presença (mais suave); ficam fortes ao travar (ver _animateLights)
    const tail = this.tailMat = new THREE.MeshBasicMaterial({ color: TAIL_DIM.clone() });
    for (const x of [-0.46, 0.46]) {
      g.add(box(0.24, 0.1, 0.03, lamp, x, 0.48, -1.64));
      g.add(box(0.42, 0.07, 0.03, tail, x, 0.6, 1.585));
    }

    // luzes de marcha-atrás: no painel traseiro, apagadas (cinzento) até se recuar;
    // a cor do material é interpolada entre "apagada" e "acesa" (ver _animateReverse)
    this.reverseMat = new THREE.MeshBasicMaterial({ color: 0x2a2a2e });
    for (const x of [-0.3, 0.3]) g.add(box(0.2, 0.08, 0.03, this.reverseMat, x, 0.43, 1.605));
    // foco branco para trás: ilumina o chão atrás do carro enquanto se recua
    this.reverseLight = new THREE.SpotLight(0xf4f6ff, 0, 10, 0.8, 0.7);
    this.reverseLight.position.set(0, 0.5, 1.6);
    this.reverseLight.target.position.set(0, 0, 6);
    g.add(this.reverseLight, this.reverseLight.target);
    this.rev = 0;
    // luz de travão: um ponto de luz vermelho atrás, que tinge o chão quando se trava
    this.brakeLight = new THREE.PointLight(0xff1a1a, 0, 5);
    this.brakeLight.position.set(0, 0.6, 1.9); this.brakeLight.name = 'brakeLight';
    g.add(this.brakeLight);
    this.brk = 0;

    // rodas: pneu + jante cinzenta + cubo; as da frente estão num pivô para virarem com a direção
    const tireGeo = new THREE.CylinderGeometry(0.37, 0.37, 0.3, 16).rotateZ(Math.PI / 2);
    const rimGeo = new THREE.CylinderGeometry(0.24, 0.24, 0.32, 10).rotateZ(Math.PI / 2);
    const spokeGeo = new THREE.BoxGeometry(0.33, 0.4, 0.06);
    const tireMat = injectPlanetLight(new THREE.MeshStandardMaterial({ color: 0x0a0a0a, roughness: 0.9 }));
    const rimMat = injectPlanetLight(new THREE.MeshStandardMaterial({ color: 0x3a3a40, metalness: 0.7, roughness: 0.35 }));
    this.wheels = [];
    for (const [x, z] of [[-0.78, -0.98], [0.78, -0.98], [-0.78, 0.98], [0.78, 0.98]]) {
      const pivot = new THREE.Group(); pivot.position.set(x, 0.37, z);
      pivot.name = `wheel${z < 0 ? 'F' : 'B'}${x < 0 ? 'L' : 'R'}`;
      const wheel = new THREE.Group();
      wheel.add(new THREE.Mesh(tireGeo, tireMat), new THREE.Mesh(rimGeo, rimMat));
      for (let k = 0; k < 3; k++) { const sp = new THREE.Mesh(spokeGeo, rimMat); sp.rotation.x = (k * Math.PI) / 3; wheel.add(sp); }
      pivot.add(wheel); g.add(pivot);
      this.wheels.push({ pivot, wheel, front: z < 0 });
    }
    this.spin = 0;

    // farol real (SpotLight) para iluminar o caminho à noite
    const head = new THREE.SpotLight(0xfff1e0, 60, 40 * WORLD_SCALE, 0.6, 0.6);
    head.position.set(0, 0.6, -1.6); head.name = 'headlight';
    head.target.position.set(0, 0, -8 * WORLD_SCALE);
    g.add(head, head.target);
    return g;
  }

  // Luzes traseiras, ambas com fade exponencial (~0.1 s):
  //  - marcha-atrás: o carro anda para trás, ou carrega-se em "trás" com o carro (quase) parado
  //    (é o momento em que se "mete a marcha-atrás");
  //  - travão: carrega-se em "trás" com o carro a andar para a FRENTE (S trava antes de recuar).
  _animateLights(dt, input) {
    const k = 1 - Math.exp(-20 * dt);
    const rev = this.speed < -0.1 || (input.down && this.speed <= 0.1) ? 1 : 0;
    const brake = input.down && this.speed > 0.1 ? 1 : 0;
    this.rev += (rev - this.rev) * k;
    this.brk += (brake - this.brk) * k;
    this.reverseMat.color.lerpColors(REV_OFF, REV_ON, this.rev);
    this.reverseLight.intensity = 30 * this.rev;
    this.tailMat.color.lerpColors(TAIL_DIM, TAIL_BRAKE, this.brk);
    this.brakeLight.intensity = 12 * this.brk;
  }

  // Rodas: giram pelo ângulo = distância / raio do pneu; as da frente viram até ±0.4 rad.
  _animateWheels(dt, steer) {
    this.spin -= (this.speed * dt) / 0.37;
    for (const w of this.wheels) {
      w.wheel.rotation.x = this.spin;
      if (w.front) w.pivot.rotation.y += (steer * 0.4 - w.pivot.rotation.y) * (1 - Math.exp(-10 * dt));
    }
  }

  step(dt, input) {
    const onRoad = world.roadAt(this.dir) !== null;
    const throttle = (input.up ? 1 : 0) - (input.down ? 1 : 0);
    const max = MAX * (input.boost ? TURBO : 1) * (onRoad ? 1 : OFFROAD);
    if (throttle > 0) this.speed += ACCEL * dt;
    else if (throttle < 0) this.speed -= (this.speed > 0 ? BRAKE : ACCEL * 0.6) * dt;
    else this.speed -= Math.sign(this.speed) * Math.min(Math.abs(this.speed), DRAG * 8 * dt);
    // fora de estrada acima do limite: trava suavemente em vez de cortar (sem "parede invisível")
    if (this.speed > max) this.speed = Math.max(max, this.speed - BRAKE * dt);
    this.speed = Math.max(this.speed, -max * 0.4);

    // direção: curva mais com velocidade (não roda parado)
    const steer = (input.left ? 1 : 0) - (input.right ? 1 : 0);
    // aderência mínima de 0.35 enquanto se acelera: encostado a uma árvore (velocidade ≈ 0)
    // ainda dá para rodar e sair, em vez de ficar preso até fazer marcha-atrás
    const grip = Math.min(1, Math.max(Math.abs(this.speed) / 4, throttle !== 0 ? (this.touching ? 0.6 : 0.35) : 0));
    this.fwd.applyAxisAngle(this.dir, steer * TURN * grip * Math.sign(this.speed || 1) * dt);

    // avançar: ângulo = distância / raio. Calculamos o CANDIDATO e só o aceitamos se for válido.
    const angle = (this.speed * dt) / RADIUS;
    const axis = new THREE.Vector3().crossVectors(this.dir, this.fwd).normalize();
    const nDir = this.dir.clone().applyAxisAngle(axis, angle).normalize();
    const nFwd = this.fwd.clone().applyAxisAngle(axis, angle);

    // Colisões:
    //  - água: o candidato não é conduzível mas a posição atual é → bate na margem.
    //  - obstáculos: a penetração no candidato é MAIOR do que a atual → está a ir contra ele.
    //    (comparar com a atual deixa sempre sair de um obstáculo, mesmo que se tenha nascido nele)
    const water = !world.drivable(nDir) && world.drivable(this.dir);
    const pen0 = world.penetration(this.dir, CAR_R).pen;
    const p1 = water ? null : world.penetration(nDir, CAR_R);
    const hit = p1 && p1.pen > pen0 + 1e-4;
    // n = direção carro→obstáculo no plano tangente (a "normal" do contacto)
    const n = hit ? p1.hit.dir.clone().addScaledVector(this.dir, -p1.hit.dir.dot(this.dir)).normalize() : null;
    const headOn = hit && this.fwd.dot(n) * Math.sign(this.speed) > 0.6;
    if (water || headOn) {
      // de frente (ou contra a margem): ressalto — inverte e perde 70% da velocidade
      this.bump = Math.abs(this.speed);
      this.speed = -this.speed * 0.3;
    } else if (hit) {
      // de raspão: DESLIZAR. Tira-se ao deslocamento m a componente segundo n:  m' = m − (m·n)·n
      // (fica só a parte tangente ao obstáculo), e perde-se velocidade conforme o ângulo do choque.
      const m = nDir.clone().sub(this.dir);
      const along = m.dot(n);
      if (along > 0) m.addScaledVector(n, -along);
      const sDir = this.dir.clone().add(m).normalize();
      if (world.penetration(sDir, CAR_R).pen <= pen0 + 1e-4 && world.drivable(sDir)) this.dir.copy(sDir);
      // perda de velocidade: forte só na 1.ª frame do contacto (o "toque"); depois fricção contínua
      // exp(−3·dt·|fwd·n|), independente do framerate (multiplicar por 0.55 em CADA frame, como na
      // 1.ª versão, deixava o carro a rastejar a ~0.5 km/h encostado à árvore)
      const c = Math.abs(this.fwd.dot(n));
      if (!this.touching) { this.speed *= 1 - 0.5 * c; this.bump = Math.abs(this.speed) * 0.3; }
      else this.speed *= Math.exp(-3 * dt * c);
    } else {
      this.dir.copy(nDir);
      this.fwd.copy(nFwd);
    }
    this.touching = !!(hit || water);
    this._animateWheels(dt, steer);
    this._animateLights(dt, input);
    // re-ortogonalizar fwd (evita deriva numérica)
    this.fwd.addScaledVector(this.dir, -this.fwd.dot(this.dir)).normalize();
    this._update(dt);
  }

  // Teletransporte: novo estado (dir, fwd) e velocidade.
  placeAt(dir, fwd, speed = 0) {
    this.dir.copy(dir).normalize();
    this.fwd.copy(fwd).addScaledVector(this.dir, -fwd.dot(this.dir)).normalize();
    this.speed = speed;
    this.h = null;
    this._update();
  }

  _update(dt = 0) {
    // altura alvo = superfície (estrada/ponte, terreno ou mar); suavizada exponencialmente
    const target = world.surfaceAt(this.dir);
    this.h = this.h === null || dt === 0 ? target : this.h + (target - this.h) * (1 - Math.exp(-14 * dt));
    const r = RADIUS + this.h;
    this.position.copy(this.dir).multiplyScalar(r);
    // base: z = -fwd (o modelo aponta para -Z), y = dir, x = y × z
    const z = this.fwd.clone().negate();
    const x = new THREE.Vector3().crossVectors(this.dir, z).normalize();
    this.mesh.matrix.makeBasis(x, this.dir, z).scale(_carScale).setPosition(this.position);
    this.mesh.matrixAutoUpdate = false;
    this.mesh.matrixWorldNeedsUpdate = true;
  }
}
