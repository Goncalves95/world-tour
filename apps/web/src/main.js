import * as THREE from 'three';
import { createPlanet, createWater, createStars, createSnow, RADIUS, latLonToDir, biomeAt } from './planet.js';
import { Car } from './car.js';
import { loadZones, buildBeacons } from './zones.js';
import { Sky, FUR, setFurShells } from './sky.js';
import { createGpuTimer } from './gputimer.js';
import { LEVELS, PRESETS, AutoQuality } from './quality.js';
import { world } from './world.js';
import { Teleport } from './portal.js';
import { buildStartBase } from './landmarks.js';
import { Passport } from './passport.js';
import aboutRaw from '../../../content/about.json';
import { t, localize, applyDom, switchLang } from './i18n.js';
const about = localize(aboutRaw);
const tr = t;   // no ciclo de animação "t" é o tempo em segundos (variável local): lá usa-se tr() para traduzir
applyDom();
import { buildSigns } from './signs.js';
import { Navigator } from './nav.js';
import { SoundSystem } from './audio.js';
import { Minimap, buildWorldMap } from './minimap.js';
import { buildRoads, TOUR } from './roads.js';
import { scatterProps } from './props.js';

// ?shells=N força o nº de cascas do pelo (para medir o custo: 0 = sem pelo)
const shellsParam = new URLSearchParams(location.search).get('shells');

const canvas = document.getElementById('scene');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
const T0 = performance.now();          // para medir o tempo de arranque (window.__perf)
// Qualidade: ?q=alta|baixa|minima força um nível (e desliga o automático); por omissão começa em
// "alta" e a qualidade automática desce se os fps forem baixos (ver quality.js).
const qParam = (new URLSearchParams(location.search).get('q') || '').replace('minima', 'mínima');
let quality = LEVELS.includes(qParam) ? qParam : 'alta';
const autoQ = new AutoQuality();
if (LEVELS.includes(qParam)) autoQ.enabled = false;
// Partes da cena que dependem da qualidade registam aqui uma função (são criadas mais abaixo).
const qualityHooks = [];
const gpu = createGpuTimer(renderer);
// estatísticas (triângulos) acumuladas por FRAME: com o passe do portal há 2 renders por frame e o
// reset automático deixava só o do passe de ecrã (o HUD mostrava "0k tri" durante as viagens)
renderer.info.autoReset = false;
function applyQuality() {
  const P = PRESETS[quality];
  renderer.setPixelRatio(P.scale());
  renderer.setSize(innerWidth, innerHeight, false);
  setFurShells(shellsParam !== null ? Math.max(0, +shellsParam) : P.shells);
  // nota: ligar/desligar luzes muda o nº de luzes dos shaders → o three recompila os materiais
  // (uma pequena pausa só na mudança de nível)
  for (const hook of qualityHooks) hook(P);
}
applyQuality();

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x0d0d0d);
scene.fog = new THREE.Fog(0x0d0d0d, 40, 160);
scene.add(new THREE.AmbientLight(0x6670a0, 0.35));
const moon = new THREE.DirectionalLight(0x9aa8ff, 1.4);
moon.position.set(60, 80, 40);
scene.add(moon);
const tPl = performance.now();
scene.add(createPlanet(), createWater(), createStars());
const PLANET_MS = performance.now() - tPl;
const snow = createSnow();          // a nevar no polo norte (Ártico, Farol dos Contactos)
const snowS = createSnow({ center: new THREE.Vector3(0, -1, 0), radiusDeg: 16, count: 1200 });   // e na Antártida
scene.add(snow.points, snowS.points);
qualityHooks.push((P) => { snow.points.visible = snowS.points.visible = P.snow; });

const camera = new THREE.PerspectiveCamera(65, innerWidth / innerHeight, 0.1, 800);
const car = new Car();
scene.add(car.mesh);
// Pose inicial provisória (durante o ecrã de arranque); a definitiva é o INÍCIO, calculado no boot().
car.placeAt(latLonToDir(-12, 30), new THREE.Vector3(0, 0, 1), 0);
// ?at=lat,lon,rumo (graus; 0 = norte, 90 = leste): começar noutro sítio (screenshots/medições)
let atPose = null;
{
  const at = (new URLSearchParams(location.search).get('at') || '').split(',').map(Number);
  if (at.length === 3 && at.every(Number.isFinite)) {
    const d = latLonToDir(at[0], at[1]);
    const e = new THREE.Vector3(0, 1, 0).cross(d).normalize().negate();   // leste
    const n = new THREE.Vector3().crossVectors(d, e);                      // norte = dir × leste
    const h = THREE.MathUtils.degToRad(at[2]);
    atPose = { dir: d, fwd: n.multiplyScalar(Math.cos(h)).addScaledVector(e, Math.sin(h)) };
  }
}
let home = null, gate = null, passport = null;
const arrivals = new Map();   // zona → pose de chegada do portal: NA ESTRADA, 8.5 u antes do centro, virado para ele   // Início: parque de estacionamento na ilha a oeste (ver boot)
qualityHooks.push((P) => { car.brakeLight.visible = car.reverseLight.visible = P.carExtraLights; });
const sky = new Sky();
scene.add(sky.mesh);
// Portal de teletransporte (teclas 1-6). ?portal=hold mantém um portal aberto (para medir o custo).
const teleport = new Teleport(scene, renderer, { hold: new URLSearchParams(location.search).get('portal') === 'hold' });
qualityHooks.push((P) => teleport.warp.setSamples(P.msaa));
let orbitTarget = 0, orbit = 0; // tecla V: vista orbital (0 = chão, 1 = órbita), com transição
let skyCam = 0; // tecla C: 0 = carro, 1 = Sky lado esquerdo, 2 = Sky lado direito (ver pelo e olhos)

// --- input ---
const keys = new Set();

