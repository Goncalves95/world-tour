import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { RADIUS } from '../src/planet.js';
import { buildRoads } from '../src/roads.js';
import { world } from '../src/world.js';
import { Car } from '../src/car.js';
import { beacons } from './helpers.js';

buildRoads(beacons());
const home = (() => {
  const b = beacons(), a = b.find((x) => x.zone.id === 'inkflow').dir, l = b.find((x) => x.zone.id === 'lumen').dir;
  const dir = a.clone().add(l).normalize();
  return { dir, fwd: l.clone().addScaledVector(dir, -l.dot(dir)).normalize() };
})();

test('movimento na esfera: dir e fwd continuam unitários e ortogonais (destaque 1)', () => {
  const car = new Car();
  car.placeAt(home.dir, home.fwd);
  for (let i = 0; i < 3000; i++) car.step(1 / 60, { up: true, left: i % 400 < 150, right: i % 400 > 300 });
  assert.ok(Math.abs(car.dir.length() - 1) < 1e-9);
  assert.ok(Math.abs(car.fwd.length() - 1) < 1e-9);
  assert.ok(Math.abs(car.dir.dot(car.fwd)) < 1e-9, `fwd·dir = ${car.dir.dot(car.fwd)}`);
  // a posição do modelo está sobre a superfície (raio = R + altura suavizada)
  assert.ok(Math.abs(car.position.length() - (RADIUS + car.h)) < 1e-6);
});

test('a direito na estrada, o carro anda à velocidade máxima de estrada (13 u/s)', () => {
  const car = new Car();
  car.placeAt(home.dir, home.fwd);
  // 1.1 s: chega aos 13 u/s em 13/15 ≈ 0.87 s e percorre ~8.7 u — antes da ilha da rotunda da Lumen
  // (a estrada leva ao centro da rotunda, ~13 u à frente; a 1.ª versão do teste corria 2 s e batia na ilha)
  for (let i = 0; i < 66; i++) car.step(1 / 60, { up: true });
  assert.ok(car.speed > 12.5 && car.speed <= 13.0001, `v = ${car.speed}`);
});

test('colisão: contra uma árvore à frente, o carro nunca a atravessa', () => {
  const car = new Car();
  car.placeAt(home.dir, home.fwd);
  const tree = home.dir.clone().applyAxisAngle(new THREE.Vector3().crossVectors(home.dir, home.fwd).normalize(), 8 / RADIUS);
  world.obstacles.push({ dir: tree, r: 0.45, type: 'teste' });
  let minDist = Infinity;
  for (let i = 0; i < 300; i++) { car.step(1 / 60, { up: true }); minDist = Math.min(minDist, car.dir.angleTo(tree) * RADIUS); }
  world.obstacles.pop();
  assert.ok(minDist >= 1.25 + 0.45 - 0.35, `chegou a ${minDist.toFixed(2)} u do centro da árvore`);
  assert.ok(car.dir.angleTo(tree) * RADIUS < 3, 'devia ter ficado encostado à árvore');
});

test('água: a conduzir para o mar, o carro pára na margem (nunca fica sobre água fora de ponte)', () => {
  const car = new Car();
  // a partir do Início, para o lado (perpendicular à estrada), até ao mar
  const side = new THREE.Vector3().crossVectors(home.fwd, home.dir).normalize();
  car.placeAt(home.dir, side);
  for (let i = 0; i < 60 * 25; i++) {
    car.step(1 / 60, { up: true });
    assert.ok(world.drivable(car.dir), 'o carro entrou na água');
  }
});

test('luzes: travão ao carregar em trás em andamento; marcha-atrás com o carro parado', () => {
  const car = new Car();
  car.placeAt(home.dir, home.fwd);
  for (let i = 0; i < 60; i++) car.step(1 / 60, { up: true });
  for (let i = 0; i < 10; i++) car.step(1 / 60, { down: true });
  assert.ok(car.brk > 0.9 && car.rev < 0.1, `travão ${car.brk}, marcha-atrás ${car.rev}`);
  for (let i = 0; i < 120; i++) car.step(1 / 60, { down: true });   // 2 s de marcha-atrás (sem chegar à rotunda da InkFlow)
  assert.ok(car.speed < 0 && car.rev > 0.9 && car.brk < 0.1, `v ${car.speed}, marcha-atrás ${car.rev}`);
});
