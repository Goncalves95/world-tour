import * as THREE from 'three';
import { injectPlanetLight } from './planet.js';
import { t } from './i18n.js';

// ============================================================================
//  Monumentos: um por projeto, na ilha da rotunda (raio ~2.3 u). Tudo procedural
//  (primitivas do three, Lathe e Extrude) — sem modelos nem logótipos de terceiros.
//  Cada construtor devolve { group, update(t, near) }; near ∈ [0,1] = quão perto está o carro.
// ============================================================================

// Material "do mundo": recebe a mesma luz do planeta (hemisférica radial + rim), facetado.
const lit = (color, o = {}) => injectPlanetLight(new THREE.MeshStandardMaterial({ color, roughness: 0.7, flatShading: true, ...o }));
// Material que brilha sozinho (não depende da luz: néon, ecrãs, laser).
const glow = (color, o = {}) => new THREE.MeshBasicMaterial({ color, ...o });
const mesh = (geo, mat, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); return m; };
const ORANGE = 0xff4500;

// Texto desenhado num canvas 2D → textura (fonte do sistema, sem ficheiros de fontes de terceiros).
function labelTexture(text, { w = 256, h = 64, bg = '#5a4330', fg = '#f1e6d2' } = {}) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const x = c.getContext('2d');
  x.fillStyle = bg; x.fillRect(0, 0, w, h);
  x.fillStyle = fg; x.font = `bold ${Math.floor(h * 0.55)}px ui-monospace, Consolas, monospace`;
  x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(text, w / 2, h / 2 + 2);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}

// "</>" feito de barras (para néons): < = 2 barras inclinadas, / = 1, > = 2.
function codeGlyph(mat, s = 1) {
  const g = new THREE.Group();
  const bar = (len, x, y, rot) => { const m = mesh(new THREE.BoxGeometry(0.06 * s, len * s, 0.04 * s), mat, x * s, y * s, 0); m.rotation.z = rot; g.add(m); };
  bar(0.32, -0.42, 0.1, -0.9); bar(0.32, -0.42, -0.1, 0.9);   // <
  bar(0.62, 0, 0, -0.35);                                        // /
  bar(0.32, 0.42, 0.1, 0.9); bar(0.32, 0.42, -0.1, -0.9);      // >
  return g;
}

// ---------------------------------------------------------------------------
// InkFlow CRM — gota de tinta gigante a flutuar, gotas a pingar para um tinteiro, máquina de tatuar
// ---------------------------------------------------------------------------
function inkflow() {
  const g = new THREE.Group();
  // Gota por revolução (LatheGeometry) de um perfil em lágrima: x = sin t · sin(t/2), y = cos t,
  // t ∈ [0, π]. Perto de t = 0 o fator sin(t/2) → 0 afina o topo em bico; em baixo fica redonda.
  const prof = [];
  for (let i = 0; i <= 16; i++) { const t = (i / 16) * Math.PI; prof.push(new THREE.Vector2(Math.sin(t) * Math.sin(t / 2) * 1.0, Math.cos(t) * 1.25)); }
  const ink = lit(0x2a1440, { roughness: 0.15, metalness: 0.4, emissive: 0x2a0a3a, emissiveIntensity: 0.6 });
  const drop = mesh(new THREE.LatheGeometry(prof, 14), ink, 0, 3.2, 0);
  g.add(drop);
  // tinteiro: frasco baixo com tinta à superfície
  const jar = mesh(new THREE.CylinderGeometry(0.75, 0.85, 0.7, 10), lit(0x3b3b44, { roughness: 0.3 }), 0, 0.35, 0);
  const inkTop = mesh(new THREE.CylinderGeometry(0.68, 0.68, 0.05, 10), ink, 0, 0.68, 0);
  g.add(jar, inkTop);
  // 3 gotas pequenas a cair em ciclo (desfasadas)
  const drips = [0, 1, 2].map(() => { const d = mesh(new THREE.SphereGeometry(0.1, 6, 5), ink); g.add(d); return d; });
  // máquina de tatuar estilizada, encostada ao tinteiro: corpo, pega, bobinas e agulha
  const mach = new THREE.Group();
  const steel = lit(0x9a9aa6, { metalness: 0.6, roughness: 0.3 });
  mach.add(mesh(new THREE.CylinderGeometry(0.12, 0.12, 1.1, 8), lit(0x1c1c22), 0, 0, 0));           // pega
  mach.add(mesh(new THREE.BoxGeometry(0.42, 0.3, 0.28), steel, 0, 0.62, 0));                         // corpo
  mach.add(mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.32, 8), lit(0xff4500, { emissive: 0x551800 }), -0.11, 0.8, 0)); // bobinas
  mach.add(mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.32, 8), lit(0xff4500, { emissive: 0x551800 }), 0.11, 0.8, 0));
  mach.add(mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.5, 4), steel, 0, -0.78, 0));             // agulha
  mach.position.set(1.25, 0.95, 0.2); mach.rotation.z = 0.5;
  g.add(mach);
  return {
    group: g,
    update(t) {
      drop.rotation.y = t * 0.6;
      drop.position.y = 3.2 + Math.sin(t * 1.4) * 0.15;
      // queda com aceleração constante: y = y0 − ½·g·τ², τ = fase do ciclo
      drips.forEach((d, i) => {
        const tau = ((t * 0.9 + i / 3) % 1);
        d.position.set(0, 1.9 - 1.25 * tau * tau, 0);
        d.scale.setScalar(tau < 0.95 ? 1 : 0.001);
      });
    },
  };
}

