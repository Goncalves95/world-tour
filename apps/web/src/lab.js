// ============================================================================
//  Laboratório (lab.html): ver e afinar UM objeto de cada vez, fora do planeta.
//  Ferramenta de desenvolvimento: só existe em `npm run dev` (http://localhost:5173/lab.html); o build
//  publicado tem só o index.html. Usa os MESMOS módulos e shaders do jogo, por isso o que se vê aqui é
//  exatamente o que vai para o jogo.
//
//  Porque é que os objetos ficam em (0, R, 0) e não na origem: a luz do planeta (injectPlanetLight) e o
//  pelo do Sky assumem que "cima" = direção radial = normalize(posição no mundo). Em (0, R, 0) o cima radial
//  coincide com +Y e tudo se ilumina como no jogo, sem ser preciso desenhar o planeta.
//
//  Fluxo de trabalho (decisão: os números finais COLAM-SE NO CÓDIGO; nada é carregado em runtime):
//    sliders / gizmo → "copiar JSON" → colar os valores no _build() do módulo respetivo.
// ============================================================================
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { TransformControls } from 'three/examples/jsm/controls/TransformControls.js';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';
import GUI from 'three/examples/jsm/libs/lil-gui.module.min.js';
import { RADIUS } from './planet.js';
import { Sky, FUR, furUniforms, setFurShells, SCALE as SKY_SCALE, BLACK, GREY, DARKGREY, WHITE } from './sky.js';
import { Car, CAR_SCALE } from './car.js';
import { Teleport } from './portal.js';
import { buildLandmark } from './landmarks.js';
import { localize } from './i18n.js';
import zonesRaw from '../../../content/zones.json';

const zones = zonesRaw.map(localize);
const UP = new THREE.Vector3(0, 1, 0);
const P0 = new THREE.Vector3(0, RADIUS, 0);          // "chão" do laboratório: topo do planeta (sem planeta)

// --- cena igual à do jogo (fundo, nevoeiro, ambiente, lua) ---
const canvas = document.getElementById('c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });   // preserve: para as capturas
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x0d0d0d);
scene.fog = new THREE.Fog(0x0d0d0d, 40, 160);
scene.add(new THREE.AmbientLight(0x6670a0, 0.35));
const moon = new THREE.DirectionalLight(0x9aa8ff, 1.4);
moon.position.set(60, 80 + RADIUS, 40); moon.target.position.copy(P0);
scene.add(moon, moon.target);
const camera = new THREE.PerspectiveCamera(45, 1, 0.05, 400);
camera.position.set(1.6, RADIUS + 0.9, 2.1);
const orbit = new OrbitControls(camera, canvas);
orbit.target.set(0, RADIUS + 0.7, 0); orbit.enableDamping = true;

// plataforma que roda: os objetos ficam dentro de "turntable"
const turntable = new THREE.Group(); turntable.position.copy(P0); scene.add(turntable);
const plate = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 3.3, 0.12, 64),
  new THREE.MeshStandardMaterial({ color: 0x1a1a1e, roughness: 0.9 }));
plate.position.y = -0.06; turntable.add(plate);
const ring = new THREE.Mesh(new THREE.TorusGeometry(3.25, 0.025, 8, 96), new THREE.MeshBasicMaterial({ color: 0xff4500 }));
ring.rotation.x = Math.PI / 2; turntable.add(ring);

// gizmo (TransformControls): mexe numa peça com nome
const gizmo = new TransformControls(camera, canvas);
gizmo.setSize(0.8);
gizmo.addEventListener('dragging-changed', (e) => { orbit.enabled = !e.value; });
scene.add(gizmo.getHelper ? gizmo.getHelper() : gizmo);
addEventListener('keydown', (e) => {
  if (e.target.tagName === 'INPUT') return;
  if (e.code === 'KeyW') gizmo.setMode('translate');
  if (e.code === 'KeyE') gizmo.setMode('rotate');
  if (e.code === 'KeyR') gizmo.setMode('scale');
});

const toastEl = document.getElementById('toast');
const toast = (msg) => { toastEl.textContent = msg; toastEl.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => toastEl.classList.remove('on'), 1800); };

// ----------------------------------------------------------------------------
//  Objetos: cada um devolve { root, update(dt, t), gui(folder), parts() }
// ----------------------------------------------------------------------------
const state = { object: 'Sky', spin: true, spinSpeed: 0.25, animate: true, wireframe: false, part: '(nenhuma)' };

