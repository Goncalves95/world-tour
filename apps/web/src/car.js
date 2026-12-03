import * as THREE from 'three';
import { RADIUS, WORLD_SCALE, heightAt } from './planet.js';

// v0.5: com R=28 a volta ao planeta encolheu de 2π·40 ≈ 251 u para 2π·28 ≈ 176 u.
// Velocidades × 0.7 para a volta à velocidade máxima continuar a demorar ~18 s (176/10 vs 251/14).
const ACCEL = 13, BRAKE = 21, MAX = 10, TURBO = 1.8, TURN = 1.9, DRAG = 0.6;

// Estado do carro numa esfera:
//   dir  - direção unitária do centro do planeta até ao carro ("cima" local)
//   fwd  - vetor tangente unitário a apontar para onde o carro anda
// Mover = rodar dir e fwd em torno do eixo (dir x fwd) -> andar em círculo máximo.
export class Car {
  constructor() {
    this.dir = new THREE.Vector3(0, 1, 0);
    this.fwd = new THREE.Vector3(0, 0, -1);
    this.speed = 0;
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
    const throttle = (input.up ? 1 : 0) - (input.down ? 1 : 0);
    const max = MAX * (input.boost ? TURBO : 1);
    if (throttle > 0) this.speed += ACCEL * dt;
    else if (throttle < 0) this.speed -= (this.speed > 0 ? BRAKE : ACCEL * 0.6) * dt;
    else this.speed -= Math.sign(this.speed) * Math.min(Math.abs(this.speed), DRAG * 8 * dt);
    this.speed = THREE.MathUtils.clamp(this.speed, -max * 0.4, max);

    // direção: curva mais com velocidade (não roda parado)
    const steer = (input.left ? 1 : 0) - (input.right ? 1 : 0);
    const grip = Math.min(1, Math.abs(this.speed) / 4);
    this.fwd.applyAxisAngle(this.dir, steer * TURN * grip * Math.sign(this.speed || 1) * dt);

    // avançar: ângulo = distância / raio
    const angle = (this.speed * dt) / RADIUS;
    const axis = new THREE.Vector3().crossVectors(this.dir, this.fwd).normalize();
    this.dir.applyAxisAngle(axis, angle).normalize();
    this.fwd.applyAxisAngle(axis, angle);
    // re-ortogonalizar fwd (evita deriva numérica)
    this.fwd.addScaledVector(this.dir, -this.fwd.dot(this.dir)).normalize();
    this._update();
  }

  // Teletransporte: novo estado (dir, fwd) e velocidade.
  placeAt(dir, fwd, speed = 0) {
    this.dir.copy(dir).normalize();
    this.fwd.copy(fwd).addScaledVector(this.dir, -fwd.dot(this.dir)).normalize();
    this.speed = speed;
    this._update();
  }

  _update() {
    const r = RADIUS + heightAt(this.dir);
    this.position.copy(this.dir).multiplyScalar(r);
    // base: z = -fwd (o modelo aponta para -Z), y = dir, x = y × z
    const z = this.fwd.clone().negate();
    const x = new THREE.Vector3().crossVectors(this.dir, z).normalize();
    this.mesh.matrix.makeBasis(x, this.dir, z).setPosition(this.position);
    this.mesh.matrixAutoUpdate = false;
    this.mesh.matrixWorldNeedsUpdate = true;
  }
}