// ---------------------------------------------------------------------------
// Lumen Finance — gráfico de barras luminoso que sobe e desce "ao vivo", com linha de tendência
// ---------------------------------------------------------------------------
function lumen() {
  const g = new THREE.Group();
  const base = mesh(new THREE.BoxGeometry(3.4, 0.2, 0.8), lit(0x2b2b31), 0, 0.1, 0);
  g.add(base);
  const chart = new THREE.Group(); g.add(chart);
  const bars = [];
  const N = 7;
  for (let i = 0; i < N; i++) {
    // caixa com a base em y=0 → escalar em y faz a barra "crescer" a partir do chão
    const b = mesh(new THREE.BoxGeometry(0.34, 1, 0.34).translate(0, 0.5, 0),
      glow(new THREE.Color().lerpColors(new THREE.Color(0xffc46b), new THREE.Color(ORANGE), i / (N - 1))), (i - (N - 1) / 2) * 0.46, 0.2, 0);
    chart.add(b); bars.push(b);
  }
  // linha de tendência pelos topos (atualizada todas as frames)
  const lineGeo = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(N * 3), 3));
  const line = new THREE.Line(lineGeo, new THREE.LineBasicMaterial({ color: 0xffffff }));
  chart.add(line);
  return {
    group: g,
    update(t) {
      g.rotation.y = t * 0.2;   // roda devagar: lê-se de qualquer lado da rotunda
      const p = lineGeo.attributes.position;
      bars.forEach((b, i) => {
        // tendência a subir + oscilação "de mercado" (duas frequências → menos periódico)
        const h = 0.5 + i * 0.28 + 0.35 * Math.sin(t * 1.3 + i * 0.9) + 0.15 * Math.sin(t * 3.1 + i * 2.3);
        b.scale.y = Math.max(0.15, h);
        p.setXYZ(i, b.position.x, 0.2 + b.scale.y + 0.12, 0);
      });
      p.needsUpdate = true;
    },
  };
}

// ---------------------------------------------------------------------------
// Elite InsurTech — fatura gigante, laser a varrê-la (OCR) e visto verde quando o carro chega
// ---------------------------------------------------------------------------
function elite() {
  const g = new THREE.Group();
  const doc = new THREE.Group(); g.add(doc);
  const W = 1.9, H = 2.6, Y0 = 0.5;
  doc.add(mesh(new THREE.BoxGeometry(0.15, Y0, 0.15), lit(0x55555e), -0.6, Y0 / 2, 0));
  doc.add(mesh(new THREE.BoxGeometry(0.15, Y0, 0.15), lit(0x55555e), 0.6, Y0 / 2, 0));
  doc.add(mesh(new THREE.BoxGeometry(W, H, 0.08), lit(0xe9e6dc, { roughness: 0.9 }), 0, Y0 + H / 2, 0));
  // "texto": barras escuras nas duas faces (cabeçalho, linhas, total)
  const ink = lit(0x3a3a44);
  for (const z of [0.045, -0.045]) {
    doc.add(mesh(new THREE.BoxGeometry(0.9, 0.18, 0.01), lit(0x2f6fb0), -0.35, Y0 + H - 0.3, z));
    for (let k = 0; k < 7; k++) doc.add(mesh(new THREE.BoxGeometry(k % 3 === 2 ? 0.9 : 1.4, 0.07, 0.01), ink, k % 3 === 2 ? -0.25 : 0, Y0 + H - 0.75 - k * 0.22, z));
    doc.add(mesh(new THREE.BoxGeometry(0.6, 0.14, 0.01), ink, 0.45, Y0 + 0.3, z));
  }
  // laser do OCR: barra fina emissiva + halo aditivo
  const laser = new THREE.Group();
  laser.add(mesh(new THREE.BoxGeometry(W + 0.2, 0.03, 0.2), glow(0xff3b3b)));
  laser.add(mesh(new THREE.PlaneGeometry(W + 0.4, 0.35), glow(0xff3b3b, { transparent: true, opacity: 0.25, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, depthWrite: false })));
  laser.children[1].rotation.x = Math.PI / 2;
  doc.add(laser);
  // visto (✓): dois braços; aparece com "pop" quando o carro está perto
  const check = new THREE.Group();
  const green = glow(0x3ddc84);
  const a = mesh(new THREE.BoxGeometry(0.16, 0.55, 0.16), green, -0.22, -0.05, 0); a.rotation.z = 0.8;
  const b = mesh(new THREE.BoxGeometry(0.16, 1.1, 0.16), green, 0.2, 0.15, 0); b.rotation.z = -0.6;
  check.add(a, b); check.position.set(0, Y0 + H + 0.9, 0);
  doc.add(check);
  let pop = 0;
  return {
    group: g,
    update(t, near, dt) {
      doc.rotation.y = Math.sin(t * 0.35) * 0.9;        // vai virando a fatura para os dois lados
      laser.position.y = Y0 + 0.1 + (0.5 + 0.5 * Math.sin(t * 1.6)) * (H - 0.2);
      // "decisão": o visto cresce quando o carro chega; easeOutBack para um pequeno ressalto
      pop += ((near > 0.5 ? 1 : 0) - pop) * (1 - Math.exp(-6 * dt));
      const k = pop, c = 1.7, e = 1 + (c + 1) * (k - 1) ** 3 + c * (k - 1) ** 2;
      check.scale.setScalar(Math.max(0.001, e));
      check.rotation.y = t * 1.2;
    },
  };
}

