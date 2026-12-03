// ============================================================================
//  Som 100% procedural (Web Audio API) — nenhum ficheiro de áudio de terceiros.
//  Grafo:  fontes (osciladores, ruído) → filtros → ganhos → master → altifalantes.
//  Mudanças de parâmetros com setTargetAtTime(alvo, agora, τ): aproximação EXPONENCIAL ao alvo
//  com constante de tempo τ → sem "cliques" (saltos bruscos de amplitude soam a estalidos).
// ============================================================================
const STORE = 'fernando-os.muted';

export class SoundSystem {
  constructor() {
    this.ctx = null;
    try { this.muted = localStorage.getItem(STORE) === '1'; } catch { this.muted = false; }
    this.birdT = 0; this.cricketT = 0;
  }

  // O browser só deixa tocar som depois de um gesto do utilizador: chamar no 1.º keydown/click.
  init() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const c = this.ctx = new AC();
    this.master = c.createGain(); this.master.gain.value = this.muted ? 0 : 0.8; this.master.connect(c.destination);

    // ruído branco: 2 s de amostras aleatórias em [−1, 1], tocado em ciclo
    const buf = c.createBuffer(1, c.sampleRate * 2, c.sampleRate);
    const d = buf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    this.noiseBuf = buf;
    const noise = () => { const s = c.createBufferSource(); s.buffer = buf; s.loop = true; s.start(); return s; };

    // --- motor: serra + quadrado uma oitava abaixo → passa-baixo → ganho ---
    this.eng1 = c.createOscillator(); this.eng1.type = 'sawtooth';
    this.eng2 = c.createOscillator(); this.eng2.type = 'square';
    this.engF = c.createBiquadFilter(); this.engF.type = 'lowpass'; this.engF.Q.value = 4;
    this.engG = c.createGain(); this.engG.gain.value = 0;
    const g2 = c.createGain(); g2.gain.value = 0.5;
    this.eng1.connect(this.engF); this.eng2.connect(g2).connect(this.engF);
    this.engF.connect(this.engG).connect(this.master);
    this.eng1.start(); this.eng2.start();

    // --- vento: ruído → passa-banda largo ---
    this.windF = c.createBiquadFilter(); this.windF.type = 'bandpass'; this.windF.frequency.value = 450; this.windF.Q.value = 0.7;
    this.windG = c.createGain(); this.windG.gain.value = 0;
    noise().connect(this.windF).connect(this.windG).connect(this.master);
    // --- ondas: ruído → passa-baixo (som "abafado" de rebentação) ---
    this.waveF = c.createBiquadFilter(); this.waveF.type = 'lowpass'; this.waveF.frequency.value = 520;
    this.waveG = c.createGain(); this.waveG.gain.value = 0;
    noise().connect(this.waveF).connect(this.waveG).connect(this.master);

    // --- chiar da frigideira (Cozinha do Chef): ruído agudo (passa-alto 2.5 kHz) com "estalidos"
    //     = ganho a saltar aleatoriamente todas as frames (ver update) ---
    this.sizF = c.createBiquadFilter(); this.sizF.type = 'highpass'; this.sizF.frequency.value = 2500;
    this.sizG = c.createGain(); this.sizG.gain.value = 0;
    noise().connect(this.sizF).connect(this.sizG).connect(this.master);

