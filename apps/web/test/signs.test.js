import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildRoads } from '../src/roads.js';
import { exitSigns } from '../src/signs.js';
import { beacons } from './helpers.js';

// placas de direção: Dijkstra no grafo das estradas (ver signs.js)
const bs = beacons();
const { graph } = buildRoads(bs);
const labels = new Map(bs.map((b, i) => [b.zone.id, { name: b.zone.id, key: String(i + 1) }]));
labels.set('inicio', { name: 'inicio', key: 'H' });
const all = exitSigns(graph, labels, Infinity);   // sem o limite de 3 linhas, para verificar a partição

test('placas: em cada nó, cada destino aparece em exatamente uma saída (e nunca o próprio nó)', () => {
  for (const id of graph.nodes.keys()) {
    const here = all.filter((s) => s.at === id).flatMap((s) => s.rows.map((r) => r.id));
    assert.ok(!here.includes(id), `${id} aponta para si próprio`);
    const expected = [...labels.keys()].filter((z) => z !== id).sort();
    assert.deepEqual([...here].sort(), expected, `partição errada em ${id}`);
  }
});

test('placas: um destino vizinho aparece na sua estrada com a distância do arco (θ·R)', () => {
  for (const e of graph.edges) {
    if (!labels.has(e.b)) continue;
    const sign = all.find((s) => s.at === e.a && s.to === e.b);
    const row = sign && sign.rows.find((r) => r.id === e.b);
    // pode haver um caminho mais curto por outro lado; então o vizinho está noutra saída com menor distância
    if (row) assert.ok(Math.abs(row.dist - e.len) < 1e-9, `${e.a}→${e.b}: ${row.dist} ≠ ${e.len}`);
    else {
      const other = all.filter((s) => s.at === e.a).flatMap((s) => s.rows).find((r) => r.id === e.b);
      assert.ok(other && other.dist <= e.len + 1e-9, `${e.a}→${e.b} sem caminho mais curto alternativo`);
    }
  }
});

test('placas: linhas ordenadas da mais perto para a mais longe, no máximo 3', () => {
  for (const s of exitSigns(graph, labels)) {
    assert.ok(s.rows.length >= 1 && s.rows.length <= 3);
    for (let i = 1; i < s.rows.length; i++) assert.ok(s.rows[i].dist >= s.rows[i - 1].dist);
  }
});

import { tourSigns } from '../src/signs.js';
import { TOUR } from '../src/roads.js';

test('placas da volta (v4.2): uma por nó, na saída para o nó seguinte, com o próximo destino', () => {
  const ts = tourSigns(graph, labels, TOUR);
  assert.equal(ts.length, TOUR.length);
  TOUR.forEach((id, i) => {
    const s = ts.find((x) => x.at === id);
    assert.equal(s.to, TOUR[(i + 1) % TOUR.length], `${id}: placa na saída errada`);
    // o destino é o primeiro nó com etiqueta depois deste, na ordem da volta
    let k = 1; while (!labels.has(TOUR[(i + k) % TOUR.length])) k++;
    assert.equal(s.rows[0].id, TOUR[(i + k) % TOUR.length]);
    assert.ok(s.rows[0].dist > 0);
  });
});