function makeSky() {
  // o Sky do jogo, mas com a matriz controlada aqui (no jogo é recalculada a partir de dir/fwd)
  let sky = new Sky();
  const p = { speed: 0, shells: FUR.shellsHigh };
  const wrap = new THREE.Group();
  const mount = () => {
    sky.mesh.matrixAutoUpdate = true;
    sky.mesh.position.set(0, 0, 0); sky.mesh.quaternion.identity(); sky.mesh.scale.setScalar(SKY_SCALE);
    sky.dir.copy(UP); sky.fwd.set(0, 0, -1);
    wrap.add(sky.mesh);
  };
  mount();
  // as cores do manto são lidas quando as peças são construídas: mudar uma cor = reconstruir o Sky
  const rebuild = () => { wrap.remove(sky.mesh); gizmo.detach(); sky = new Sky(); mount(); refreshParts(); };
  return {
    root: wrap,
    update(dt, t) {
      // "carro falso": velocidade ao longo de −Z para a inércia do pelo e o trote
      sky.speed = state.animate ? p.speed : 0;
      sky.velocity.set(0, 0, -sky.speed);
      if (state.animate) sky._animate(dt, t);
      sky._updateFurForces(t);
    },
    gui(f) {
      f.add(FUR, 'length', 0.02, 0.2, 0.002).name('comprimento (FUR.length)').onChange((v) => { furUniforms.uFurLen.value = v; });
      f.add(FUR, 'density', 8, 60, 1).name('densidade').onChange((v) => { furUniforms.uDensity.value = v; });
      f.add(FUR, 'thickness', 0.4, 2.5, 0.05).name('espessura').onChange((v) => { furUniforms.uThickness.value = v; });
      f.add(p, 'shells', 1, 64, 1).name('cascas').onChange((v) => setFurShells(v));
      f.add(p, 'speed', 0, 12, 0.1).name('velocidade (trote, inércia)');
      const c = f.addFolder('cores do manto (reconstrói ao largar)');
      const hex = { preto: '#' + BLACK.getHexString(), cinzaEscuro: '#' + DARKGREY.getHexString(), cinza: '#' + GREY.getHexString(), branco: '#' + WHITE.getHexString() };
      const map = { preto: BLACK, cinzaEscuro: DARKGREY, cinza: GREY, branco: WHITE };
      for (const k of Object.keys(hex)) c.addColor(hex, k).onFinishChange((v) => { map[k].set(v); rebuild(); });
    },
    get object3d() { return sky.mesh; },
    json() {
      return { FUR: { length: FUR.length, density: FUR.density, thickness: FUR.thickness },
        cores: { BLACK: '#' + BLACK.getHexString(), DARKGREY: '#' + DARKGREY.getHexString(), GREY: '#' + GREY.getHexString(), WHITE: '#' + WHITE.getHexString() } };
    },
  };
}

function makeCar() {
  const car = new Car();
  car.mesh.matrixAutoUpdate = true;
  car.mesh.position.set(0, 0, 0); car.mesh.quaternion.identity(); car.mesh.scale.setScalar(CAR_SCALE);
  const mats = {};
  car.mesh.traverse((o) => { if (o.material && o.material.name) mats[o.material.name] = o.material; });
  const p = { paint: '#' + mats.paint.color.getHexString(), black: '#' + mats.black.color.getHexString(), scale: CAR_SCALE, wheelSpeed: 6, brake: false, reverse: false };
  return {
    root: car.mesh,
    update(dt) {
      if (state.animate) car._animateWheels(dt * p.wheelSpeed / 6, 0), car.speed = p.wheelSpeed;
      car._animateLights(dt, { down: p.brake || p.reverse, up: false });
      if (p.reverse) car.speed = -1;
    },
    gui(f) {
      f.addColor(p, 'paint').name('tinta').onChange((v) => mats.paint.color.set(v));
      f.addColor(p, 'black').name('partes pretas').onChange((v) => mats.black.color.set(v));
      f.add(p, 'scale', 0.4, 1.4, 0.01).name('escala (CAR_SCALE)').onChange((v) => car.mesh.scale.setScalar(v));
      f.add(p, 'wheelSpeed', 0, 20, 0.5).name('velocidade das rodas');
      f.add(p, 'brake').name('luz de travão');
      f.add(p, 'reverse').name('marcha-atrás');
    },
    object3d: car.mesh,
    json() { return { paint: p.paint, black: p.black, CAR_SCALE: p.scale }; },
  };
}

function makePortal() {
  // o portal do jogo: disco + distorção de ecrã (PostWarp). Um "carro falso" parado no laboratório.
  const tp = new Teleport(scene, renderer);
  const p = { open: 1, warp: true };
  const fakeCar = { dir: UP.clone(), fwd: new THREE.Vector3(0, 0, -1), touching: false };
  const root = new THREE.Group();
  tp.entry.place(UP.clone(), new THREE.Vector3(0, 0, 1));
  tp.entry.setOpen(p.open); tp.focus = tp.entry; tp.state = 'hold';
  return {
    root, teleport: tp,
    update(dt, t) { tp.update(dt, t, fakeCar); tp.entry.setOpen(p.open); },
    gui(f) {
      f.add(p, 'open', 0, 1, 0.01).name('abertura (uOpen)');
      f.add(p, 'warp').name('distorção de ecrã');
    },
    get warp() { return p.warp; },
    dispose() { scene.remove(tp.entry.mesh, tp.exit.mesh); },
    object3d: tp.entry.mesh,
    json() { return { open: p.open }; },
  };
}

function makeLandmark(zone) {
  const lm = buildLandmark(zone.id, zone);
  lm.group.scale.setScalar(1.3);   // como em zones.js
  return { root: lm.group, update(dt, t) { if (state.animate) lm.update(t, 1, dt); }, gui() {}, object3d: lm.group, json() { return {}; } };
}

