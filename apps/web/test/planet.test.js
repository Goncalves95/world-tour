import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { RADIUS, H_MAX, heightAt, biomeAt, latLonToDir, CONTINENTS } from '../src/planet.js';
import { randomDirs } from './helpers.js';

test('latLonToDir devolve vetores unitários', () => {
  for (const [la, lo] of [[0, 0], [90, 0], [-90, 0], [35, 140], [-28, -75]]) {
    assert.ok(Math.abs(latLonToDir(la, lo).length() - 1) < 1e-12);
  }
});

test('relevo limitado: lição da v0.8/v0.9 (a silhueta tem de parecer redonda)', () => {
  let min = Infinity, max = -Infinity;
  for (const d of randomDirs(6000)) { const h = heightAt(d); min = Math.min(min, h); max = Math.max(max, h); }
  assert.ok(max <= H_MAX + 0.05, `máximo ${max}`);
  assert.ok(min >= -1.05, `mínimo ${min}`);
  // ±2.5% do raio, aproximadamente
  assert.ok(Math.max(max, -min) / RADIUS < 0.03);
});

test('existe terra e mar em proporções razoáveis', () => {
  const dirs = randomDirs(6000, 7);
  const land = dirs.filter((d) => biomeAt(d).s > 0).length / dirs.length;
  assert.ok(land > 0.35 && land < 0.8, `fração de terra ${land.toFixed(2)}`);
});

test('os três continentes do sul estão separados por mar (precisam de pontes)', () => {
  const south = CONTINENTS.filter((c) => ['plains', 'forest', 'desert'].includes(c.id) && c.lat < 0);
  assert.equal(south.length, 3);
  for (let i = 0; i < 3; i++) {
    const a = south[i].dir, b = south[(i + 1) % 3].dir;
    // ao longo do arco a→b há pelo menos uma amostra abaixo do nível do mar
    let water = false;
    for (let t = 0; t <= 1; t += 0.01) {
      const d = a.clone().lerp(b, t).normalize();
      if (biomeAt(d).s < 0) { water = true; break; }
    }
    assert.ok(water, `${south[i].id} ↔ ${south[(i + 1) % 3].id} sem mar entre eles`);
  }
});

test('terra espalhada: nenhum hemisfério fica sem terra', () => {
  for (const axis of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]]) {
    const n = new THREE.Vector3(...axis);
    const dirs = randomDirs(3000, 3).filter((d) => d.dot(n) > 0.3);
    const land = dirs.filter((d) => biomeAt(d).s > 0).length / dirs.length;
    assert.ok(land > 0.15, `hemisfério ${axis}: só ${(land * 100).toFixed(0)}% de terra`);
  }
});
