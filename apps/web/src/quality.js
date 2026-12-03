// ============================================================================
//  Níveis de qualidade e qualidade automática.
//  Medições (SwiftShader = render por CPU, pior caso, 1280×720): ver docs/PROCESS.md v2.6.
//  O custo dominante num CPU/GPU fraco é o PREENCHIMENTO (nº de píxeis × custo do shader por píxel):
//  por isso os níveis mexem sobretudo na escala de render e no nº de luzes (cada luz entra no
//  shader de TODOS os MeshStandardMaterial, em cada píxel).
// ============================================================================
export const LEVELS = ['alta', 'baixa', 'mínima'];

export const PRESETS = {
  alta:   { scale: () => Math.min(devicePixelRatio || 1, 2), shells: 32, zoneLights: true,  carExtraLights: true,  snow: true,  msaa: 4 },
  baixa:  { scale: () => 1,                                  shells: 12, zoneLights: false, carExtraLights: true,  snow: true,  msaa: 0 },
  // escala 0.6: o canvas é desenhado com 60% da resolução e o CSS estica-o (mais desfocado, ~2.8× menos píxeis)
  mínima: { scale: () => 0.6,                                shells: 4,  zoneLights: false, carExtraLights: false, snow: false, msaa: 0 },
};

// Qualidade automática: só DESCE (subir sozinho podia criar um ciclo sobe-desce).
// Janela de 2 s de tempos de frame; se a MEDIANA dos fps < 40 → um nível abaixo, e espera 3 s.
// A mediana ignora picos isolados (ex.: compilação de um shader) melhor do que a média.
export class AutoQuality {
  constructor({ warmup = 3, window = 2, threshold = 40, cooldown = 3 } = {}) {
    Object.assign(this, { warmup, window, threshold, cooldown });
    this.samples = []; this.t = 0; this.wait = warmup; this.enabled = true;
  }
  // devolve true quando é altura de descer um nível
  feed(dt) {
    if (!this.enabled) return false;
    if (this.wait > 0) { this.wait -= dt; this.samples.length = 0; this.t = 0; return false; }
    this.samples.push(dt); this.t += dt;
    if (this.t < this.window) return false;
    const s = [...this.samples].sort((a, b) => a - b);
    const fps = 1 / s[Math.floor(s.length / 2)];
    this.lastFps = fps;
    this.samples.length = 0; this.t = 0;
    if (fps < this.threshold) { this.wait = this.cooldown; return true; }
    return false;
  }
}