const FACTORIES = { Sky: makeSky, Carro: makeCar, Portal: makePortal };
for (const z of zones) FACTORIES[`monumento: ${z.short || z.name}`] = () => makeLandmark(z);

// ----------------------------------------------------------------------------
//  GUI
// ----------------------------------------------------------------------------
const gui = new GUI({ title: 'World Tour · laboratório' });
let current = null, objFolder = null, partCtrl = null;
gui.add(state, 'object', Object.keys(FACTORIES)).name('objeto').onChange(select);
const view = gui.addFolder('vista');
view.add(state, 'spin').name('plataforma a rodar');
view.add(state, 'spinSpeed', 0, 2, 0.05).name('velocidade da plataforma');
view.add(state, 'animate').name('animação');
view.add(state, 'wireframe').name('wireframe').onChange(applyWireframe);
const actions = {
  captura() { const a = document.createElement('a'); a.download = `lab-${state.object.replace(/\W+/g, '-')}.png`; a.href = renderer.domElement.toDataURL('image/png'); a.click(); },
  copiarJSON() {
    const out = { objeto: state.object, parametros: current.json(), pecas: partsJSON() };
    const txt = JSON.stringify(out, null, 2);
    navigator.clipboard?.writeText(txt).then(() => toast('JSON copiado: cola os valores no código'), () => {});
    const a = document.createElement('a'); a.download = `lab-${state.object.replace(/\W+/g, '-')}.json`;
    a.href = URL.createObjectURL(new Blob([txt], { type: 'application/json' })); a.click();
  },
  exportarGLB() {
    // ponte para o Blender. Nota: os materiais de shader próprios (pelo, portal) não têm equivalente em glTF
    // e saem como material base; a geometria e as cores por vértice exportam.
    new GLTFExporter().parse(current.root, (glb) => {
      const a = document.createElement('a'); a.download = `${state.object.replace(/\W+/g, '-')}.glb`;
      a.href = URL.createObjectURL(new Blob([glb], { type: 'model/gltf-binary' })); a.click();
    }, (err) => toast('erro a exportar: ' + err.message), { binary: true });
  },
};
const act = gui.addFolder('ações');
act.add(actions, 'captura').name('📷 captura (PNG)');
act.add(actions, 'copiarJSON').name('{ } copiar / guardar JSON');
act.add(actions, 'exportarGLB').name('⤓ exportar .glb (Blender)');

// peças com nome (os _build() dão nome a cada peça): escolhidas aqui, mexidas com o gizmo
function namedParts() {
  const out = {};
  current?.object3d.traverse((o) => { if (o.name && o !== current.object3d) out[o.name] = o; });
  return out;
}
function refreshParts() {
  if (partCtrl) partCtrl.destroy();
  const names = ['(nenhuma)', ...Object.keys(namedParts())];
  state.part = '(nenhuma)';
  partCtrl = gui.add(state, 'part', names).name('peça (gizmo)').onChange((n) => {
    const o = namedParts()[n];
    if (o) gizmo.attach(o); else gizmo.detach();
  });
}
const r3 = (v) => Math.round(v * 1000) / 1000;
function partsJSON() {
  const out = {};
  for (const [n, o] of Object.entries(namedParts())) {
    out[n] = { position: o.position.toArray().map(r3), rotation: [o.rotation.x, o.rotation.y, o.rotation.z].map(r3), scale: o.scale.toArray().map(r3) };
  }
  return out;
}
function applyWireframe() {
  current?.root.traverse((o) => { if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => { m.wireframe = state.wireframe; }); });
}

function select(name) {
  gizmo.detach();
  if (current) { turntable.remove(current.root); current.dispose?.(); }
  if (objFolder) objFolder.destroy();
  current = FACTORIES[name]();
  turntable.add(current.root);
  objFolder = gui.addFolder(name);
  current.gui(objFolder);
  refreshParts();
  applyWireframe();
  // enquadrar: o portal e os monumentos são maiores
  const f = { Sky: [0.45, 1.6, 0.9, 2.1], Carro: [0.5, 2.6, 1.6, 3.4] }[name] || [2, 8, 4, 10];   // [alvo y, x, y, z]
  orbit.target.set(0, RADIUS + f[0], 0);
  camera.position.set(f[1], RADIUS + f[2], f[3]);
}

// ----------------------------------------------------------------------------
function resize() {
  renderer.setSize(innerWidth, innerHeight, false);
  camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
}
addEventListener('resize', resize); resize();
select(state.object);

let last = performance.now();
renderer.setAnimationLoop((now) => {
  const dt = Math.min((now - last) / 1000, 0.05); last = now;
  const t = now / 1000;
  if (state.spin && !gizmo.dragging) turntable.rotation.y += dt * state.spinSpeed;
  current.update(dt, t);
  orbit.update();
  // portal: com distorção, desenha pelo PostWarp (render target + passe de ecrã), como no jogo
  if (current.teleport && current.warp) current.teleport.render(renderer, scene, camera);
  else renderer.render(scene, camera);
});
