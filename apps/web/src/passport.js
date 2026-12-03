// ============================================================================
//  Passaporte: cada monumento é um carimbo. Visitar uma zona (ficar ~0.8 s na rotunda)
//  "carimba" o passaporte; P abre o passaporte; 7/7 mostra o ecrã de volta ao mundo completa.
//  Os carimbos são desenhados em canvas 2D (símbolo de cada monumento, sem assets de terceiros).
//  O progresso fica no localStorage (conveniência por visitante; se falhar, funciona na mesma).
// ============================================================================
import { RADIUS } from './planet.js';

const STORE = 'fernando-os.passport.v1';
const INK = {
  inkflow: '#8e3bd6', lumen: '#e07a00', elite: '#2a78c8', energy: '#2a9d5c',
  onlydevs: '#ff4500', future: '#d0352b', contacts: '#14909f', kitchen: '#b0662a',
};
const SHAPE = { inkflow: 'circle', lumen: 'rect', elite: 'rect', energy: 'oct', onlydevs: 'rect', future: 'circle', contacts: 'oct', kitchen: 'circle' };

// PRNG com semente (mulberry32) — os "furos" da borracha são sempre os mesmos em cada carimbo
function rng(seed) {
  return () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const hashStr = (s) => [...s].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619), 2166136261);

// Símbolo de cada monumento (traço com a tinta do carimbo), centrado em (0,0), ~±42 px
function icon(x, id) {
  x.beginPath();
  switch (id) {
    case 'inkflow':   // gota
      x.moveTo(0, -42); x.bezierCurveTo(26, -8, 30, 10, 30, 18); x.arc(0, 18, 30, 0, Math.PI); x.bezierCurveTo(-30, 10, -26, -8, 0, -42); break;
    case 'lumen':     // barras + tendência
      [[-30, 10], [-12, -6], [6, -16], [24, -32]].forEach(([bx, top]) => x.rect(bx - 6, top, 12, 40 - top));
      x.moveTo(-34, 4); x.lineTo(-12, -14); x.lineTo(6, -22); x.lineTo(30, -42); break;
    case 'elite':     // fatura + visto
      x.rect(-26, -40, 52, 72); for (let k = 0; k < 4; k++) { x.moveTo(-16, -26 + k * 12); x.lineTo(16, -26 + k * 12); }
      x.moveTo(-10, 18); x.lineTo(-2, 28); x.lineTo(20, 4); break;
    case 'energy':    // turbina
      x.moveTo(0, -8); x.lineTo(-4, 42); x.lineTo(4, 42); x.closePath();
      for (let k = 0; k < 3; k++) { const a = -Math.PI / 2 + (k * 2 * Math.PI) / 3; x.moveTo(0, -8); x.lineTo(Math.cos(a) * 36, -8 + Math.sin(a) * 36); } break;
    case 'onlydevs':  // t-shirt + </>
      x.moveTo(-14, -36); x.lineTo(-40, -22); x.lineTo(-30, -6); x.lineTo(-22, -12); x.lineTo(-22, 38); x.lineTo(22, 38);
      x.lineTo(22, -12); x.lineTo(30, -6); x.lineTo(40, -22); x.lineTo(14, -36); x.quadraticCurveTo(0, -24, -14, -36);
      x.moveTo(-6, 0); x.lineTo(-12, 8); x.lineTo(-6, 16); x.moveTo(6, 0); x.lineTo(12, 8); x.lineTo(6, 16); x.moveTo(3, -2); x.lineTo(-3, 18); break;
    case 'future':    // balão
      x.arc(0, -14, 26, Math.PI * 0.85, Math.PI * 0.15); x.lineTo(8, 20); x.lineTo(-8, 20); x.closePath();
      x.moveTo(0, -40); x.lineTo(0, 20); x.rect(-8, 26, 16, 12); break;
    case 'contacts':  // farol + raios
      x.moveTo(-10, 40); x.lineTo(-6, -20); x.lineTo(6, -20); x.lineTo(10, 40); x.closePath(); x.rect(-8, -30, 16, 10);
      x.moveTo(-14, -26); x.lineTo(-40, -38); x.moveTo(-14, -24); x.lineTo(-40, -14); x.moveTo(14, -26); x.lineTo(40, -38); x.moveTo(14, -24); x.lineTo(40, -14); break;
    case 'kitchen':   // chapéu de chef: banda + "nuvem" de três arcos
      x.rect(-22, 8, 44, 22); x.moveTo(-22, 8); x.arc(-16, -6, 16, Math.PI * 0.7, Math.PI * 1.75);
      x.arc(0, -18, 18, Math.PI * 1.15, Math.PI * 1.85); x.arc(16, -6, 16, Math.PI * 1.25, Math.PI * 0.3); x.lineTo(22, 8);
      x.moveTo(-14, 18); x.lineTo(14, 18); break;
    default: x.arc(0, 0, 30, 0, Math.PI * 2);
  }
  x.stroke();
}

