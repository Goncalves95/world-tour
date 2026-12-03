import { test } from 'node:test';
import assert from 'node:assert/strict';
import { AutoQuality, LEVELS, PRESETS } from '../src/quality.js';

globalThis.devicePixelRatio = 2;

test('presets: cada nível é mais barato do que o anterior', () => {
  for (let i = 1; i < LEVELS.length; i++) {
    const a = PRESETS[LEVELS[i - 1]], b = PRESETS[LEVELS[i]];
    assert.ok(b.scale() <= a.scale() && b.shells <= a.shells);
  }
});

test('qualidade automática: a 60 fps não desce', () => {
  const q = new AutoQuality();
  for (let i = 0; i < 60 * 20; i++) assert.equal(q.feed(1 / 60), false);
});

test('qualidade automática: a 20 fps desce depois do aquecimento + janela, e espera antes de voltar a descer', () => {
  const q = new AutoQuality({ warmup: 3, window: 2, cooldown: 3 });
  let t = 0, drops = [];
  for (let i = 0; i < 20 * 12; i++) { t += 1 / 20; if (q.feed(1 / 20)) drops.push(t); }
  assert.ok(drops.length >= 2);
  assert.ok(drops[0] >= 5 - 1e-6 && drops[0] < 5.2, `primeira descida aos ${drops[0]} s`);
  assert.ok(drops[1] - drops[0] >= 5 - 1e-6, 'não respeitou o intervalo (cooldown + janela)');
});

test('qualidade automática: um pico isolado (ex.: compilar um shader) não faz descer (mediana)', () => {
  const q = new AutoQuality({ warmup: 0 });
  let dropped = false;
  for (let i = 0; i < 200; i++) dropped ||= q.feed(i === 50 ? 0.5 : 1 / 60);
  assert.equal(dropped, false);
});
