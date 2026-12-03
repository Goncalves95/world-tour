import * as THREE from 'three';
import { createPlanet, createStars, RADIUS } from './planet.js';
import { Car } from './car.js';
import { loadZones, buildBeacons } from './zones.js';
import { Sky, FUR, setFurShells } from './sky.js';
import { createGpuTimer } from './gputimer.js';

// ?shells=N força o nº de cascas do pelo (para medir o custo: 0 = sem pelo)
const shellsParam = new URLSearchParams(location.search).get('shells');

const canvas = document.getElementById('scene');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
let lowQuality = false;
const gpu = createGpuTimer(renderer);
function applyQuality() {
  renderer.setPixelRatio(lowQuality ? 1 : Math.min(devicePixelRatio, 2));
  renderer.setSize(innerWidth, innerHeight, false);
  if (shellsParam !== null) setFurShells(Math.max(0, +shellsParam));
  else setFurShells(lowQuality ? FUR.shellsLow : FUR.shellsHigh);
}
applyQuality();

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x0d0d0d);
scene.fog = new THREE.Fog(0x0d0d0d, 40, 160);
scene.add(new THREE.AmbientLight(0x6670a0, 0.35));
const moon = new THREE.DirectionalLight(0x9aa8ff, 1.4);
moon.position.set(60, 80, 40);
scene.add(moon);
scene.add(createPlanet(), createStars());

const camera = new THREE.PerspectiveCamera(65, innerWidth / innerHeight, 0.1, 800);
const car = new Car();
scene.add(car.mesh);
const sky = new Sky();
scene.add(sky.mesh);
let skyCam = 0; // tecla C: 0 = carro, 1 = Sky lado esquerdo, 2 = Sky lado direito (ver pelo e olhos)

// --- input ---
const keys = new Set();
addEventListener('keydown', (e) => {
  keys.add(e.code);
  if (e.code === 'KeyQ') { lowQuality = !lowQuality; applyQuality(); }
  if (e.code === 'KeyC') skyCam = (skyCam + 1) % 3;
});
addEventListener('keyup', (e) => keys.delete(e.code));
const input = () => ({
  up: keys.has('KeyW') || keys.has('ArrowUp'),
  down: keys.has('KeyS') || keys.has('ArrowDown'),
  left: keys.has('KeyA') || keys.has('ArrowLeft'),
  right: keys.has('KeyD') || keys.has('ArrowRight'),
  boost: keys.has('ShiftLeft') || keys.has('ShiftRight'),
});
addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); applyQuality();
});

// --- câmara de seguimento ---
// Posição desejada: atrás e acima do carro, em relação ao "cima" LOCAL (dir), não ao eixo Y global.
const camUp = new THREE.Vector3(0, 1, 0);
const camPos = new THREE.Vector3();
const tmp = new THREE.Vector3();
function followCamera(dt, first) {
  const desired = skyCam
    // de perto, ao lado do Sky e ligeiramente à frente, para se ver a silhueta do pelo
    ? tmp.copy(sky.position).addScaledVector(sky.dir, 1.1)
        .addScaledVector(new THREE.Vector3().crossVectors(sky.fwd, sky.dir), skyCam === 1 ? -2.6 : 2.6)
        .addScaledVector(sky.fwd, 1.4)
    : tmp.copy(car.position).addScaledVector(car.dir, 5.5).addScaledVector(car.fwd, -11);
  const k = first ? 1 : 1 - Math.exp(-6 * dt);       // suavização independente do framerate
  camPos.lerp(desired, k);
  const focus = skyCam ? sky : car;
  camUp.lerp(focus.dir, k).normalize();
  camera.position.copy(camPos);
  camera.up.copy(camUp);
  camera.lookAt(focus.position.clone().addScaledVector(focus.dir, skyCam ? 0.5 : 1.2));
}

// --- HUD ---
const card = document.getElementById('card');
const radar = document.getElementById('radarCanvas').getContext('2d');
const statsEl = document.getElementById('stats');
let beacons = [], active = null;

function drawRadar() {
  const W = 160, c = W / 2;
  radar.clearRect(0, 0, W, W);
  radar.strokeStyle = '#2a2a2a'; radar.beginPath(); radar.arc(c, c, c - 2, 0, 7); radar.stroke();
  radar.fillStyle = '#e4e4e7'; radar.fillRect(c - 3, c - 3, 6, 6);
  const right = new THREE.Vector3().crossVectors(car.fwd, car.dir).normalize();
  for (const b of beacons) {
    // ângulo na esfera entre o carro e o destino -> distância no radar
    const ang = car.dir.angleTo(b.dir);
    const rel = tmp.copy(b.dir).addScaledVector(car.dir, -b.dir.dot(car.dir)).normalize();
    const x = rel.dot(right), y = -rel.dot(car.fwd);
    const d = Math.min(ang / 1.2, 1) * (c - 8);
    radar.fillStyle = b === active ? '#ffffff' : '#ff4500';
    radar.beginPath(); radar.arc(c + x * d, c + y * d, 3.5, 0, 7); radar.fill();
  }
}

function updateCard() {
  let near = null;
  for (const b of beacons) {
    if (car.dir.angleTo(b.dir) * RADIUS < 5) near = b;
  }
  if (near === active) return;
  active = near;
  if (!near) { card.classList.add('hidden'); return; }
  const z = near.zone;
  card.innerHTML = `<h2>${z.name}</h2><p>${z.tagline}</p>
    <p class="meta">papel: ${z.role} · ${z.date}</p>
    ${z.stack.map((s) => `<span class="tag">${s}</span>`).join('')}
    ${z.url ? `<p><a href="${z.url}" target="_blank" rel="noopener">${z.url.replace(/^https?:\/\//, '')} ↗</a></p>` : ''}`;
  card.classList.remove('hidden');
}

// --- arranque ---
async function boot() {
  const log = document.getElementById('bootlog');
  const lines = ['> Initializing <b>Fernando OS</b> World Tour...', '> Generating planet ✓', '> Loading destinations...'];
  for (const l of lines) { log.innerHTML += l + '\n'; await new Promise((r) => setTimeout(r, 350)); }
  const zones = await loadZones();
  const built = buildBeacons(zones);
  scene.add(built.group); beacons = built.beacons;
  log.innerHTML += `> ${zones.length} destinations online. Drive.\n`;
  await new Promise((r) => setTimeout(r, 500));
  document.getElementById('boot').classList.add('done');
}

let last = performance.now(), frames = 0, fpsT = 0, fps = 0, first = true;
function loop(now) {
  const dt = Math.min((now - last) / 1000, 0.05); last = now;
  car.step(dt, input());
  const t = now / 1000;
  sky.step(dt, t, car);
  followCamera(dt, first); first = false;
  for (const b of beacons) { b.ring.rotation.z = t; b.pillar.material.opacity = 0.45 + Math.sin(t * 2) * 0.1; }
  updateCard(); drawRadar();
  gpu.begin(); renderer.render(scene, camera); gpu.end();
  frames++; fpsT += dt;
  if (fpsT > 0.5) { fps = Math.round(frames / fpsT); frames = 0; fpsT = 0;
    statsEl.textContent = `${fps} fps (${(1000 / fps).toFixed(1)} ms) · ${lowQuality ? 'qualidade baixa' : 'qualidade alta'} · pelo ${sky.shells()}${gpu.ms != null ? ` · GPU ${gpu.ms.toFixed(2)} ms` : ''}\n${Math.abs(car.speed * 3.6).toFixed(0)} km/h`; }
  requestAnimationFrame(loop);
}
boot(); requestAnimationFrame(loop);
