import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildRoads } from '../src/roads.js';
import { Navigator } from '../src/nav.js';
import { exitSigns } from '../src/signs.js';
import { beacons } from './helpers.js';

// GPS (nav.js): Floyd-Warshall no grafo das estradas + posição do carro numa estrada ou rotunda
const bs = beacons();
const { graph } = buildRoads(bs);
const nav = new Navigator(graph);
const at = (id) => bs.find((b) => b.zone.id === id).dir;

test('GPS: a partir do centro de uma zona, as distâncias batem com o Dijkstra das placas', () => {
  const labels = new Map(bs.map((b) => [b.zone.id, { name: b.zone.id, key: '' }]));
  const signs = exitSigns(graph, labels, Infinity);
  for (const b of bs) {
    // a amostra de estrada mais próxima do centro é do anel (a ilha central não tem estrada): margem = raio do anel
    for (const s of signs.filter((x) => x.at === b.zone.id)) for (const r of s.rows) {
      const route = nav.route(b.dir, [r.id]);
      assert.ok(Math.abs(route.dist - r.dist) < 4.5, `${b.zone.id}→${r.id}: GPS ${route.dist.toFixed(1)} vs Dijkstra ${r.dist.toFixed(1)}`);
    }
  }
});

test('GPS: escolhe o candidato mais perto pela estrada e o caminho acaba nele', () => {
  const ids = bs.map((b) => b.zone.id).filter((id) => id !== 'inkflow');
  const route = nav.route(at('inkflow'), ids);
  for (const id of ids) assert.ok(route.dist <= nav.route(at('inkflow'), [id]).dist + 1e-9, `${id} estava mais perto`);
  const last = route.pts[route.pts.length - 1];
  assert.ok(last.angleTo(at(route.id)) * 40 < 0.01, 'o caminho não acaba no destino');
});

test('GPS: a meio de uma estrada, o custo soma o troço até à ponta certa', () => {
  const e = graph.edges.find((x) => x.a === 'inkflow' && x.b === 'lumen');
  const mid = e.pts[Math.floor(e.pts.length / 2)];
  const toLumen = nav.route(mid, ['lumen']).dist, toInk = nav.route(mid, ['inkflow']).dist;
  assert.ok(Math.abs(toLumen + toInk - e.len) < 1, `${toLumen.toFixed(1)} + ${toInk.toFixed(1)} ≠ ${e.len.toFixed(1)}`);
});