// Desenha o carimbo inteiro → dataURL (PNG com fundo transparente)
export function stampImage(zone, date) {
  const S = 240, c = document.createElement('canvas'); c.width = c.height = S;
  const x = c.getContext('2d');
  const ink = INK[zone.id] || '#ff4500', shape = SHAPE[zone.id] || 'circle';
  x.translate(S / 2, S / 2);
  x.rotate((((hashStr(zone.id) >>> 0) % 21) - 10) * Math.PI / 180);   // cada carimbo ligeiramente torto
  x.strokeStyle = ink; x.fillStyle = ink; x.lineWidth = 6; x.lineJoin = 'round'; x.lineCap = 'round';
  const R = 104;
  const outline = (r) => {
    x.beginPath();
    if (shape === 'circle') x.arc(0, 0, r, 0, Math.PI * 2);
    else if (shape === 'oct') for (let k = 0; k <= 8; k++) { const a = Math.PI / 8 + (k * Math.PI) / 4; x[k ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r); }
    else x.roundRect(-r, -r * 0.82, 2 * r, 2 * r * 0.82, 14);
    x.stroke();
  };
  outline(R); x.lineWidth = 2.5; outline(R - 10);
  // símbolo do monumento
  x.lineWidth = 5; x.save(); x.translate(0, -12); x.scale(0.95, 0.95); icon(x, zone.id); x.restore();
  // nome: em arco nos carimbos circulares (cada letra rodada à volta do centro), direito nos outros
  const name = zone.name.toUpperCase();
  x.font = 'bold 17px ui-monospace, Consolas, monospace'; x.textAlign = 'center'; x.textBaseline = 'middle';
  if (shape === 'circle') {
    const span = Math.min(Math.PI * 1.15, name.length * 0.15), r = R - 26;
    [...name].forEach((ch, i) => {
      const a = -Math.PI / 2 - span / 2 + (span * (i + 0.5)) / name.length;
      x.save(); x.rotate(a + Math.PI / 2); x.fillText(ch, 0, -r); x.restore();
    });
  } else {
    x.font = `bold ${name.length > 14 ? 13 : 16}px ui-monospace, Consolas, monospace`;
    x.fillText(name, 0, -62);
  }
  x.font = '14px ui-monospace, Consolas, monospace';
  x.fillText(date, 0, 52);
  x.font = 'bold 11px ui-monospace, Consolas, monospace';
  x.fillText('FERNANDO OS · WORLD TOUR', 0, 72);
  // borracha gasta: pequenos furos aleatórios (apagados com destination-out) e manchas mais claras
  x.setTransform(1, 0, 0, 1, 0, 0);
  x.globalCompositeOperation = 'destination-out';
  const r = rng(hashStr(zone.id));
  for (let k = 0; k < 260; k++) { x.globalAlpha = 0.25 + r() * 0.6; x.beginPath(); x.arc(r() * S, r() * S, 0.6 + r() * 2.2, 0, Math.PI * 2); x.fill(); }
  x.globalAlpha = 1; x.globalCompositeOperation = 'source-over';
  return c.toDataURL('image/png');
}