// ---------------------------------------------------------------------------
// Zürich Energy Forecast — 3 turbinas eólicas e a curva de previsão a desenhar-se no ar
// ---------------------------------------------------------------------------
function energy() {
  const g = new THREE.Group();
  const white = lit(0xdfe3ea, { roughness: 0.5 });
  const rotors = [];
  [[0, 1.4, 3.6], [2.1, 1.2, 3.0], [4.2, 1.35, 3.3]].forEach(([ang, r, h], i) => {
    const t = new THREE.Group();
    t.position.set(Math.cos(ang) * r, 0, Math.sin(ang) * r);
    t.add(mesh(new THREE.CylinderGeometry(0.06, 0.12, h, 7).translate(0, h / 2, 0), white));
    t.add(mesh(new THREE.BoxGeometry(0.22, 0.2, 0.45), white, 0, h, 0));
    const rotor = new THREE.Group(); rotor.position.set(0, h, 0.26);
    rotor.add(mesh(new THREE.SphereGeometry(0.1, 6, 5), white));
    for (let k = 0; k < 3; k++) {
      const blade = mesh(new THREE.BoxGeometry(0.1, 1.3, 0.03).translate(0, 0.7, 0), white);
      blade.rotation.z = (k * Math.PI * 2) / 3;
      rotor.add(blade);
    }
    rotor.userData.speed = 1.6 + i * 0.35;
    t.add(rotor);
    t.rotation.y = -ang + Math.PI / 2;    // rotor virado para fora
    g.add(t); rotors.push(rotor);
  });
  // curva de previsão: tubo ao longo de pontos "dia a dia"; drawRange cresce → desenha-se no ar
  const pts = [];
  for (let i = 0; i <= 12; i++) {
    const x = -1.8 + i * 0.3;
    pts.push(new THREE.Vector3(x, 4.6 + 0.45 * Math.sin(i * 0.9) + 0.2 * Math.sin(i * 2.1), 0));
  }
  const TUB = 60, RAD = 6;
  const curve = mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), TUB, 0.05, RAD), glow(ORANGE));
  g.add(curve);
  const total = curve.geometry.index.count;
  return {
    group: g,
    update(t) {
      for (const r of rotors) r.rotation.z = t * r.userData.speed;
      // o TubeGeometry indexa os triângulos por segmento ao longo do caminho, por isso desenhar
      // só os primeiros k·(RAD·6) índices mostra o tubo até à fração k/TUB do comprimento
      const ph = (t % 6) / 4.5;                         // 0→1 em 4.5 s, depois 1.5 s parado
      const segs = Math.floor(Math.min(ph, 1) * TUB);
      curve.geometry.setDrawRange(0, Math.min(total, segs * RAD * 6));
      curve.rotation.y = 0.3;
    },
  };
}

// ---------------------------------------------------------------------------
// OnlyDevs — banca de loja, t-shirt gigante num cabide a rodar com "</>" em néon, caixas de envio
// ---------------------------------------------------------------------------
function onlydevs() {
  const g = new THREE.Group();
  // banca: balcão, 4 postes e toldo às riscas
  g.add(mesh(new THREE.BoxGeometry(2.2, 0.8, 0.8), lit(0x6b4a30), 0, 0.4, -0.6));
  for (const [x, z] of [[-1.05, -0.95], [1.05, -0.95], [-1.05, 0.2], [1.05, 0.2]]) g.add(mesh(new THREE.BoxGeometry(0.08, 1.9, 0.08), lit(0x4a3423), x, 0.95, z));
  for (let k = 0; k < 6; k++) {
    const s = mesh(new THREE.BoxGeometry(0.37, 0.05, 1.35), lit(k % 2 ? 0xf1e6d2 : ORANGE), -0.925 + k * 0.37, 1.95, -0.38);
    s.rotation.x = 0.18; g.add(s);
  }
  // caixas de envio empilhadas
  const card = lit(0xb08a5a);
  g.add(mesh(new THREE.BoxGeometry(0.6, 0.5, 0.6), card, 1.55, 0.25, 0.9), mesh(new THREE.BoxGeometry(0.5, 0.42, 0.5), card, 1.6, 0.71, 0.85),
        mesh(new THREE.BoxGeometry(0.55, 0.45, 0.55), card, -1.6, 0.23, 1.0));
  // t-shirt: silhueta 2D (Shape) extrudida
  const s = new THREE.Shape();
  s.moveTo(-0.5, -0.9); s.lineTo(0.5, -0.9); s.lineTo(0.5, 0.35); s.lineTo(0.85, 0.15); s.lineTo(1.05, 0.55);
  s.lineTo(0.55, 0.9); s.lineTo(0.2, 0.9); s.quadraticCurveTo(0, 0.72, -0.2, 0.9); s.lineTo(-0.55, 0.9);
  s.lineTo(-1.05, 0.55); s.lineTo(-0.85, 0.15); s.lineTo(-0.5, 0.35); s.closePath();
  const tee = new THREE.Group();
  tee.add(mesh(new THREE.ExtrudeGeometry(s, { depth: 0.12, bevelEnabled: false }).translate(0, 0, -0.06), lit(0x1d1d24, { roughness: 0.9 })));
  const neon = glow(ORANGE);
  const front = codeGlyph(neon, 0.9); front.position.set(0, 0.1, 0.07); tee.add(front);
  const back = codeGlyph(neon, 0.9); back.position.set(0, 0.1, -0.07); back.rotation.y = Math.PI; tee.add(back);
  // cabide: barra e gancho
  tee.add(mesh(new THREE.BoxGeometry(1.5, 0.05, 0.05), lit(0x9a9aa6, { metalness: 0.5 }), 0, 0.88, 0));
  const hook = mesh(new THREE.TorusGeometry(0.14, 0.025, 6, 12, Math.PI * 1.5), lit(0x9a9aa6, { metalness: 0.5 }), 0, 1.08, 0);
  tee.add(hook);
  tee.scale.setScalar(1.2);
  g.add(tee);
  return {
    group: g,
    update(t) { tee.rotation.y = t * 0.8; tee.position.y = 3.3 + Math.sin(t * 1.2) * 0.12; },
  };
}

