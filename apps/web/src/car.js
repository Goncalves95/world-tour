import * as THREE from 'three';
import { RADIUS, WORLD_SCALE } from './planet.js';
import { world } from './world.js';

// v1.1: R=40 (volta = 2π·40 ≈ 251 u). Na estrada MAX=13 (volta em ~19 s); fora de estrada só 70%
// (terra/areia/relva): a estrada passa a valer a pena.
const ACCEL = 15, BRAKE = 25, MAX = 13, TURBO = 1.8, TURN = 1.9, DRAG = 0.6, OFFROAD = 0.7;
const CAR_R = 1.2;   // raio de colisão (meia diagonal da carroçaria ≈ 1.5; um pouco menos é mais justo)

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

  _build() {
    const g = new THREE.Group();
    const body = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.5, 2.6),
      new THREE.MeshStandardMaterial({ color: 0xff4500, roughness: 0.5, flatShading: true }));
    body.position.y = 0.55;
    const cab = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.45, 1.2),
      new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.3 }));
    cab.position.set(0, 1.0, 0.15);
    const wheelGeo = new THREE.CylinderGeometry(0.35, 0.35, 0.3, 12).rotateZ(Math.PI / 2);
    const wheelMat = new THREE.MeshStandardMaterial({ color: 0x0a0a0a });
    for (const [x, z] of [[-0.75, -0.9], [0.75, -0.9], [-0.75, 0.9], [0.75, 0.9]]) {
      const w = new THREE.Mesh(wheelGeo, wheelMat); w.position.set(x, 0.35, z); g.add(w);
    }
    // faróis: luzes reais, para o planeta noturno
    // alcance proporcional ao planeta (40 u era quase o raio inteiro do planeta novo)
    const head = new THREE.SpotLight(0xfff1e0, 60, 40 * WORLD_SCALE, 0.6, 0.6);
    head.position.set(0, 0.8, -1.3);
    head.target.position.set(0, 0, -8 * WORLD_SCALE);
    g.add(head, head.target);
    g.add(body, cab);
    return g;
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
    this.mesh.matrix.makeBasis(x, this.dir, z).setPosition(this.position);
    this.mesh.matrixAutoUpdate = false;
    this.mesh.matrixWorldNeedsUpdate = true;
  }
}
