import { test } from 'node:test';
import * as THREE from 'three';
import assert from 'node:assert/strict';
import { RADIUS, SEA, heightAt, biomeAt, latLonToDir } from '../src/planet.js';
import { buildRoads } from '../src/roads.js';
import { world } from '../src/world.js';
import { beacons, zones } from './helpers.js';

const roads = buildRoads(beacons());

test('as zonas ficam em terra firme, longe da costa', () => {
  for (const b of beacons()) {
    const { s } = biomeAt(b.dir);
    assert.ok(s > 0.15, `${b.zone.id} demasiado perto do mar (s = ${s.toFixed(2)})`);
  }
});

test('a estrada nunca fica por baixo do terreno e sobre o mar vai sempre em ponte', () => {
  for (const r of world.road) {
    const h = heightAt(r.dir);
    assert.ok(r.deck >= h - 1e-6, `tabuleiro abaixo do terreno (${r.deck} < ${h})`);
    if (h < SEA) assert.ok(r.deck > 0.3, 'troço sobre o mar sem ponte');
  }
});

test('sem fragmentos de ponte: todas as pontes têm pelo menos 3 u (morfologia, v2.2)', () => {
  // percorre as amostras por ordem e mede os troços contíguos com bridge = true
  let run = 0;
  const runs = [];
  for (const r of world.road) { if (r.bridge) run++; else { if (run) runs.push(run); run = 0; } }
  if (run) runs.push(run);
  assert.ok(runs.length >= 6, `só ${runs.length} pontes`);
  for (const n of runs) assert.ok(n * 0.5 >= 3, `ponte com ${n * 0.5} u`);
});

test('todas as zonas estão ligadas por estrada (ninguém fica isolado)', () => {
  for (const b of beacons()) {
    const near = world.nearestRoad(b.dir);
    assert.ok(near.dist < 6, `${b.zone.id} a ${near.dist.toFixed(1)} u da estrada`);
  }
  assert.ok(roads.roadLen > 300);
});

test('conteúdo: ids únicos, coordenadas válidas, links https', () => {
  const ids = new Set();
  for (const z of zones) {
    assert.ok(!ids.has(z.id), `id repetido ${z.id}`); ids.add(z.id);
    assert.ok(Math.abs(z.lat) <= 90 && Math.abs(z.lon) <= 360);
    assert.equal(typeof z.name, 'string');
    if (z.url) assert.match(z.url, /^https:\/\//);
    for (const l of z.links || []) assert.match(l.url, /^https:\/\//);
  }
  assert.ok(ids.has('contacts'));
});

test('consulta de colisão: penetração > 0 só dentro do raio', () => {
  // longe das rotundas (as ilhas das rotundas também são obstáculos)
  const d = latLonToDir(-45, 100);
  const before = world.obstacles.length;
  world.obstacles.push({ dir: d.clone(), r: 1, type: 'teste' });
  // ponto a 3 u do obstáculo: rodar d de 3/R rad em torno de um eixo perpendicular a d
  const axis = new THREE.Vector3(0, 1, 0).cross(d).normalize();
  const off = d.clone().applyAxisAngle(axis, 3 / RADIUS).normalize();
  assert.ok(world.penetration(d, 1.25).pen > 2);        // centro em cima do obstáculo
  assert.equal(world.penetration(off, 1.25).pen, 0);    // a 3 u: 3 > 1 + 1.25 → sem contacto
  world.obstacles.length = before;
});