// --- som procedural: arranca no 1.º gesto do utilizador (regra dos browsers); M ou botão silencia ---
const sound = new SoundSystem();
const soundBtn = document.getElementById('soundBtn');
const paintSoundBtn = () => { soundBtn.textContent = t(sound.muted ? 'hud.sound.off' : 'hud.sound.on'); soundBtn.classList.toggle('off', sound.muted); };
paintSoundBtn();
const unlockAudio = () => sound.init();
addEventListener('keydown', unlockAudio); addEventListener('pointerdown', unlockAudio);
soundBtn.addEventListener('click', () => { sound.init(); sound.setMuted(!sound.muted); paintSoundBtn(); });
let bumpCooldown = 0, biomeT = 0, here = { biome: 'plains', coast: 0 };
addEventListener('keydown', (e) => {
  // cartão do projeto aberto: Enter/Esc fecham e as outras teclas não chegam ao jogo
  if (projectOpen()) { if (e.code === 'Enter' || e.code === 'NumpadEnter' || e.code === 'Escape') closeProject(); return; }
  // cartaz de abertura / "sobre mim": I abre e fecha; qualquer outra tecla fecha-o e segue para o jogo
  if (e.code === 'KeyI' && !e.repeat && window.__started) { toggleIntro('about'); return; }
  // (os primeiros 400 ms são ignorados: a tecla que "entra" no jogo também chega aqui e fechava o cartaz logo)
  if (introMode && introMode !== 'start' && performance.now() - introAt > 400) { closeIntro(); if (e.code === 'Escape') return; }
  if ((e.code === 'Enter' || e.code === 'NumpadEnter') && active && !e.repeat && window.__started) { openProject(active); return; }
  keys.add(e.code);
  // Q: próximo nível (alta → baixa → mínima → alta) e passa a manual
  if (e.code === 'KeyQ') { quality = LEVELS[(LEVELS.indexOf(quality) + 1) % LEVELS.length]; autoQ.enabled = false; applyQuality(); }
  if (e.code === 'KeyC') skyCam = (skyCam + 1) % 3;
  if (e.code === 'KeyV') { if (orbitFree.on) setOrbitFree(false); else orbitTarget = 1 - orbitTarget; }
  if (e.code === 'KeyO') setOrbitFree(!orbitFree.on);
  if (e.code === 'Escape' && orbitFree.on) setOrbitFree(false);
  const n = /^Digit([1-9])$/.exec(e.code);
  if (n && beacons[+n[1] - 1] && teleport.start(car, beacons[+n[1] - 1].dir, arrivals.get(beacons[+n[1] - 1].zone.id))) sound.whoosh();
  if (e.code === 'KeyH' && home && teleport.start(car, home.dir, home)) sound.whoosh();   // voltar ao Início
  if (e.code === 'KeyM') { sound.setMuted(!sound.muted); paintSoundBtn(); }
  if (e.code === 'KeyL' && window.__started) switchLang();   // L: EN ↔ PT
  if (e.code === 'KeyP' && passport) passport.toggle();
  if (e.code === 'Escape' && passport) { passport.toggle(false); document.getElementById('tourDone').classList.add('hidden'); }
});
addEventListener('keyup', (e) => keys.delete(e.code));

// --- câmara livre: arrastar com o rato roda à volta do carro, roda do rato faz zoom ---
// Desvios em relação à câmara de seguimento; voltam a 0 quando o carro anda (ver followCamera).
const free = { yaw: 0, pitch: 0, zoom: 1, dragging: false };

// --- órbita livre (botão / tecla O): a câmara orbita o CENTRO do planeta, não o carro ---
// Orientação num quaternião q: posição = q·(0,0,d), "cima" do ecrã = q·(0,1,0), olha para a origem.
// Arrastar compõe rotações nos eixos LOCAIS da câmara (q ← q·Ry·Rx), como uma trackball:
// chega-se a qualquer ponto do planeta, polos incluídos, sem o "gimbal lock" dos ângulos de Euler.
const orbitFree = { on: false, wasOn: false, q: new THREE.Quaternion(), dist: RADIUS * 3 };
const _spin = new THREE.Quaternion();
const AX_X = new THREE.Vector3(1, 0, 0), AX_Y = new THREE.Vector3(0, 1, 0), AX_Z = new THREE.Vector3(0, 0, 1);
const orbitBtn = document.getElementById('orbitBtn');
function setOrbitFree(on) {
  if (on) {
    // começar na direção atual da câmara (a transição é só um afastamento, sem saltos):
    // base z = direção centro→câmara, y = "cima" atual ortogonalizado, x = y × z
    const z = camera.position.clone().normalize();
    const y = camera.up.clone().addScaledVector(z, -camera.up.dot(z)).normalize();
    const x = new THREE.Vector3().crossVectors(y, z);
    orbitFree.q.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z));
    orbitFree.dist = RADIUS * 3;
    orbitTarget = 1;
  } else {
    orbitTarget = 0;
    orbitFree.wasOn = true;   // continua a usar a pose livre enquanto a transição de volta decorre
  }
  orbitFree.on = on;
  orbitBtn.classList.toggle('active', on);
}
orbitBtn.addEventListener('click', () => setOrbitFree(!orbitFree.on));
canvas.addEventListener('contextmenu', (e) => e.preventDefault());
canvas.addEventListener('pointerdown', (e) => { free.dragging = true; canvas.setPointerCapture(e.pointerId); });
canvas.addEventListener('pointerup', (e) => { free.dragging = false; canvas.releasePointerCapture(e.pointerId); });
canvas.addEventListener('pointermove', (e) => {
  if (!free.dragging) return;
  if (orbitFree.on) {
    orbitFree.q.multiply(new THREE.Quaternion().setFromAxisAngle(AX_Y, -e.movementX * 0.005))
      .multiply(new THREE.Quaternion().setFromAxisAngle(AX_X, -e.movementY * 0.005)).normalize();
    return;
  }
  free.yaw -= e.movementX * 0.006;                                   // 0.006 rad por píxel
  free.pitch = THREE.MathUtils.clamp(free.pitch + e.movementY * 0.004, -0.6, 0.9);
});
// zoom multiplicativo: cada "clique" da roda (deltaY ≈ 100) muda a distância ~11%; exp() torna-o simétrico
addEventListener('wheel', (e) => {
  if (orbitFree.on) { orbitFree.dist = THREE.MathUtils.clamp(orbitFree.dist * Math.exp(e.deltaY * 0.001), RADIUS * 1.5, RADIUS * 6); return; }
  free.zoom = THREE.MathUtils.clamp(free.zoom * Math.exp(e.deltaY * 0.001), 0.3, 2.5); }, { passive: true });
const input = () => ({
  up: keys.has('KeyW') || keys.has('ArrowUp'),
  down: keys.has('KeyS') || keys.has('ArrowDown'),
  left: keys.has('KeyA') || keys.has('ArrowLeft'),
  right: keys.has('KeyD') || keys.has('ArrowRight'),
  boost: keys.has('ShiftLeft') || keys.has('ShiftRight'),
});
// FOV adaptativo: o three fixa o FOV VERTICAL; numa janela larga o horizontal cresce
// (fovH = 2·atan(tan(fovV/2)·aspect)): com 65° e aspeto 2.3 dava 112° e as bordas esticavam.
// Limitar fovH a 90° ⇒ fovV ≤ 2·atan(tan(45°)/aspect).
function fitCamera() {
  camera.aspect = innerWidth / innerHeight;
  camera.fov = Math.min(55, THREE.MathUtils.radToDeg(2 * Math.atan(1 / camera.aspect)));
  camera.updateProjectionMatrix();
}
fitCamera();
addEventListener('resize', () => { fitCamera(); applyQuality(); });