    document.addEventListener('visibilitychange', () => { if (document.hidden) c.suspend(); else c.resume(); });
  }

  setMuted(m) {
    this.muted = m;
    try { localStorage.setItem(STORE, m ? '1' : '0'); } catch { /* ignorar */ }
    if (this.ctx) this.master.gain.setTargetAtTime(m ? 0 : 0.8, this.ctx.currentTime, 0.05);
  }

  // Chamada todas as frames. env = { speed, throttle, boost, biome, coast (0..1), t }
  update(dt, env) {
    const c = this.ctx; if (!c) return;
    const now = c.currentTime, v = Math.abs(env.speed), k = Math.min(v / 13, 1);
    // motor: frequência ∝ velocidade (o "ralenti" fica nos 38 Hz); o filtro abre com o acelerador
    const f = (38 + v * 6.5) * (env.boost ? 1.12 : 1);
    this.eng1.frequency.setTargetAtTime(f, now, 0.06);
    this.eng2.frequency.setTargetAtTime(f * 0.5, now, 0.06);
    this.engF.frequency.setTargetAtTime(300 + 700 * k + 500 * env.throttle, now, 0.08);
    this.engG.gain.setTargetAtTime(0.035 + 0.03 * k + 0.03 * env.throttle, now, 0.08);

    // vento: forte nos polos e no deserto; rajadas = seno lento sobre o nível
    const windLvl = { isle: 0.22, desert: 0.14 }[env.biome] ?? 0.04;
    this.windG.gain.setTargetAtTime(windLvl * (0.6 + 0.4 * Math.sin(env.t * 0.45)), now, 0.3);
    this.windF.frequency.setTargetAtTime(380 + 160 * Math.sin(env.t * 0.31), now, 0.3);
    // ondas: só perto da costa; "ondulação" = seno² (sempre ≥ 0) com período de ~8 s
    const swell = Math.sin(env.t * 0.78) ** 2;
    this.waveG.gain.setTargetAtTime(env.coast * (0.05 + 0.16 * swell), now, 0.25);

    // frigideira: nível ∝ proximidade da cozinha; o salto aleatório do ganho imita os estalidos do óleo
    const k2 = env.kitchen || 0;
    this.sizG.gain.setTargetAtTime(k2 * (0.025 + 0.05 * Math.random() ** 3), now, 0.02);

    // grilos (planície, à noite) e pássaros (floresta, ilhas tropicais): eventos agendados
    this.cricketT -= dt; this.birdT -= dt;
    if (env.biome === 'plains' && this.cricketT <= 0) { this._cricket(); this.cricketT = 0.7 + Math.random() * 0.9; }
    if ((env.biome === 'forest' || env.biome === 'tropic') && this.birdT <= 0) { this._bird(); this.birdT = 0.6 + Math.random() * 2.2; }
  }

  // --- efeitos curtos -------------------------------------------------------
  _env(node, peak, attack, decay) {      // envelope: sobe em 'attack' s, desce exponencialmente
    const t = this.ctx.currentTime, g = this.ctx.createGain();
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(peak, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
    node.connect(g).connect(this.master);
    return t;
  }
  _noiseShot(filterType, freq, peak, decay, sweepTo) {
    const c = this.ctx, s = c.createBufferSource(); s.buffer = this.noiseBuf;
    const f = c.createBiquadFilter(); f.type = filterType; f.frequency.value = freq; f.Q.value = 1.2;
    s.connect(f);
    const t = this._env(f, peak, 0.01, decay);
    if (sweepTo) f.frequency.exponentialRampToValueAtTime(sweepTo, t + decay);
    s.start(t); s.stop(t + decay + 0.1);
  }
  _tone(type, f0, f1, peak, decay) {
    const c = this.ctx, o = c.createOscillator(); o.type = type;
    const t = this._env(o, peak, 0.005, decay);
    o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + decay);
    o.start(t); o.stop(t + decay + 0.05);
  }
  _cricket() {      // 3 pulsos agudos (~4.6 kHz)
    for (let i = 0; i < 3; i++) setTimeout(() => this.ctx && this._tone('sine', 4600, 4400, 0.012, 0.035), i * 55);
  }
  _bird() {         // chilreio: varrimento rápido para cima, às vezes duplo
    const f = 2200 + Math.random() * 1500;
    this._tone('sine', f, f * 1.6, 0.03, 0.12);
    if (Math.random() < 0.5) setTimeout(() => this.ctx && this._tone('sine', f * 1.1, f * 1.8, 0.025, 0.1), 140);
  }

  bump(intensity) {         // choque: ruído grave + "thump" que desce de 90 para 40 Hz
    if (!this.ctx) return;
    const a = Math.min(intensity / 12, 1);
    this._noiseShot('lowpass', 380, 0.25 * a + 0.05, 0.25);
    this._tone('sine', 90, 40, 0.35 * a + 0.05, 0.3);
  }
  whoosh(arrive = false) {  // portal: ruído num passa-banda que varre de 200 para 3000 Hz (ou ao contrário)
    if (!this.ctx) return;
    this._noiseShot('bandpass', arrive ? 3000 : 200, 0.35, 0.9, arrive ? 200 : 3000);
    this._tone('sine', arrive ? 120 : 300, arrive ? 300 : 70, 0.12, 0.9);
  }
  start() {                 // arranque do "Fernando OS": acorde curto ascendente (3 notas)
    if (!this.ctx) return;
    [261.6, 329.6, 392.0].forEach((f, i) => setTimeout(() => this.ctx && this._tone('triangle', f, f * 1.002, 0.12, 0.5), i * 110));
  }
  stamp() {                 // carimbo: "thunk" grave + estalido curto
    if (!this.ctx) return;
    this._tone('sine', 170, 55, 0.5, 0.22);
    this._noiseShot('highpass', 2500, 0.12, 0.05);
  }
}