// ---------------------------------------------------------------------------
// Destino por visitar — balão de ar quente preso por cordas + placa de direções
// ---------------------------------------------------------------------------
function future() {
  const g = new THREE.Group();
  // envelope por revolução de um perfil; riscas: cor por face consoante o "gomo" (ângulo da face)
  const prof = [[0.25, 0], [0.45, 0.3], [0.9, 0.8], [1.25, 1.4], [1.3, 1.8], [1.15, 2.2], [0.8, 2.5], [0.35, 2.68], [0, 2.72]].map(([x, y]) => new THREE.Vector2(x, y));
  const SEG = 12;
  const env = new THREE.LatheGeometry(prof, SEG).toNonIndexed();
  const pos = env.attributes.position, cols = new Float32Array(pos.count * 3);
  const cA = new THREE.Color(ORANGE), cB = new THREE.Color(0xf1e6d2), v = new THREE.Vector3();
  for (let f = 0; f < pos.count; f += 3) {
    v.set(0, 0, 0); for (let k = 0; k < 3; k++) v.add(new THREE.Vector3().fromBufferAttribute(pos, f + k));
    const gomo = Math.floor(((Math.atan2(v.z, v.x) + Math.PI) / (Math.PI * 2)) * SEG) % 2;
    const c = gomo ? cA : cB;
    for (let k = 0; k < 3; k++) cols.set([c.r, c.g, c.b], (f + k) * 3);
  }
  env.setAttribute('color', new THREE.BufferAttribute(cols, 3));
  const balloon = new THREE.Group();
  balloon.add(mesh(env, lit(0xffffff, { vertexColors: true, roughness: 0.6, side: THREE.DoubleSide })));
  balloon.add(mesh(new THREE.BoxGeometry(0.5, 0.42, 0.5), lit(0x7a5a38), 0, -0.75, 0));         // cesto
  for (const [x, z] of [[-0.22, -0.22], [0.22, -0.22], [-0.22, 0.22], [0.22, 0.22]]) {           // cordas cesto→envelope
    const r = mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.6, 3), lit(0xbfa27a), x * 0.8, -0.27, z * 0.8);
    balloon.add(r);
  }
  g.add(balloon);
  // cordas de amarração: do cesto a 3 estacas no chão (atualizadas porque o balão sobe e desce)
  const pegs = [0, 2.1, 4.2].map((a) => new THREE.Vector3(Math.cos(a) * 1.9, 0.05, Math.sin(a) * 1.9));
  const tether = new THREE.LineSegments(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(6 * 3), 3)),
    new THREE.LineBasicMaterial({ color: 0xbfa27a }));
  g.add(tether);
  // placa de direções: poste + 3 tábuas com texto (em canvas), cada uma a apontar para um lado
  const sign = new THREE.Group(); sign.position.set(-1.2, 0, 0.9);
  sign.add(mesh(new THREE.CylinderGeometry(0.06, 0.07, 2.0, 6).translate(0, 1.0, 0), lit(0x5a4330)));
  [[t('future.master'), 1.75, 0.4], [t('future.brazil'), 1.45, -0.9], ['?', 1.15, 2.2]].forEach(([txt, y, yaw]) => {
    const tex = labelTexture(txt);
    const m = new THREE.MeshStandardMaterial({ map: tex, emissiveMap: tex, emissive: 0xffffff, emissiveIntensity: 0.35, roughness: 0.8 });
    const board = mesh(new THREE.BoxGeometry(1.0, 0.25, 0.05), m, 0.45, y, 0);
    const arm = new THREE.Group(); arm.add(board); arm.rotation.y = yaw; sign.add(arm);
  });
  g.add(sign);
  return {
    group: g,
    update(t) {
      balloon.position.set(Math.sin(t * 0.3) * 0.15, 3.0 + Math.sin(t * 0.7) * 0.3, 0);
      balloon.rotation.y = t * 0.1;
      const p = tether.geometry.attributes.position;
      const basket = new THREE.Vector3(balloon.position.x, balloon.position.y - 0.95, balloon.position.z);
      pegs.forEach((q, i) => { p.setXYZ(i * 2, basket.x, basket.y, basket.z); p.setXYZ(i * 2 + 1, q.x, q.y, q.z); });
      p.needsUpdate = true;
    },
  };
}

// ---------------------------------------------------------------------------
// Farol dos Contactos — farol às riscas com dois fachos a rodar + 3 painéis (GitHub, Instagram, YouTube)
// Os painéis usam SÍMBOLOS GENÉRICOS desenhados em canvas (</>, câmara, ▶) nas cores de cada rede,
// não os logótipos oficiais (regra de autoria: nada de marcas de terceiros como asset).
// ---------------------------------------------------------------------------
function socialTexture(kind, label, handle) {
  const c = document.createElement('canvas'); c.width = 256; c.height = 320;
  const x = c.getContext('2d');
  const bg = { github: '#24292f', instagram: '#c13584', youtube: '#cc1f1f' }[kind];
  x.fillStyle = '#111114'; x.fillRect(0, 0, 256, 320);
  x.fillStyle = bg; x.beginPath(); x.roundRect(14, 14, 228, 228, 28); x.fill();
  x.strokeStyle = '#ffffff'; x.fillStyle = '#ffffff'; x.lineWidth = 12; x.lineCap = 'round'; x.lineJoin = 'round';
  if (kind === 'github') {                       // </>
    x.beginPath(); x.moveTo(92, 80); x.lineTo(52, 128); x.lineTo(92, 176); x.stroke();
    x.beginPath(); x.moveTo(164, 80); x.lineTo(204, 128); x.lineTo(164, 176); x.stroke();
    x.beginPath(); x.moveTo(142, 70); x.lineTo(114, 186); x.stroke();
  } else if (kind === 'instagram') {             // câmara fotográfica clássica: corpo, lente, flash
    x.beginPath(); x.roundRect(48, 88, 160, 104, 14); x.stroke();
    x.beginPath(); x.roundRect(82, 66, 52, 24, 6); x.stroke();
    x.beginPath(); x.arc(128, 140, 32, 0, Math.PI * 2); x.stroke();
    x.beginPath(); x.arc(184, 108, 6, 0, Math.PI * 2); x.fill();
  } else {                                       // ▶ dentro de um círculo
    x.beginPath(); x.arc(128, 128, 72, 0, Math.PI * 2); x.stroke();
    x.beginPath(); x.moveTo(110, 92); x.lineTo(166, 128); x.lineTo(110, 164); x.closePath(); x.fill();
  }
  x.fillStyle = '#e4e4e7'; x.textAlign = 'center';
  x.font = 'bold 30px ui-monospace, Consolas, monospace'; x.fillText(label, 128, 276);
  x.fillStyle = '#ff4500'; x.font = '20px ui-monospace, Consolas, monospace'; x.fillText(handle, 128, 304);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}