// --- câmara de seguimento ---
// Posição desejada: atrás e acima do carro, em relação ao "cima" LOCAL (dir), não ao eixo Y global.
// v0.5: altura 8, distância 14 e olhar 4 u À FRENTE do carro (antes: 5.5 / 11 / olhar para o carro).
// Mais alto = o horizonte cai mais (depressão acos(R/D): 31° → 43.5°) e vê-se a curvatura.
//
// v0.9: a silhueta de uma esfera em perspetiva é uma CÓNICA. Os raios tangentes formam um cone
// de semi-ângulo asin(R/D) à volta da direção câmara→centro. Se o cone inteiro estiver À FRENTE
// da câmara, a silhueta projeta-se numa ELIPSE (parece um planeta); se passar para trás do plano
// da câmara, projeta-se numa HIPÉRBOLE (lados quase retos → parece um monte/sino).
// Condição de elipse: ∠(olhar, direção ao centro) + asin(R/D) < 90°.
//   8/14 a olhar 4 u à frente: 47.5° + 46.5° = 94° → hipérbole (era o "monte" da v0.5-v0.8)
//   12/15 a olhar para o carro: 33.2° + 41.0° = 74° → elipse, com folga
// ?cam=altura,distância,olharÀFrente permite experimentar sem editar o código.
const camParam = (new URLSearchParams(location.search).get('cam') || '').split(',').map(Number);
// v1.1 (R=40): 14/16 a olhar para o carro → D = 56.3, cone 45.3°, olhar↔centro 34.4° → soma 79.7° (elipse).
// v3.8 (carro e Sky −20%): 12/13.5 → D = 53.7, cone 48.2°, olhar↔centro 36.2° → soma 84.4° (elipse, com folga).
// Perto de um monumento o olhar adianta-se até MONUMENT_LOOK u (o topo dos monumentos altos, como o farol,
// ficava cortado). Com 3 u a soma chegaria a 89.9° (limite da hipérbole) — por isso SÓ perto dos monumentos,
// onde o horizonte fica escondido atrás deles; em campo aberto o olhar volta ao carro.
const [CAM_UP, CAM_BACK, LOOK_AHEAD] = camParam.length === 3 && camParam.every(Number.isFinite) ? camParam : [12, 13.5, 0];
const MONUMENT_LOOK = 3;
let lookAhead = LOOK_AHEAD;
const LOOK_UP = 1.0;
const camUp = new THREE.Vector3(0, 1, 0);
const camPos = new THREE.Vector3();
const camLook = new THREE.Vector3();
const tmp = new THREE.Vector3();
const ORIGIN = new THREE.Vector3();
let shake = 0;
const FOG_GROUND = [45, 170], FOG_ORBIT = [140, 320]; // órbita a 3R=120: a silhueta fica a √(120²−40²) ≈ 113 u

function followCamera(dt, first) {
  const desired = skyCam
    // de perto, ao lado do Sky e ligeiramente à frente, para se ver a silhueta do pelo
    ? tmp.copy(sky.position).addScaledVector(sky.dir, 1.1)
        .addScaledVector(new THREE.Vector3().crossVectors(sky.fwd, sky.dir), skyCam === 1 ? -2.6 : 2.6)
        .addScaledVector(sky.fwd, 1.4)
    : tmp.copy(car.position).addScaledVector(car.dir, CAM_UP).addScaledVector(car.fwd, -CAM_BACK);
  const focus = skyCam ? sky : car;

  // Câmara livre em COORDENADAS ESFÉRICAS à volta do foco: o vetor foco→câmara o decompõe-se
  // numa parte vertical (segundo o "cima" local, dir) e numa horizontal → elevação φ = atan2(v, |h|),
  // rumo (direção de h) e distância L. Arrastar soma a φ e roda h em torno de dir; a roda escala L.
  // Quando o carro anda (ou durante uma viagem), os desvios decaem com exp(−k·dt) → volta para trás dele.
  if (!free.dragging && (Math.abs(car.speed) > 1 || teleport.busy)) {
    const f = Math.exp(-3 * dt);
    free.yaw = Math.atan2(Math.sin(free.yaw), Math.cos(free.yaw)) * f;   // embrulhar em (−π, π]: volta pelo lado mais curto
    free.pitch *= f;
    free.zoom = 1 + (free.zoom - 1) * Math.exp(-2 * dt);
  }
  {
    const o = desired.clone().sub(focus.position);
    const v = o.dot(focus.dir);
    const h = o.clone().addScaledVector(focus.dir, -v);
    const hl = h.length(), L = o.length() * free.zoom;
    const phi = THREE.MathUtils.clamp(Math.atan2(v, hl) + free.pitch, 0.12, 1.45);
    h.normalize().applyAxisAngle(focus.dir, free.yaw);
    desired.copy(focus.position).addScaledVector(h, Math.cos(phi) * L).addScaledVector(focus.dir, Math.sin(phi) * L);
  }

  const k = first ? 1 : 1 - Math.exp(-6 * dt);       // suavização independente do framerate
  // perto de um monumento (< 10 u: 1; > 20 u: 0) o ponto para onde a câmara olha adianta-se, suavemente
  { let dMin = Infinity; for (const b of beacons) dMin = Math.min(dMin, car.dir.angleTo(b.dir) * RADIUS);
    const near = 1 - THREE.MathUtils.smoothstep(dMin, 10, 20);
    lookAhead += (LOOK_AHEAD + near * MONUMENT_LOOK - lookAhead) * (first ? 1 : 1 - Math.exp(-2 * dt)); }
  camPos.lerp(desired, k);
  camUp.lerp(focus.dir, k).normalize();
  const look = skyCam
    ? sky.position.clone().addScaledVector(sky.dir, 0.5)
    : car.position.clone().addScaledVector(car.dir, LOOK_UP).addScaledVector(car.fwd, lookAhead);
  if (first) camLook.copy(look); else camLook.lerp(look, k);

  // --- vista orbital (V) ---
  // orbit segue orbitTarget com suavização exponencial (≈ 1.2 s); e = smoothstep(orbit) para a
  // transição arrancar e parar devagar. A pose final é a interpolação entre as duas poses:
  //   chão:   atrás do carro, olha à frente,     up = "cima" local (dir)
  //   órbita: a 3R do centro, por cima do carro, olha para o centro, up = fwd do carro
  // (em órbita o "cima" do ecrã tem de ser fwd: dir seria paralelo à direção do olhar → lookAt degenera)
  orbit += (orbitTarget - orbit) * (first ? 1 : 1 - Math.exp(-2.5 * dt));
  const e = orbit * orbit * (3 - 2 * orbit);
  // a roda do rato também afasta/aproxima a órbita: R·(1.6 + 1.4·zoom) → 3R com zoom 1, nunca dentro do planeta
  // pose de órbita: livre (quaternião) ou por cima do carro (V)
  if (orbitFree.wasOn && orbit < 0.01) orbitFree.wasOn = false;
  const useFree = orbitFree.on || orbitFree.wasOn;
  const orbitPos = useFree
    ? AX_Z.clone().applyQuaternion(orbitFree.q).multiplyScalar(orbitFree.dist)
    : new THREE.Vector3().copy(car.dir).addScaledVector(car.fwd, -0.5).normalize().multiplyScalar(RADIUS * (1.6 + 1.4 * free.zoom));
  const orbitUp = useFree ? AX_Y.clone().applyQuaternion(orbitFree.q) : car.fwd;
  camera.position.copy(camPos).lerp(orbitPos, e);
  // choque: tremor que decai exponencialmente (amplitude ∝ velocidade do impacto)
  shake = Math.max(shake * Math.exp(-8 * dt), car.bump * 0.03); car.bump = 0;
  if (shake > 0.01) camera.position.add(new THREE.Vector3().randomDirection().multiplyScalar(shake));
  // nunca abaixo do chão (com zoom/inclinação a câmara podia entrar no terreno ou numa duna)
  {
    const r = camera.position.length(), cd = camera.position.clone().divideScalar(r);
    const minR = RADIUS + world.surfaceAt(cd) + 1.2;
    if (r < minR) camera.position.copy(cd.multiplyScalar(minR));
  }
  camera.up.copy(camUp).lerp(orbitUp, e).normalize();
  camera.lookAt(tmp.copy(camLook).lerp(ORIGIN, e));
  // nevoeiro afasta-se em órbita (senão o planeta inteiro ficava cinzento)
  scene.fog.near = THREE.MathUtils.lerp(FOG_GROUND[0], FOG_ORBIT[0], e);
  scene.fog.far = THREE.MathUtils.lerp(FOG_GROUND[1], FOG_ORBIT[1], e);
}