const today = () => { const d = new Date(); const p = (n) => String(n).padStart(2, '0'); return `${p(d.getDate())}·${p(d.getMonth() + 1)}·${d.getFullYear()}`; };

export class Passport {
  constructor(zones, { onStamp = () => {}, onComplete = () => {} } = {}) {
    this.zones = zones;
    this.onStamp = onStamp; this.onComplete = onComplete;
    this.state = { visited: {}, doneShown: false };
    try { const s = JSON.parse(localStorage.getItem(STORE)); if (s && s.visited) this.state = { doneShown: false, ...s }; } catch { /* sem armazenamento: começa vazio */ }
    this.dwell = 0; this.dwellZone = null;
    this.btn = document.getElementById('passBtn');
    this.panel = document.getElementById('passport');
    this.pop = document.getElementById('stampPop');
    this.done = document.getElementById('tourDone');
    this.btn.addEventListener('click', () => this.toggle());
    this.panel.addEventListener('click', (e) => { if (e.target === this.panel || e.target.dataset.close !== undefined) this.toggle(false); });
    this.panel.querySelector('[data-reset]').addEventListener('click', () => this.reset());
    this.done.addEventListener('click', (e) => { if (e.target === this.done || e.target.dataset.close !== undefined) this.done.classList.add('hidden'); });
    this.render();
  }

  get count() { return this.zones.filter((z) => this.state.visited[z.id]).length; }

  save() { try { localStorage.setItem(STORE, JSON.stringify(this.state)); } catch { /* ignorar */ } }

  // chamada todas as frames: conta o tempo dentro de cada zona (< 7 u, a rotunda inteira)
  update(dt, carDir, beacons) {
    let near = null;
    for (const b of beacons) if (carDir.angleTo(b.dir) * RADIUS < 7) near = b.zone;
    if (!near || near !== this.dwellZone) { this.dwellZone = near; this.dwell = 0; return; }
    this.dwell += dt;
    if (this.dwell > 0.8 && !this.state.visited[near.id]) this.stamp(near);
  }

  stamp(zone) {
    this.state.visited[zone.id] = today();
    this.save();
    this.render();
    // animação: carimbo grande e rodado → "bate" no tamanho final (keyframes no CSS)
    this.pop.innerHTML = `<img alt="" src="${stampImage(zone, this.state.visited[zone.id])}"><p>${zone.name} · carimbado</p>`;
    this.pop.classList.remove('show'); void this.pop.offsetWidth; this.pop.classList.add('show');
    this.btn.classList.remove('bump'); void this.btn.offsetWidth; this.btn.classList.add('bump');
    this.onStamp(zone);
    if (this.count === this.zones.length && !this.state.doneShown) {
      this.state.doneShown = true; this.save();
      setTimeout(() => { this.showDone(); this.onComplete(); }, 2200);
    }
  }

  render() {
    this.btn.textContent = `▤ passaporte ${this.count}/${this.zones.length}`;
    this.panel.querySelector('.count').textContent = `${this.count}/${this.zones.length} destinos`;
    this.panel.querySelector('.grid').innerHTML = this.zones.map((z) => {
      const d = this.state.visited[z.id];
      return d ? `<figure class="slot on"><img alt="carimbo ${z.name}" src="${stampImage(z, d)}"><figcaption>${z.name}</figcaption></figure>`
               : `<figure class="slot"><div class="empty">?</div><figcaption>${z.name}</figcaption></figure>`;
    }).join('');
  }

  showDone() {
    this.done.querySelector('.done-msg').textContent = `${this.count}/${this.zones.length} destinos carimbados. Obrigado pela viagem! Vamos falar?`;
    this.done.querySelector('.grid').innerHTML = this.zones.map((z) => `<img alt="" src="${stampImage(z, this.state.visited[z.id])}">`).join('');
    this.done.classList.remove('hidden');
  }

  toggle(force) {
    const open = force ?? this.panel.classList.contains('hidden');
    this.panel.classList.toggle('hidden', !open);
  }

  reset() {
    this.state = { visited: {}, doneShown: false };
    this.save(); this.render();
  }
}