function contacts() {
  const g = new THREE.Group();
  // torre: tronco de cone com riscas horizontais (cor por vértice consoante a altura)
  const H = 4.2;
  const towerGeo = new THREE.CylinderGeometry(0.4, 0.6, H, 12, 12).translate(0, H / 2, 0).toNonIndexed();
  const tp = towerGeo.attributes.position, tc = new Float32Array(tp.count * 3);
  const cA = new THREE.Color(ORANGE), cB = new THREE.Color(0xf1e6d2);
  for (let f = 0; f < tp.count; f += 3) {
    const y = (tp.getY(f) + tp.getY(f + 1) + tp.getY(f + 2)) / 3;     // altura do centro da face
    const c = Math.floor(y / (H / 6)) % 2 ? cA : cB;                     // 6 riscas
    for (let k = 0; k < 3; k++) tc.set([c.r, c.g, c.b], (f + k) * 3);
  }
  towerGeo.setAttribute('color', new THREE.BufferAttribute(tc, 3));
  g.add(mesh(towerGeo, lit(0xffffff, { vertexColors: true, roughness: 0.6 })));
  // varanda, lanterna (vidro aceso), cúpula
  g.add(mesh(new THREE.CylinderGeometry(0.62, 0.62, 0.1, 14), lit(0x2b2b31), 0, H + 0.05, 0));
  g.add(mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.6, 10), glow(0xffe7a3), 0, H + 0.4, 0));
  g.add(mesh(new THREE.ConeGeometry(0.46, 0.5, 10), lit(0x2b2b31), 0, H + 0.95, 0));
  // dois fachos opostos: cones longos com o bico na lanterna; alfa desvanece ao longo do comprimento
  const L = 22;
  const beamMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    vertexShader: /* glsl */ `
      varying float vT; varying vec3 vW;
      void main() {
        vT = uv.y;
        vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz;
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    // uv.y do ConeGeometry: 1 no bico (lanterna) → 0 na base (ponta do facho)
    // (as diretivas #include têm de estar numa linha própria: são do pré-processador do GLSL)
    fragmentShader: /* glsl */ `
      varying float vT; varying vec3 vW;
      void main() {
        // desvanece ao longo do facho e PERTO DA CÂMARA (quando o facho passa pela câmara,
        // ofuscava o ecrã inteiro — v2.0a)
        float a = pow(vT, 1.6) * 0.28 * smoothstep(4.0, 14.0, distance(cameraPosition, vW));
        gl_FragColor = vec4(vec3(1.0, 0.86, 0.55) * a, 1.0);
        #include <colorspace_fragment>
      }`,
  });
  // translate(0, −L/2): bico na origem, base em y = −L; rotateZ(π/2): (x, y) → (−y, x), aponta para +x
  const beamGeo = new THREE.ConeGeometry(1.6, L, 16, 1, true).translate(0, -L / 2, 0).rotateZ(Math.PI / 2);
  const beams = new THREE.Group(); beams.position.y = H + 0.4;
  const b1 = mesh(beamGeo, beamMat); const b2 = mesh(beamGeo, beamMat); b2.rotation.y = Math.PI;
  beams.add(b1, b2); g.add(beams);
  // painéis das redes, à volta da base, virados para fora
  [['github', 'GitHub', 'Goncalves95'], ['instagram', 'Instagram', '@iamfernandodev'], ['youtube', 'YouTube', '@iamfernandodev']]
    .forEach(([kind, label, handle], i) => {
      const a = (i / 3) * Math.PI * 2 + Math.PI / 6;
      const p = new THREE.Group();
      p.position.set(Math.cos(a) * 1.45, 0, Math.sin(a) * 1.45);
      p.rotation.y = -a + Math.PI / 2;                                     // face (+z local) para fora
      p.add(mesh(new THREE.BoxGeometry(0.08, 0.9, 0.08), lit(0x3a3a40), 0, 0.45, -0.03));
      const tex = socialTexture(kind, label, handle);
      const m = new THREE.MeshStandardMaterial({ map: tex, emissiveMap: tex, emissive: 0xffffff, emissiveIntensity: 0.6, roughness: 0.7 });
      p.add(mesh(new THREE.BoxGeometry(0.8, 1.0, 0.05), m, 0, 1.4, 0));
      g.add(p);
    });
  return {
    group: g,
    update(t) { beams.rotation.y = t * 0.8; },       // ~7.9 s por volta
  };
}

// ---------------------------------------------------------------------------
// Cozinha do Chef — tacho gigante ao lume, vapor, chapéu de chef a flutuar, e as TECNOLOGIAS como
// ingredientes: cubos com o nome que descem em espiral e caem no tacho (e voltam a aparecer em cima).
// ---------------------------------------------------------------------------
function ingredientTexture(text) {
  const c = document.createElement('canvas'); c.width = 256; c.height = 128;
  const x = c.getContext('2d');
  x.fillStyle = '#f1e6d2'; x.fillRect(0, 0, 256, 128);
  x.strokeStyle = '#6b4a30'; x.lineWidth = 8; x.strokeRect(4, 4, 248, 120);
  x.fillStyle = '#2b2b31'; x.textAlign = 'center'; x.textBaseline = 'middle';
  x.font = `bold ${text.length > 9 ? 30 : 38}px ui-monospace, Consolas, monospace`; x.fillText(text, 128, 66);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}

function kitchen(zone) {
  const g = new THREE.Group();
  // fogão: bloco com uma boca (anel) e chama — cones emissivos que tremeluzem
  g.add(mesh(new THREE.BoxGeometry(1.9, 0.9, 1.9), lit(0x2b2b31, { roughness: 0.4, metalness: 0.4 }), 0, 0.45, 0));
  g.add(mesh(new THREE.TorusGeometry(0.6, 0.06, 6, 20).rotateX(Math.PI / 2), lit(0x55555e, { metalness: 0.6 }), 0, 0.92, 0));
  const flames = [];
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * Math.PI * 2;
    const f = mesh(new THREE.ConeGeometry(0.09, 0.32, 5).translate(0, 0.16, 0), glow(k % 2 ? 0xff7a1a : 0x4aa8ff), Math.cos(a) * 0.6, 0.9, Math.sin(a) * 0.6);
    g.add(f); flames.push(f);
  }
  // tacho por revolução: perfil (raio, altura) com rebordo; dentro, a "sopa" (disco emissivo laranja)
  const potProf = [[0, 0], [0.75, 0], [0.85, 0.08], [0.85, 0.95], [0.95, 1.0], [0.9, 1.05]].map(([x, y]) => new THREE.Vector2(x, y));
  g.add(mesh(new THREE.LatheGeometry(potProf, 20), lit(0x9a9aa6, { metalness: 0.75, roughness: 0.3, side: THREE.DoubleSide }), 0, 1.0, 0));
  for (const sx of [-1, 1]) g.add(mesh(new THREE.BoxGeometry(0.35, 0.08, 0.12), lit(0x2b2b31), sx * 1.05, 1.85, 0));   // pegas
  g.add(mesh(new THREE.CylinderGeometry(0.8, 0.8, 0.04, 20), glow(0xd9681e), 0, 1.85, 0));
  // vapor: Points com shader — cada partícula sobe (h = mod(h0 + v·t, H)), afasta-se do eixo e desvanece
  const N = 60, seed = new Float32Array(N * 3);
  for (let i = 0; i < N; i++) seed.set([Math.random() * Math.PI * 2, Math.random(), Math.random()], i * 3);
  const steamGeo = new THREE.BufferGeometry();
  steamGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 3), 3));
  steamGeo.setAttribute('aSeed', new THREE.BufferAttribute(seed, 3));
  const steamMat = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 } }, transparent: true, depthWrite: false,
    vertexShader: /* glsl */ `
      attribute vec3 aSeed; uniform float uTime; varying float vA;
      void main() {
        float h = mod(aSeed.y * 2.4 + uTime * 0.7, 2.4);               // sobe e recomeça
        float r = 0.15 + h * 0.35 + aSeed.z * 0.2;                     // abre ao subir
        vec3 p = vec3(cos(aSeed.x + h) * r, 1.9 + h, sin(aSeed.x + h) * r);
        vA = 1.0 - h / 2.4;                                            // desvanece no topo
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_PointSize = (40.0 + h * 50.0) / -mv.z;
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */ `
      varying float vA;
      void main() {
        float r = length(gl_PointCoord - 0.5); if (r > 0.5) discard;
        gl_FragColor = vec4(vec3(0.92), vA * 0.35 * (1.0 - smoothstep(0.1, 0.5, r)));
        #include <colorspace_fragment>
      }`,
  });
  const steam = new THREE.Points(steamGeo, steamMat); steam.frustumCulled = false; g.add(steam);
  // chapéu de chef (toque): banda cilíndrica + "nuvem" de esferas em cima; flutua e roda
  const hat = new THREE.Group();
  const white = lit(0xf4f4f0, { roughness: 0.9 });
  hat.add(mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.5, 16), white, 0, 0, 0));
  for (const [x, y, z, r] of [[0, 0.45, 0, 0.42], [0.3, 0.38, 0.1, 0.3], [-0.3, 0.38, -0.1, 0.3], [0.1, 0.38, -0.3, 0.3], [-0.1, 0.38, 0.3, 0.3]])
    hat.add(mesh(new THREE.SphereGeometry(r, 10, 8), white, x, y, z));
  g.add(hat);
  // ingredientes: as tecnologias da receita (até 10), cada uma num cubo com o nome
  const items = (zone?.recipe?.groups || []).flatMap((gr) => gr.items).slice(0, 10);
  const ingr = items.map((name, i) => {
    const tex = ingredientTexture(name);
    const m = mesh(new THREE.BoxGeometry(0.62, 0.31, 0.31), new THREE.MeshBasicMaterial({ map: tex }));
    m.userData.phase = i / items.length;
    g.add(m); return m;
  });
  return {
    group: g,
    update(t) {
      steamMat.uniforms.uTime.value = t;
      flames.forEach((f, k) => { f.scale.y = 0.8 + 0.4 * Math.abs(Math.sin(t * 9 + k * 1.7)); });
      hat.position.set(0, 4.3 + Math.sin(t * 1.1) * 0.15, 0); hat.rotation.y = t * 0.5;
      // espiral descendente: ângulo e altura em função da fase τ ∈ [0,1); em τ ≈ 1 entra no tacho
      ingr.forEach((m) => {
        const tau = (t * 0.12 + m.userData.phase) % 1;
        const a = tau * Math.PI * 4, r = 1.6 * (1 - tau) + 0.2;
        m.position.set(Math.cos(a) * r, 1.95 + 1.8 * (1 - tau * tau), Math.sin(a) * r);
        m.rotation.set(t * 0.7, -a, 0);
        m.scale.setScalar(tau > 0.93 ? (1 - tau) / 0.07 : 1);   // encolhe ao cair na sopa
      });
    },
  };
}