// --- HUD ---
const card = document.getElementById('card');
const radarCanvas = document.getElementById('radarCanvas');
const radar = radarCanvas.getContext('2d');
const RADAR_PX = 160; // tamanho em píxeis CSS
// Nitidez: o canvas tem de ter RADAR_PX × devicePixelRatio píxeis REAIS; o CSS mantém-no com
// RADAR_PX no ecrã. setTransform(dpr) deixa-nos continuar a desenhar em unidades CSS.
// (antes: 160 px reais esticados para 320 num ecrã DPR 2 → desfocado)
function sizeRadar() {
  const dpr = Math.min(devicePixelRatio || 1, 3);
  radarCanvas.width = radarCanvas.height = Math.round(RADAR_PX * dpr);
  radarCanvas.style.width = radarCanvas.style.height = RADAR_PX + 'px';
  radar.setTransform(dpr, 0, 0, dpr, 0, 0);
}
sizeRadar();
addEventListener('resize', sizeRadar); // inclui mudar o zoom do browser ou de monitor
const statsEl = document.getElementById('stats');
let beacons = [], active = null;

// Minimapa (minimap.js): mapa do mundo pré-pintado no arranque + projeção azimutal à volta do carro.
// Por cima: destinos (pontos; o mais próximo pulsa), carro (triângulo), norte (N) e distância.
let minimap = null;
// GPS (nav.js): caminho até ao próximo destino da volta, recalculado 4×/s (não precisa de mais)
let gps = null, navRoute = null, navT = 0;   // (não "navigator": esconderia window.navigator)
const navEl = document.getElementById('nav');
function updateNav(dt) {
  if (!gps || !passport) return;
  navT -= dt; if (navT > 0) return; navT = 0.25;
  // v4.1: o alvo é o PRIMEIRO destino por visitar NA ORDEM DA VOLTA (zones.json está pela ordem do
  // circuito), não o mais perto: assim o GPS nunca puxa para trás se se saltar um destino ou se entrar
  // na volta pelo outro lado. A linha segue a estrada (caminho mais curto até esse destino).
  const next = beacons.find((b) => !passport.state.visited[b.zone.id]);
  navRoute = next ? gps.route(car.dir, [next.zone.id]) : null;
  if (!navRoute) { navEl.classList.add('hidden'); return; }
  const k = beacons.findIndex((b) => b.zone.id === navRoute.id), z = beacons[k].zone;
  const here = active && active.zone.id === z.id;
  navEl.innerHTML = here
    ? `<span class="lbl">${t('nav.here')}</span> <b>${z.name}</b> · <kbd>Enter</kbd>`
    : `<span class="lbl">${t('nav.next')}</span> <kbd>${k + 1}</kbd> <b>${z.short || z.name}</b> · ${Math.round(navRoute.dist)} m`;
  navEl.classList.remove('hidden');
}
function drawRoute() {
  if (!navRoute || !minimap) return;
  // polilinha do caminho; para no 1.º ponto fora do alcance (esse fica na borda, a indicar a direção)
  const c = RADAR_PX / 2;
  radar.beginPath();
  for (let i = 0; i < navRoute.pts.length; i += 2) {
    const p = minimap.project(car, navRoute.pts[i], 4);
    if (i === 0) radar.moveTo(c + p.x, c + p.y); else radar.lineTo(c + p.x, c + p.y);
    if (!p.inside) break;
  }
  radar.lineJoin = 'round'; radar.lineCap = 'round';
  radar.strokeStyle = 'rgba(13,13,13,0.85)'; radar.lineWidth = 5; radar.stroke();
  radar.strokeStyle = '#ff4500'; radar.lineWidth = 2.5; radar.stroke();
}
function drawRadar(t) {
  const W = RADAR_PX, c = W / 2;
  radar.clearRect(0, 0, W, W);
  if (minimap) {
    minimap.render(car);
    radar.save();
    radar.beginPath(); radar.arc(c, c, c - 1.5, 0, Math.PI * 2); radar.clip();
    radar.imageSmoothingEnabled = true;
    radar.drawImage(minimap.off, 0, 0, W, W);
    radar.fillStyle = 'rgba(13,13,13,0.18)'; radar.fillRect(0, 0, W, W);   // escurece um pouco: os pontos destacam-se
    radar.restore();
  }
  radar.strokeStyle = '#3a3a42'; radar.lineWidth = 1.5;
  radar.beginPath(); radar.arc(c, c, c - 1.5, 0, Math.PI * 2); radar.stroke();

  // norte: projeção do eixo +Y no plano tangente do carro, desenhado na borda
  if (minimap) {
    const north = tmp.set(0, 1, 0).addScaledVector(car.dir, -car.dir.y);
    if (north.lengthSq() > 1e-6) {
      north.normalize();
      const right = new THREE.Vector3().crossVectors(car.fwd, car.dir).normalize();
      const nx = north.dot(right), ny = -north.dot(car.fwd);
      radar.fillStyle = '#e4e4e7'; radar.font = 'bold 10px ui-monospace, Consolas, monospace'; radar.textAlign = 'center'; radar.textBaseline = 'middle';
      radar.fillText('N', c + nx * (c - 9), c + ny * (c - 9));
    }
  }

  drawRoute();
  // o destino em destaque (anel a pulsar) é o do GPS; sem GPS (tudo visitado), o mais próximo
  let nearest = null, nearestAng = Infinity;
  for (const b of beacons) { const a = car.dir.angleTo(b.dir); if (a < nearestAng) { nearestAng = a; nearest = b; } }
  if (navRoute) nearest = beacons.find((b) => b.zone.id === navRoute.id) || nearest;
  for (const b of beacons) {
    const p = minimap ? minimap.project(car, b.dir) : { x: 0, y: 0, inside: false };
    const px = c + p.x, py = c + p.y;
    if (b === nearest) {
      // anel pulsante: raio cresce 4 → 13 px e desvanece, 1 ciclo a cada 0.8 s
      const ph = (t / 0.8) % 1;
      radar.strokeStyle = `rgba(255, 69, 0, ${1 - ph})`; radar.lineWidth = 1.5;
      radar.beginPath(); radar.arc(px, py, 4 + ph * 9, 0, Math.PI * 2); radar.stroke();
    }
    // destinos fora do alcance ficam na borda, mais pequenos (indicam a direção)
    radar.fillStyle = b === active ? '#ffffff' : '#ff4500';
    radar.strokeStyle = '#0d0d0d'; radar.lineWidth = 1;
    radar.beginPath(); radar.arc(px, py, b === nearest ? 4.5 : p.inside ? 3.5 : 2.5, 0, Math.PI * 2); radar.fill(); radar.stroke();
  }

  // carro: triângulo a apontar para cima (= para a frente do carro), com contorno escuro
  radar.fillStyle = '#ffffff'; radar.strokeStyle = '#0d0d0d'; radar.lineWidth = 1.5;
  radar.beginPath(); radar.moveTo(c, c - 7); radar.lineTo(c - 5, c + 5); radar.lineTo(c + 5, c + 5); radar.closePath(); radar.stroke(); radar.fill();

  if (nearest) {
    // distância ao longo da superfície (arco) = ângulo × raio; 1 u = 1 m (o velocímetro usa ×3.6)
    // destino do GPS: distância pela estrada (a mesma do HUD); senão, em linha reta
    const m = Math.round(navRoute && navRoute.id === nearest.zone.id ? navRoute.dist : car.dir.angleTo(nearest.dir) * RADIUS);
    const label = `${(nearest.zone.short || nearest.zone.name)} · ${m} m`;
    radar.font = '10px ui-monospace, Consolas, monospace'; radar.textAlign = 'center'; radar.textBaseline = 'alphabetic';
    const w = radar.measureText(label).width + 10;
    radar.fillStyle = 'rgba(13,13,13,0.75)'; radar.fillRect(c - w / 2, W - 34, w, 15);
    radar.fillStyle = '#e4e4e7'; radar.fillText(label, c, W - 23);
  }
}

// --- destinos: faixa ao chegar + cartão completo com Enter ---
// Ao entrar na rotunda (< 7 u) aparece só uma faixa pequena (nome, frase, "Enter · ver projeto"),
// para não tapar o monumento; sai quando o carro sai. Enter abre o cartão completo (descrição,
// papel, data, tecnologias, links); o carro fica parado enquanto se lê. O carimbo do passaporte
// sai ao ABRIR o cartão: "visitar" = ver mesmo o projeto, não só passar perto.
const projectEl = document.getElementById('project'), projectSheet = projectEl.querySelector('.sheet');
const projectOpen = () => !projectEl.classList.contains('hidden');
const linkLabel = (u) => u.replace(/^https?:\/\//, '').replace(/\/$/, '');
function updateCard() {
  let near = null;
  for (const b of beacons) {
    // < 7 u: a faixa abre ao entrar na rotunda (anel exterior a 5.4 u; o teletransporte para a ~6.8 u)
    if (car.dir.angleTo(b.dir) * RADIUS < 7) near = b;
  }
  if (near === active) return;
  active = near;
  if (!near) { card.classList.add('hidden'); closeProject(); return; }
  const z = near.zone;
  const what = t(z.links ? 'card.contacts' : z.recipe ? 'card.recipe' : 'card.view');
  card.innerHTML = `<h2>${z.name}</h2><p>${z.tagline}</p>
    <div class="tip-row"><kbd>Enter</kbd><span>${what}</span></div>`;
  card.classList.remove('hidden');
}
function projectHTML(z) {
  const rows = [];
  if (z.role) rows.push(`<dt>${t('project.role')}</dt><dd>${z.role}</dd>`);
  if (z.date) rows.push(`<dt>${t('project.date')}</dt><dd>${z.date}</dd>`);
  let body = '';
  if (z.recipe) {
    // Cozinha do Chef: em vez da stack, uma receita com as tecnologias como ingredientes
    body = `<p class="kicker">${t('project.recipe', { title: z.recipe.title })}</p>` + z.recipe.groups.map((g) =>
      `<p class="recipe"><span>${g.label}</span> ${g.items.map((s) => `<span class="tag">${s}</span>`).join('')}</p>`).join('');
  } else if (z.stack && z.stack.length) {
    body = `<div class="tags">${z.stack.map((s) => `<span class="tag">${s}</span>`).join('')}</div>`;
  }
  // botões: site (principal) e GitHub, cada um só se existir; contactos = lista de redes
  const btn = (url, text, cls = '') => `<a class="${cls}" href="${url}" target="_blank" rel="noopener">${text} ↗</a>`;
  let actions = '';
  if (z.links) actions = z.links.map((l, i) => btn(l.url, `${l.label} · ${l.handle}`, i ? '' : 'primary')).join('');
  else {
    if (z.url) actions += btn(z.url, t('project.live', { site: linkLabel(z.url) }), 'primary');
    if (z.github) actions += btn(z.github, t('project.code'), z.url ? '' : 'primary');
  }
  const isProject = !z.links && !z.recipe && z.id !== 'future';
  const none = isProject && !z.url && !z.github ? `<p class="private">${t('project.private')}</p>` : '';
  return `<header><div style="flex:1"><p class="kicker">${t('project.kicker', { n: beacons.findIndex((b) => b.zone === z) + 1, total: beacons.length })}</p>
      <h2 id="projectTitle">${z.name}</h2></div><button data-close aria-label="${t('project.close')}">✕</button></header>
    <p class="tagline">${z.tagline}</p>
    ${z.about ? `<p class="about">${z.about}</p>` : ''}
    ${rows.length ? `<dl>${rows.join('')}</dl>` : ''}
    ${body}
    ${actions ? `<div class="actions">${actions}</div>` : none}
    <footer><span><kbd>Esc</kbd> / <kbd>Enter</kbd> ${t('project.back')}</span></footer>`;
}
function openProject(b) {
  projectSheet.innerHTML = projectHTML(b.zone);
  projectEl.classList.remove('hidden');
  card.classList.add('hidden');
  keys.clear();                       // larga as teclas: o carro não continua a acelerar por baixo
  if (passport) passport.visit(b.zone);
}
function closeProject() {
  if (!projectOpen()) return;
  projectEl.classList.add('hidden');
  if (active) card.classList.remove('hidden');
}
card.addEventListener('click', () => { if (active) openProject(active); });   // ecrãs táteis: tocar na faixa
projectEl.addEventListener('click', (e) => { if (e.target === projectEl || e.target.closest('[data-close]')) closeProject(); });

// --- cartaz de apresentação ("quem sou eu") ---
// Ao entrar: barras de cinema + nome em grande com gradiente de pôr do sol, durante ~6.5 s ou até
// carregar numa tecla. Tecla I / botão "sobre mim": o mesmo cartaz com a bio, a stack e os links, até fechar.
// O texto vem de content/about.json (tirado do site clássico): a mesma bio nos dois sites.
const introEl = document.getElementById('intro');
const TOUCH_ONLY = new URLSearchParams(location.search).get('touch') === '1' ||
  (matchMedia('(any-pointer: coarse)').matches && !matchMedia('(any-pointer: fine)').matches);
let introMode = null, introTimer = 0, introAt = 0, viewShift = 0;
{
  const q = (sel) => introEl.querySelector(sel);
  q('.role').innerHTML = `${about.role} · <b>${about.location}</b>`;
  q('.headline').textContent = about.headline;
  q('.bio').textContent = `${about.bio} ${about.open}`;
  q('.tags').innerHTML = about.stack.map((t) => `<span class="tag">${t}</span>`).join('');
  const a = (url, text, cls = '') => `<a class="${cls}" href="${url}" target="_blank" rel="noopener">${text} ↗</a>`;
  q('.links').innerHTML = a(about.site, t('intro.classic'), 'primary') + a(about.cv, t('intro.cv')) +
    about.links.map((l) => a(l.url, l.label)).join('');
}
function showIntro(mode) {
  clearTimeout(introTimer);
  introMode = mode; introAt = performance.now();
  introEl.className = mode === 'intro' ? '' : mode === 'start' ? 'about start' : 'about';
  document.body.classList.add('intro-on');
  // reiniciar as animações CSS (wipe do nome, fade das linhas) de cada vez que abre
  introEl.querySelectorAll('.big span, .role, .headline, .more, .skip, .eyebrow').forEach((n) => {
    n.style.animation = 'none'; void n.offsetWidth; n.style.animation = ''; });
  introEl.querySelector('.skip').innerHTML = mode === 'start' ? `${t('intro.start')}<span class="cursor">▌</span>`
    : mode === 'about' ? t(TOUCH_ONLY ? 'intro.closeTouch' : 'intro.closeKeys')
    : t(TOUCH_ONLY ? 'intro.continueTouch' : 'intro.start');
  if (mode === 'intro') introTimer = setTimeout(closeIntro, 6500);
}
function closeIntro() {
  if (!introMode) return;
  introMode = null; clearTimeout(introTimer);
  introEl.classList.add('closing');
  document.body.classList.remove('intro-on');
  introTimer = setTimeout(() => { introEl.className = 'hidden'; }, 900);
}
const toggleIntro = (mode) => (introMode ? closeIntro() : showIntro(mode));
document.getElementById('langBtn').addEventListener('click', (e) => { e.stopPropagation(); switchLang(); });
document.getElementById('aboutBtn').addEventListener('click', (e) => { e.stopPropagation(); toggleIntro('about'); });
introEl.addEventListener('click', (e) => { if (introMode !== 'start' && !e.target.closest('a, button')) closeIntro(); });
addEventListener('pointerdown', (e) => { if (introMode === 'intro' && performance.now() - introAt > 400 && !e.target.closest('a')) closeIntro(); });

// --- arranque ---
// --- arranque: passos REAIS com o tempo de cada um, barra de progresso e "entrar" ---
// Entre passos espera-se por uma frame, para o browser pintar o texto antes do trabalho pesado seguinte.
const nextFrame = () => new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0)));
// Testes automáticos (o Playwright marca navigator.webdriver) entram sozinhos; ?autostart=0 força o ecrã.
const autostartParam = new URLSearchParams(location.search).get('autostart');
const AUTOSTART = autostartParam === '1' || (navigator.webdriver && autostartParam !== '0');