const BUILDERS = { inkflow, lumen, elite, energy, onlydevs, future, contacts, kitchen };

// ---------------------------------------------------------------------------
// Letreiro em néon de terminal (canvas): "fernando@os ~/world-tour" e um cursor a piscar (usado na garagem do Início).
// ---------------------------------------------------------------------------
function terminalSign(cursorOn) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 128;
  const x = c.getContext('2d');
  x.fillStyle = '#0d0d0d'; x.fillRect(0, 0, 512, 128);
  x.strokeStyle = '#ff4500'; x.lineWidth = 4; x.strokeRect(6, 6, 500, 116);
  x.font = 'bold 40px ui-monospace, Consolas, monospace'; x.textBaseline = 'middle';
  x.fillStyle = '#e4e4e7'; x.fillText('fernando@os', 26, 48);
  x.fillStyle = '#ff4500'; x.fillText('~/world-tour', 26, 92);
  if (cursorOn) x.fillRect(326, 74, 22, 36);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}

// ---------------------------------------------------------------------------
// Início (v3.0): parque de estacionamento numa ilha, com garagem, malas de viagem, coisas de cozinha,
// peças de código em néon, portátil e cones. Devolve OBJETOS com posição local (x, z) — quem chama
// assenta cada um no seu ponto da esfera (num parque de 8 u, a curvatura do planeta já "desce" 0.8 u
// na borda: montado num plano, o que está à volta ficaria a flutuar).
// Referencial local: −Z = frente = estrada para a InkFlow; a outra estrada (Deserto) sai a −121° (atrás, à
// esquerda). Garagem à DIREITA, aberta para o carro (com a garagem atrás do carro, o telhado tapava-o à
// câmara — 1.ª versão). O resto fica fora dos dois corredores de estrada.
// ---------------------------------------------------------------------------
function codeScreenTexture() {
  const c = document.createElement('canvas'); c.width = 256; c.height = 160;
  const x = c.getContext('2d');
  x.fillStyle = '#0d0d0d'; x.fillRect(0, 0, 256, 160);
  const lines = [['#ff4500', 'const tour = new World();'], ['#e4e4e7', 'tour.drive(car);'], ['#71717a', '// ex-chef → dev'],
    ['#3ddc84', 'await sky.follow();'], ['#e4e4e7', 'export default tour;']];
  x.font = '15px ui-monospace, Consolas, monospace';
  lines.forEach(([col, txt], i) => { x.fillStyle = col; x.fillText(txt, 10, 26 + i * 26); });
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
// chaveta { ou } feita de barras (para néon); dir = −1 para '{', +1 para '}'
function braceGlyph(mat, dir, s = 1) {
  const g = new THREE.Group();
  const bar = (len, x, y, rot) => { const m = mesh(new THREE.BoxGeometry(0.07 * s, len * s, 0.05 * s), mat, x * s, y * s, 0); m.rotation.z = rot; g.add(m); };
  bar(0.34, 0, 0.27, 0); bar(0.34, 0, -0.27, 0);                       // hastes
  bar(0.16, dir * -0.06, 0.06, dir * 0.9); bar(0.16, dir * -0.06, -0.06, dir * -0.9);   // bico ao meio
  bar(0.12, dir * 0.05, 0.47, dir * 0.9); bar(0.12, dir * 0.05, -0.47, dir * -0.9);     // pontas
  return g;
}

export function buildStartBase() {
  const items = [], obstacles = [];
  const add = (obj, x, z, yaw = 0, r = 0) => { items.push({ obj, x, z, yaw }); if (r) obstacles.push({ x, z, r }); };
  const dark = lit(0x2b2b31, { roughness: 0.6 }), concrete = lit(0x55555e, { roughness: 0.9 });
  const neon = glow(ORANGE), white = glow(0xe4e4e7);

  // --- garagem aberta para a frente (−Z): parede de trás, laterais, telhado, letreiro em néon ---
  const garage = new THREE.Group();
  const W = 6.4, D = 3.6, H = 2.8;
  garage.add(mesh(new THREE.BoxGeometry(W, H, 0.25), concrete, 0, H / 2, D / 2));
  for (const sx of [-1, 1]) garage.add(mesh(new THREE.BoxGeometry(0.25, H, D), concrete, sx * W / 2, H / 2, 0));
  garage.add(mesh(new THREE.BoxGeometry(W + 0.5, 0.25, D + 0.4), dark, 0, H + 0.12, 0));
  garage.add(mesh(new THREE.BoxGeometry(W - 0.4, 0.06, 0.06), neon, 0, H - 0.15, -D / 2 + 0.05));        // friso néon
  const texOn = terminalSign(true), texOff = terminalSign(false);
  const signMat = new THREE.MeshBasicMaterial({ map: texOn });
  const sign = mesh(new THREE.PlaneGeometry(3.6, 0.9), signMat, 0, H + 0.75, -D / 2 - 0.02);
  sign.rotation.y = Math.PI;                                         // virado para a frente (−Z)
  garage.add(mesh(new THREE.BoxGeometry(3.7, 1.0, 0.1), dark, 0, H + 0.75, -D / 2 + 0.04), sign);
  // bancada com portátil (código no ecrã) dentro da garagem, à direita
  garage.add(mesh(new THREE.BoxGeometry(1.6, 0.9, 0.7), lit(0x6b4a30), 2.1, 0.45, 1.2));
  garage.add(mesh(new THREE.BoxGeometry(0.55, 0.03, 0.38), dark, 2.0, 0.92, 1.2));
  const screen = mesh(new THREE.PlaneGeometry(0.55, 0.34), new THREE.MeshBasicMaterial({ map: codeScreenTexture() }), 2.0, 1.1, 1.36);
  screen.rotation.y = Math.PI; screen.rotation.x = 0.25;
  garage.add(screen);
  // yaw +π/2: a abertura (−Z da garagem) passa a apontar para −X, ou seja, para o carro
  const GX = 5.3, GZ = 2.6;
  add(garage, GX, GZ, Math.PI / 2);
  // paredes como obstáculos (círculos ao longo das paredes), já no referencial do parque:
  // fundo em x = GX + D/2; laterais em z = GZ ± W/2
  for (let z = -W / 2; z <= W / 2 + 1e-6; z += 0.8) obstacles.push({ x: GX + D / 2, z: GZ + z, r: 0.4 });
  for (const sz of [-1, 1]) for (let x = -D / 2; x <= D / 2 + 1e-6; x += 0.8) obstacles.push({ x: GX + x, z: GZ + sz * W / 2, r: 0.4 });

  // --- lugares de estacionamento: linhas brancas no chão, à frente da garagem ---
  for (const x of [-4.6, -1.6, 1.6]) add(mesh(new THREE.BoxGeometry(0.12, 0.02, 3.0), white, 0, 0.14, 0), x, 2.0);   // o lugar do carro + um vazio

  // --- malas de viagem (à esquerda da garagem): três empilhadas + uma deitada ---
  const bag = (w, h, d, col) => {
    const g = new THREE.Group();
    g.add(mesh(new THREE.BoxGeometry(w, h, d), lit(col, { roughness: 0.5 }), 0, h / 2, 0));
    g.add(mesh(new THREE.TorusGeometry(0.12, 0.03, 6, 12, Math.PI), dark, 0, h + 0.02, 0));          // pega
    g.add(mesh(new THREE.BoxGeometry(w + 0.02, 0.05, d + 0.02), dark, 0, h * 0.5, 0));             // cinta
    return g;
  };
  const bags = new THREE.Group();
  const b1 = bag(0.9, 1.2, 0.4, ORANGE); bags.add(b1);
  const b2 = bag(0.75, 0.95, 0.35, 0x14909f); b2.position.set(0.95, 0, 0.1); b2.rotation.y = 0.3; bags.add(b2);
  const b3 = bag(0.6, 0.45, 0.35, 0xf1e6d2); b3.position.set(0.45, 1.25, 0); bags.add(b3);
  const b4 = bag(0.8, 1.0, 0.38, 0x2a78c8); b4.rotation.z = Math.PI / 2; b4.position.set(-0.6, 0.38, 0.9); bags.add(b4);
  add(bags, 0.6, 6.4, 0.4, 1.3);

  // --- cozinha (à direita da garagem): frigideira gigante, tacho, colher de pau, faca de chef ---
  const kit = new THREE.Group();
  const steel = lit(0x9a9aa6, { metalness: 0.7, roughness: 0.3 });
  const pan = new THREE.Group();
  pan.add(mesh(new THREE.CylinderGeometry(0.75, 0.6, 0.18, 20), lit(0x1c1c22, { metalness: 0.4, roughness: 0.4 }), 0, 0.09, 0));
  pan.add(mesh(new THREE.BoxGeometry(1.0, 0.08, 0.14), lit(0x5a3d26), 1.2, 0.16, 0));
  pan.rotation.z = 0.12; kit.add(pan);
  kit.add(mesh(new THREE.CylinderGeometry(0.42, 0.38, 0.7, 16), steel, -0.2, 0.35, 1.05));
  kit.add(mesh(new THREE.CylinderGeometry(0.44, 0.44, 0.05, 16), steel, -0.2, 0.73, 1.05));
  const spoon = new THREE.Group();
  spoon.add(mesh(new THREE.CylinderGeometry(0.04, 0.05, 1.3, 6).rotateZ(Math.PI / 2), lit(0xb08a5a), 0, 0, 0));
  spoon.add(mesh(new THREE.SphereGeometry(0.16, 8, 6).scale(1.3, 0.4, 1), lit(0xb08a5a), 0.75, 0, 0));
  spoon.position.set(0.3, 0.05, -0.75); spoon.rotation.y = 0.5; kit.add(spoon);
  const knife = new THREE.Group();
  knife.add(mesh(new THREE.BoxGeometry(0.9, 0.02, 0.18), steel, 0.45, 0, 0));
  knife.add(mesh(new THREE.BoxGeometry(0.4, 0.06, 0.1), lit(0x1c1c22), -0.2, 0, 0));
  knife.position.set(-0.9, 0.03, -0.3); knife.rotation.y = -0.8; kit.add(knife);
  add(kit, -5.6, -2.2, 0.6, 1.3);

  // --- peças de código em néon nos flancos: { }  e  </>  e  ; ---
  const braces = new THREE.Group();
  const L = braceGlyph(neon, -1, 1.6); L.position.set(-0.45, 0.95, 0);
  const R = braceGlyph(neon, 1, 1.6); R.position.set(0.45, 0.95, 0);
  braces.add(L, R, mesh(new THREE.BoxGeometry(1.4, 0.12, 0.3), dark, 0, 0.06, 0));
  add(braces, -2.0, 7.0, 0, 0.6);
  const tag = new THREE.Group();
  const g = codeGlyph(neon, 1.4); g.position.y = 0.8; tag.add(g, mesh(new THREE.BoxGeometry(1.5, 0.12, 0.3), dark, 0, 0.06, 0));
  add(tag, -4.2, 6.2, 0.5, 0.6);
  const semi = new THREE.Group();
  semi.add(mesh(new THREE.SphereGeometry(0.12, 8, 6), neon, 0, 1.0, 0));
  const comma = mesh(new THREE.BoxGeometry(0.1, 0.32, 0.08), neon, -0.03, 0.55, 0); comma.rotation.z = -0.35; semi.add(comma);
  add(semi, 2.8, 6.9, 0, 0.3);

  // --- cones de trânsito na saída do parque ---
  const cone = () => { const c = new THREE.Group(); c.add(mesh(new THREE.ConeGeometry(0.22, 0.6, 10).translate(0, 0.3, 0), lit(ORANGE)));
    c.add(mesh(new THREE.CylinderGeometry(0.14, 0.17, 0.08, 10), white, 0, 0.32, 0)); c.add(mesh(new THREE.BoxGeometry(0.5, 0.04, 0.5), dark, 0, 0.02, 0)); return c; };
  add(cone(), -2.4, -1.0, 0, 0.25); add(cone(), 2.4, -1.0, 0, 0.25);

  return {
    items, obstacles,
    update(t) { signMat.map = Math.floor(t * 2) % 2 ? texOff : texOn; },
  };
}

// Monumento para uma zona (ou um simples obelisco se o id não tiver monumento próprio).
export function buildLandmark(zoneId, zone) {
  const b = BUILDERS[zoneId];
  if (b) return b(zone);
  const g = new THREE.Group();
  g.add(mesh(new THREE.ConeGeometry(0.5, 3, 4).translate(0, 1.5, 0), lit(0x55555e)));
  return { group: g, update() {} };
}