async function boot() {
  const log = document.getElementById('bootlog');
  const bar = document.querySelector('#bootbar span');
  const TOTAL = 12; let doneSteps = 0;
  const say = (html) => log.insertAdjacentHTML('beforeend', html + '\n');
  // --- ritmo de terminal (só apresentação) ---
  // O trabalho real demora < 1 s; para dar o ambiente de uma linha de comandos a arrancar, os rótulos são
  // "escritos" letra a letra e há uma pausa curta entre passos. Os ms mostrados são SEMPRE os do trabalho real
  // (as pausas ficam fora da medição) e o tempo de espera é descontado em __perf.bootMs.
  // Qualquer tecla/toque salta a animação; os testes automáticos (AUTOSTART) não esperam.
  // depois de trocar de língua (switchLang) o arranque é rápido: quem o viu há 2 s não o quer ver outra vez
  let fast = false; try { fast = sessionStorage.getItem('wt-fastboot') === '1'; sessionStorage.removeItem('wt-fastboot'); } catch { /* idem */ }
  let hurry = AUTOSTART || fast, paceMs = 0;
  const rush = () => { hurry = true; };
  addEventListener('keydown', rush); addEventListener('pointerdown', rush);
  const wait = async (ms) => { if (hurry) return; const t = performance.now(); await new Promise((r) => setTimeout(r, ms)); paceMs += performance.now() - t; };
  async function type(text, cps = 120) {           // cps = caracteres por segundo
    for (const ch of text) { log.insertAdjacentText('beforeend', ch); if (!hurry && ch !== ' ') await wait(1000 / cps); }
  }
  // um passo: escreve o rótulo, deixa pintar, corre o trabalho e acrescenta ✓ + tempo medido
  async function step(label, fn, ms) {
    await type(`> ${label} `);
    await nextFrame();
    const t0 = performance.now();
    const extra = fn ? (await fn()) || '' : '';
    const took = ms ?? performance.now() - t0;
    // passos sem trabalho mensurável (< 0.5 ms) mostram só o ✓: um "0 ms" parecia falso
    const time = (fn || ms) && took >= 0.5 ? ` <span class="ms">${took.toFixed(0)} ms</span>` : '';
    say(`<span class="ok">✓</span>${time}${extra ? ` <span class="ms">· ${extra}</span>` : ''}`);
    bar.style.width = `${(++doneSteps / TOTAL) * 100}%`;
    await wait(80 + Math.random() * 120);
  }
  // nome curto da GPU real (ex.: "ANGLE (NVIDIA, NVIDIA GeForce RTX 5060 Ti (0x…) Direct3D11…)" → "NVIDIA GeForce RTX 5060 Ti")
  const gpuName = () => {
    const gl = renderer.getContext(), ext = gl.getExtension('WEBGL_debug_renderer_info');
    const raw = ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : '';
    const m = /ANGLE \([^,]+, ([^,(]+?)\s*(\(|Direct3D|OpenGL|Vulkan|Metal|,|\))/.exec(raw);
    return (m ? m[1] : raw || 'WebGL 2').trim().slice(0, 48);
  };
  say('<b>fernando-os</b> 3.3 · kernel webgl2 · tty1');
  await wait(350);
  await step(t('boot.gpu'), () => gpuName());
  await step(t('boot.mount'), () => t('boot.mount.x'));
  await step(t('boot.planet'), () => t('boot.planet.x'), PLANET_MS);   // feito ao carregar o módulo
  let zones, roads, props, roadsMs = 0, propsMs = 0;
  await step(t('boot.zones'), async () => {
    zones = (await loadZones()).map(localize);
    passport = new Passport(zones, { onStamp: () => sound.stamp() });
    const built = buildBeacons(zones);
    scene.add(built.group); beacons = built.beacons;
    qualityHooks.push((P) => { for (const b of beacons) b.light.visible = P.zoneLights; });
    return t('boot.zones.x', { n: zones.length });
  });
  await step(t('boot.roads'), () => {
    const tR = performance.now();
    roads = buildRoads(beacons);
    roadsMs = performance.now() - tR;
    scene.add(roads.group);
    // placas de direção: destinos = zonas (tecla 1-8) + o Início (tecla H)
    const labels = new Map(beacons.map((b, i) => [b.zone.id, { name: b.zone.short || b.zone.name, key: String(i + 1) }]));
    labels.set('inicio', { name: t('sign.start'), key: 'H' });
    const signs = buildSigns(roads.graph, labels, TOUR);   // uma placa por rotunda: o próximo destino da volta
    gps = new Navigator(roads.graph);
    // chegada do portal pela estrada (antes: 8.5 u a norte do centro, fora de estrada; com as placas, em
    // duas zonas o carro batia num poste antes de entrar na rotunda). Ponto: d = normalize(c + t·8.5/R),
    // t = tangente para o outro extremo da estrada; frente = direção para o centro, no plano tangente de d.
    for (const b of beacons) {
      const e = roads.graph.edges.find((x) => x.a === b.zone.id || x.b === b.zone.id);
      if (!e) continue;
      const c = b.dir, far = roads.graph.nodes.get(e.a === b.zone.id ? e.b : e.a);
      const t = far.clone().addScaledVector(c, -far.dot(c)).normalize();
      const d = c.clone().addScaledVector(t, 8.5 / RADIUS).normalize();
      const fwd = c.clone().addScaledVector(d, -c.dot(d)).normalize();
      arrivals.set(b.zone.id, { dir: d, fwd, speed: 4 });
    }
    scene.add(signs.group);
    return t('boot.roads.x', { road: roads.roadLen.toFixed(0), bridge: roads.bridgeLen.toFixed(0), signs: signs.count });
  });
  await step(t('boot.map'), () => {
    minimap = new Minimap(buildWorldMap(), { size: RADAR_PX });
    return t('boot.map.x');
  });
  await step(t('boot.start'), () => {
    // --- Início: parque de estacionamento na ilha a oeste (WAYPOINT 'inicio', ver roads.js) ---
    // Base local: −Z = frente (estrada para a InkFlow); X = cima × Z (a mesma convenção da base do carro).
    const plaza = roads.plazas.find((p) => p.id === 'inicio');
    if (plaza) {
      const c = plaza.dir;
      // frente (−Z) = a estrada para a InkFlow: ao carregar em W sai-se a direito para a estrada (na 1.ª
      // versão o carro apontava para ENTRE as duas estradas e quem não virava ia direito ao mar)
      const exit = plaza.roads.find((r) => r.to === 'inkflow') || plaza.roads[0];
      const Z = exit ? exit.t.clone().negate() : new THREE.Vector3(0, 1, 0).addScaledVector(c, -c.y).normalize();
      const X = new THREE.Vector3().crossVectors(c, Z).normalize();
      const at = (x, z) => c.clone().addScaledVector(X, x / RADIUS).addScaledVector(Z, z / RADIUS).normalize();
      gate = buildStartBase();
      for (const it of gate.items) {
        // cada objeto assenta no SEU ponto da esfera, com o seu "cima" local
        const d = at(it.x, it.z);
        const zd = Z.clone().addScaledVector(d, -Z.dot(d)).normalize().applyAxisAngle(d, it.yaw);
        const xd = new THREE.Vector3().crossVectors(d, zd).normalize();
        it.obj.matrix.makeBasis(xd, d, zd).setPosition(d.clone().multiplyScalar(RADIUS + world.surfaceAt(d)));
        it.obj.matrixAutoUpdate = false;
        scene.add(it.obj);
      }
      for (const o of gate.obstacles) world.obstacles.push({ dir: at(o.x, o.z), r: o.r, type: 'start' });
      // carro estacionado à frente da garagem, a apontar para fora (−Z)
      const hd = at(0, 1.8);
      home = { dir: hd, fwd: Z.clone().negate().addScaledVector(hd, Z.dot(hd)).normalize() };
    }
    const p0 = atPose || home;
    if (p0) car.placeAt(p0.dir, p0.fwd, 0);
    first = true;   // a câmara aparece logo atrás do carro
    return t('boot.start.x');
  });
  await step(t('boot.props'), () => {
    const tP = performance.now();
    props = scatterProps({ zones: [...beacons.map((b) => b.dir), ...roads.waypoints], avoid: [car.dir.clone(), ...(home ? [home.dir] : [])] });
    scene.add(props.group);
    propsMs = performance.now() - tP;
    const b = props.byType;
    return t('boot.props.x', { trees: b.pine + b.round + b.snowpine + b.palm, cactus: b.cactus, rocks: b.rock });
  });
  applyQuality();   // agora que existem faróis/luzes das zonas
  // Pré-compilar TODOS os shaders já com as luzes finais: senão compilam na 1.ª frame em que cada
  // material aparece e o jogo "engasga" (muito visível em máquinas fracas)
  let compileMs = 0;
  await step(t('boot.shaders'), async () => {
    const t = performance.now();
    if (renderer.compileAsync) await renderer.compileAsync(scene, camera); else renderer.compile(scene, camera);
    compileMs = performance.now() - t;
  });
  if (teleport.hold) teleport.startHold(car);
  await step(t('boot.online', { n: zones.length }), null, 0);
  await step(t('boot.services'), () => t('boot.services.x'));
  await step(t('boot.login'), null, 0);
  // tempos de arranque (lidos pelo teste e2e e registados no PROCESS.md): sem as pausas de apresentação
  window.__perf = { planetMs: PLANET_MS, roadsMs, propsMs, compileMs, bootMs: performance.now() - T0 - paceMs };
  // o comando final, escrito devagar, e uma pausa antes de o ecrã de arranque dar lugar ao cartaz
  log.insertAdjacentHTML('beforeend', `<b>${t('boot.prompt')}</b>:~$ `);
  await type(t('boot.cmd'), 32);
  log.insertAdjacentHTML('beforeend', '<span class="cursor">▌</span>');
  await wait(500);
  removeEventListener('keydown', rush); removeEventListener('pointerdown', rush);
  console.info('[perf]', window.__perf);

  // --- entrada: o cartaz de apresentação SOBRE o planeta em órbita (a rodar devagar) É o ecrã de entrada.
  //     Qualquer tecla (ou "▶ conduzir") desce a câmara até ao carro e começa a condução. Este gesto também
  //     desbloqueia o áudio (regra dos browsers). Arrastar o rato continua a rodar o planeta, sem entrar.
  const bootEl = document.getElementById('boot');
  if (!AUTOSTART && TOUCH_ONLY) {
    // ecrã tátil: sem teclado não há condução. Site clássico como opção principal; o planeta fica em órbita livre.
    document.getElementById('bootmobile').classList.remove('hidden');
    await new Promise((resolve) => document.getElementById('orbitOnlyBtn').addEventListener('click', resolve, { once: true }));
    document.body.classList.add('touch');
    sound.init(); sound.start();
    bootEl.classList.add('done');
    setOrbitFree(true); showIntro('about');
  } else if (!AUTOSTART) {
    setOrbitFree(true);
    bootEl.classList.add('done');
    showIntro('start');
    await new Promise((resolve) => {
      const go = (e) => {
        if (e.type === 'keydown' && (e.repeat || /^(Shift|Control|Alt|Meta)/.test(e.key))) return;
        removeEventListener('keydown', go, true); resolve();
      };
      addEventListener('keydown', go, true);
      introEl.querySelector('.drive').addEventListener('click', go, { once: true });
    });
    sound.init(); sound.start();
    closeIntro(); setOrbitFree(false);
  } else bootEl.classList.add('done');
  window.__started = true;
}

// Diagnóstico de desempenho: ?off=lights,fur,water,props desliga partes da cena para medir o custo
// de cada uma (foi assim que se viu que as luzes eram a parte mais cara em render por CPU — PROCESS v2.6)
{
  const off = (new URLSearchParams(location.search).get('off') || '').split(',');
  if (off.length && off[0]) setTimeout(() => scene.traverse((o) => {
    if (off.includes('lights') && (o.isPointLight || o.isSpotLight)) o.visible = false;
    if (off.includes('water') && o.material && o.material.transparent && o.geometry?.type === 'SphereGeometry') o.visible = false;
    if (off.includes('props') && o.isInstancedMesh) o.visible = false;
    if (off.includes('fur') && o.geometry?.isInstancedBufferGeometry) o.visible = false;
  }), 2500);
}
let last = performance.now(), frames = 0, fpsT = 0, fps = 0, first = true;
function loop(now) {
  const rawDt = (now - last) / 1000;   // tempo real da frame (para a qualidade automática)
  const dt = Math.min(rawDt, 0.05); last = now;
  // qualidade automática: desce um nível se a mediana dos fps (janela de 2 s) < 40
  if (!document.hidden && autoQ.feed(rawDt) && quality !== 'mínima') {
    quality = LEVELS[LEVELS.indexOf(quality) + 1]; applyQuality();
    console.info('[qualidade] automática →', quality, `(${autoQ.lastFps.toFixed(0)} fps)`);
  }
  const t = now / 1000;
  car.step(dt, teleport.overrideInput(input()));
  if (teleport.update(dt, t, car)) { first = true; sound.whoosh(true); } // depois do salto a câmara aparece logo no sítio
  // som: choques (com intervalo mínimo), bioma/costa (4×/s chega) e motor/ambiente todas as frames
  bumpCooldown -= dt;
  if (car.bump > 2 && bumpCooldown <= 0) { sound.bump(car.bump); bumpCooldown = 0.3; }
  biomeT -= dt;
  if (biomeT <= 0) {
    const { s, biome } = biomeAt(car.dir);
    // perto da costa (ou em cima de uma ponte, s < 0) ouvem-se as ondas
    here = { biome, coast: s < 0 ? 1 : 1 - THREE.MathUtils.smoothstep(s, 0, 0.12) };
    biomeT = 0.25;
  }
  { const inp = teleport.overrideInput(input());
    const kb = beacons.find((b) => b.zone.id === 'kitchen');
    const kitchenNear = kb ? 1 - THREE.MathUtils.smoothstep(car.dir.angleTo(kb.dir) * RADIUS, 4, 14) : 0;
    sound.update(dt, { speed: car.speed, throttle: inp.up ? 1 : 0, boost: !!inp.boost, biome: here.biome, coast: here.coast, kitchen: kitchenNear, t }); }
  // ecrã de entrada: o planeta roda devagar por trás do cartaz (até alguém o arrastar)
  if (introMode === 'start' && orbitFree.on && !free.dragging) orbitFree.q.multiply(_spin.setFromAxisAngle(AX_Y, dt * 0.06));
  sky.step(dt, t, car);
  followCamera(dt, first); first = false;
  for (const b of beacons) b.update(t, car.dir, dt);   // anima os monumentos
  snow.update(t); snowS.update(t);
  if (gate) gate.update(t);
  updateCard(); updateNav(dt); drawRadar(t);
  // ecrã de entrada: o planeta desloca-se para a direita para o cartaz caber à esquerda. setViewOffset muda só
  // a "janela" da projeção (como recortar uma imagem maior), não a câmara: sem distorção. Volta a 0 suavemente
  // (aproximação exponencial, k = 1 − e^(−3·dt)) enquanto a câmara desce até ao carro.
  { const target = introMode === 'start' && camera.aspect > 1.3 ? 0.17 : 0;
    viewShift += (target - viewShift) * (1 - Math.exp(-dt * 3));
    if (viewShift > 1e-3) camera.setViewOffset(innerWidth, innerHeight, -viewShift * innerWidth, 0, innerWidth, innerHeight);
    else if (camera.view && camera.view.enabled) camera.clearViewOffset(); }
  renderer.info.reset();
  gpu.begin(); teleport.render(renderer, scene, camera); gpu.end();
  frames++; fpsT += dt;
  if (fpsT > 0.5) { fps = Math.round(frames / fpsT); frames = 0; fpsT = 0;
    statsEl.textContent = tr('hud.stats', { fps, ms: (1000 / fps).toFixed(1), q: tr('q.' + quality), auto: autoQ.enabled ? ' (auto)' : '', fur: sky.shells(),
      tri: (renderer.info.render.triangles / 1000).toFixed(0), gpu: gpu.ms != null ? ` · GPU ${gpu.ms.toFixed(2)} ms` : '' }) + `\n${Math.abs(car.speed * 3.6).toFixed(0)} km/h`; }
  requestAnimationFrame(loop);
}
boot(); requestAnimationFrame(loop);
