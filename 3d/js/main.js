// Starlock 3D prototype — renderer, arrow-key movement, point-and-click.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { makeMaterials } from './materials.js';
import { buildCryoRoom, ROOM } from './cryo_room.js';
import { setAnisotropy } from './art.js';
import * as Sound from './audio.js';

// ---------- renderer / scene / camera ----------
const canvas = document.getElementById('view');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.0;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.shadowMap.autoUpdate = false;   // the room is static: bake shadows once

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x000000);
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.35;
scene.add(new THREE.HemisphereLight(0xc3ccd6, 0x2a2a2a, 0.55));
const fill = new THREE.PointLight(0xdfe8f0, 3, 0, 2); fill.position.set(0, 2.3, 0); scene.add(fill);

const camera = new THREE.PerspectiveCamera(60, 16 / 9, 0.05, 30);
camera.rotation.order = 'YXZ';

// ---------- UI ----------
const ui = {
  label: document.getElementById('hover-label'),
  msg: document.getElementById('message'),
  msgText: document.getElementById('message-text'),
  closeup: document.getElementById('closeup'),
  closeupImg: document.getElementById('closeup-img'),
  closeupText: document.getElementById('closeup-text'),
};
let msgTimer = 0, typeTimer = 0, typing = false;
const stopTyping = () => { if (typing) { typing = false; Sound.typewriterStop(); } clearInterval(typeTimer); };
const game = {
  message(text) {
    clearTimeout(msgTimer); stopTyping();
    ui.msg.classList.add('show');
    let i = 0; ui.msgText.textContent = '';
    typing = true; Sound.typewriterStart();       // typewriter clicks while the text types out
    typeTimer = setInterval(() => {
      ui.msgText.textContent = text.slice(0, ++i);
      if (i >= text.length) stopTyping();
    }, 14);
    msgTimer = setTimeout(() => ui.msg.classList.remove('show'), 4500 + text.length * 30);
  },
  sfx(name) { Sound.play(name); },
  useTerminal(mesh, id) { zoomToTerminal(mesh, id); },
  closeup(src, text) {
    ui.closeupImg.src = src;
    ui.closeupText.textContent = text || '';
    ui.closeup.classList.add('show');
    ui.msg.classList.remove('show');
  },
};
ui.closeup.addEventListener('click', (e) => { if (e.target === ui.closeup || e.target.id === 'closeup-close') ui.closeup.classList.remove('show'); });

// ---------- build the room ----------
setAnisotropy(Math.min(8, renderer.capabilities.getMaxAnisotropy()));
const M = makeMaterials(renderer);
const room = buildCryoRoom(scene, M, game);

// Each shadow-casting light uses one texture unit in every lit material, on top of
// the material's own maps (up to 6). Many GPUs (e.g. Macs) allow only 16, so cap
// the number of shadow casters to what this device supports. Priority: the light
// over the centre bay of each wall, then the pod wall and the locker wall.
{
  const maxShadows = THREE.MathUtils.clamp(renderer.capabilities.maxTextures - 8, 0, room.lights.length);
  const order = [1, 4, 7, 10, 6, 8, 0, 2, 3, 5, 9, 11];   // lights are 3 per wall, walls 1-4
  room.lights.forEach((l) => { l.castShadow = false; });
  order.slice(0, maxShadows).forEach((i) => { if (room.lights[i]) room.lights[i].castShadow = true; });
}
THREE.DefaultLoadingManager.onLoad = () => { renderer.shadowMap.needsUpdate = true; document.body.classList.add('ready'); };
renderer.shadowMap.needsUpdate = true;

// ---------- player ----------
const EYE = 1.45, RADIUS = 0.26, TURN = THREE.MathUtils.degToRad(95), WALK = 1.25;
const PITCH = THREE.MathUtils.degToRad(-5);
const player = { x: 0, z: 0.6, yaw: 0, vTurn: 0, vWalk: 0 };   // wake up facing the terminal
const params = new URLSearchParams(location.search);
if (params.has('wall')) {                      // ?wall=1..4 for testing/screens
  const k = (parseInt(params.get('wall'), 10) - 1) & 3;
  player.yaw = -k * Math.PI / 2;
  const back = parseFloat(params.get('back') || '0.35');
  player.x = [0, -back, 0, back][k]; player.z = [back, 0, -back, 0][k];
}
const keys = new Set();
addEventListener('keydown', (e) => {
  if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) { keys.add(e.key); e.preventDefault(); }
  if (e.key === 'Escape') ui.closeup.classList.remove('show');
  if ((e.key === 'Escape' || e.key === 'ArrowDown') && view.mode === 'zoomed') leaveTerminal();
});
addEventListener('keyup', (e) => keys.delete(e.key));
addEventListener('blur', () => keys.clear());

function collide(nx, nz) {
  const lim = ROOM.W / 2 - RADIUS - 0.02;
  nx = THREE.MathUtils.clamp(nx, -lim, lim);
  nz = THREE.MathUtils.clamp(nz, -lim, lim);
  for (const o of room.obstacles) {
    if (o.r !== undefined) {
      const dx = nx - o.x, dz = nz - o.z, d = Math.hypot(dx, dz), min = o.r + RADIUS;
      if (d < min && d > 1e-5) { nx = o.x + dx / d * min; nz = o.z + dz / d * min; }
    } else {
      const x0 = o.minX - RADIUS, x1 = o.maxX + RADIUS, z0 = o.minZ - RADIUS, z1 = o.maxZ + RADIUS;
      if (nx > x0 && nx < x1 && nz > z0 && nz < z1) {
        const pen = [nx - x0, x1 - nx, nz - z0, z1 - nz];
        const m = Math.min(...pen);
        if (m === pen[0]) nx = x0; else if (m === pen[1]) nx = x1; else if (m === pen[2]) nz = z0; else nz = z1;
      }
    }
  }
  return [nx, nz];
}

function updatePlayer(dt) {
  if (view.mode !== 'walk') return updateZoom(dt);
  const blocked = ui.closeup.classList.contains('show');
  const turnIn = blocked ? 0 : (keys.has('ArrowLeft') ? 1 : 0) - (keys.has('ArrowRight') ? 1 : 0);
  const walkIn = blocked ? 0 : (keys.has('ArrowUp') ? 1 : 0) - (keys.has('ArrowDown') ? 1 : 0);
  // ease in/out so motion feels smooth rather than robotic
  const k = 1 - Math.exp(-dt * 10);
  player.vTurn += (turnIn * TURN - player.vTurn) * k;
  player.vWalk += (walkIn * WALK * (walkIn < 0 ? 0.7 : 1) - player.vWalk) * k;
  player.yaw += player.vTurn * dt;
  const fx = -Math.sin(player.yaw), fz = -Math.cos(player.yaw);
  [player.x, player.z] = collide(player.x + fx * player.vWalk * dt, player.z + fz * player.vWalk * dt);
  const bob = Math.sin(performance.now() / 160) * 0.006 * Math.min(1, Math.abs(player.vWalk));
  camera.position.set(player.x, EYE + bob, player.z);
  camera.rotation.set(PITCH, player.yaw, 0);
  return Math.abs(player.vTurn) > 0.01 || Math.abs(player.vWalk) > 0.01;
}

// ---------- pointer: hover labels + click ----------
const ray = new THREE.Raycaster();
const ndc = new THREE.Vector2(9, 9);
let mouse = { x: 0, y: 0, inside: false }, hovered = null, pointerDirty = false;
canvas.addEventListener('pointermove', (e) => {
  const r = canvas.getBoundingClientRect();
  ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
  mouse = { x: e.clientX, y: e.clientY, inside: true }; pointerDirty = true;
});
canvas.addEventListener('pointerleave', () => { mouse.inside = false; ndc.set(9, 9); pointerDirty = true; });
canvas.addEventListener('click', () => { if (hovered) hovered.userData.hotspot.onClick(); });

function pick() {
  ray.setFromCamera(ndc, camera);
  const hits = ray.intersectObjects(scene.children, true);
  for (const h of hits) {
    if (h.object.userData.isGlass) continue;   // see through pod glass to what's inside
    let o = h.object;
    while (o && !o.userData.hotspot) o = o.parent;
    return o || null;                          // nearest solid surface wins (no clicking through walls)
  }
  return null;
}

function updateHover() {
  const h = mouse.inside && view.mode === 'walk' ? pick() : null;
  hovered = h;
  canvas.style.cursor = h ? 'pointer' : 'default';
  if (h) {
    ui.label.textContent = h.userData.hotspot.label;
    ui.label.style.transform = `translate(${mouse.x + 16}px, ${mouse.y + 18}px)`;
    ui.label.classList.add('show');
  } else ui.label.classList.remove('show');
}

// ---------- interactive terminal: zoom the camera in, mount the 2D game's UI ----------
// The 3D terminal face has the same proportions as the 2D close-up art, so the
// 2D game's terminal controller (../js/cryo_terminal.js, loaded in index.html)
// is mounted on a 1920x1080 layer that is scaled/translated every frame to sit
// exactly over the projected screen.
const view = { mode: 'walk', t: 0, from: null, to: null, mesh: null, ctrl: null };
const termStage = document.getElementById('term-stage'), termLayer = document.getElementById('term-layer');
const flags = new Set();
const ctx = {
  hasFlag: (f) => flags.has(f),
  setFlag: (f) => flags.add(f),
  clearFlag: (f) => flags.delete(f),
  showMessage: (t) => game.message(t),
  renderActive: () => { if (view.ctrl && view.mode === 'zoomed') view.ctrl.mount(termLayer, ctx); },
  closeCloseup: () => leaveTerminal(),
  showPickupNotification: () => {},
};
const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

function faceCorners(mesh) {
  const f = mesh.userData.face; f.wall.updateMatrixWorld(true);
  return [[-1, 1], [1, 1], [1, -1], [-1, -1]].map(([sx, sy]) =>
    new THREE.Vector3(f.cx + sx * f.w / 2, f.cy + sy * f.h / 2, f.z).applyMatrix4(f.wall.matrixWorld));
}

function zoomToTerminal(mesh, id) {
  if (view.mode !== 'walk') return;
  const f = mesh.userData.face;
  const c = faceCorners(mesh);
  const centre = c[0].clone().add(c[2]).multiplyScalar(0.5);
  const normal = new THREE.Vector3(0, 0, 1).transformDirection(f.wall.matrixWorld);
  // distance at which the screen fills ~90% of the view (whichever side is tighter)
  const fpx = (innerHeight / 2) / Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2);
  const d = Math.max(f.w * fpx / (0.9 * innerWidth), f.h * fpx / (0.86 * innerHeight));
  const to = centre.clone().addScaledVector(normal, d);
  view.from = { pos: camera.position.clone(), yaw: player.yaw, pitch: PITCH };
  view.to = { pos: to, yaw: Math.atan2(normal.x, normal.z), pitch: 0 };
  let dy = view.to.yaw - view.from.yaw;                      // shortest turn
  dy = Math.atan2(Math.sin(dy), Math.cos(dy)); view.to.yaw = view.from.yaw + dy;
  view.mesh = mesh; view.ctrl = (window.__closeupControllers || {})[id] || null;
  view.mode = 'zoomIn'; view.t = 0;
  hovered = null; ui.label.classList.remove('show'); canvas.style.cursor = 'default';
  ui.msg.classList.remove('show');
}

function leaveTerminal() {
  if (view.mode !== 'zoomed') return;
  if (view.ctrl && view.ctrl.unmount) view.ctrl.unmount();
  termLayer.innerHTML = ''; termStage.classList.remove('show');
  [view.from, view.to] = [view.to, view.from];
  view.mode = 'zoomOut'; view.t = 0;
}

function updateZoom(dt) {
  if (view.mode === 'zoomIn' || view.mode === 'zoomOut') {
    view.t = Math.min(1, view.t + dt / 0.9);
    const e = ease(view.t);
    camera.position.lerpVectors(view.from.pos, view.to.pos, e);
    camera.rotation.set(THREE.MathUtils.lerp(view.from.pitch, view.to.pitch, e), THREE.MathUtils.lerp(view.from.yaw, view.to.yaw, e), 0);
    if (view.t >= 1) {
      if (view.mode === 'zoomIn') {
        view.mode = 'zoomed';
        if (view.ctrl) { termLayer.innerHTML = ''; view.ctrl.mount(termLayer, ctx); }
        termStage.classList.add('show');
        placeTerminalUI();
      } else {
        view.mode = 'walk'; player.vTurn = player.vWalk = 0; keys.clear();
      }
    }
  }
  if (view.mode === 'zoomed') placeTerminalUI();
  return true;
}

function placeTerminalUI() {
  const pts = faceCorners(view.mesh).map((p) => p.project(camera));
  const xs = pts.map((p) => (p.x + 1) / 2 * innerWidth), ys = pts.map((p) => (1 - p.y) / 2 * innerHeight);
  const [ax, ay, aw] = view.mesh.userData.face.art;              // the face shows close-up px (ax..ax+aw, ay..)
  const k = (Math.max(...xs) - Math.min(...xs)) / aw;
  termLayer.style.transform = `translate(${Math.min(...xs) - ax * k}px, ${Math.min(...ys) - ay * k}px) scale(${k})`;
}
document.getElementById('term-exit').addEventListener('click', () => leaveTerminal());

// ---------- resize: keep a 16:9 stage like the 2D game ----------
function resize() {
  const w = innerWidth, h = innerHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  // keep the horizontal field of view ~86° whatever the window shape
  const hfov = THREE.MathUtils.degToRad(86);
  camera.fov = THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(hfov / 2) / camera.aspect));
  camera.fov = THREE.MathUtils.clamp(camera.fov, 45, 80);
  camera.updateProjectionMatrix();
}
addEventListener('resize', () => { resize(); if (view.mode === 'zoomed') placeTerminalUI(); }); resize();

// ---------- loop ----------
let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  const moved = updatePlayer(dt);
  if (room.update(dt)) renderer.shadowMap.needsUpdate = true;   // chest lids moving
  if (moved || pointerDirty) { updateHover(); pointerDirty = false; }
  renderer.render(scene, camera);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// ---------- sound settings (shares saved levels with the 2D game) ----------
{
  const btn = document.getElementById('sound-btn'), panel = document.getElementById('sound-panel');
  const music = document.getElementById('vol-music'), fx = document.getElementById('vol-fx');
  music.value = Sound.getMusic(); fx.value = Sound.getEffects();
  music.addEventListener('input', () => Sound.setMusic(music.value));
  fx.addEventListener('input', () => Sound.setEffects(fx.value));
  fx.addEventListener('change', () => Sound.play('drawerOpen'));
  btn.addEventListener('click', (e) => { e.stopPropagation(); panel.classList.toggle('show'); });
  canvas.addEventListener('pointerdown', () => panel.classList.remove('show'));
  // keep arrow keys from nudging the sliders while walking
  for (const r of [music, fx]) r.addEventListener('keydown', (e) => { if (e.key.startsWith('Arrow')) { e.preventDefault(); r.blur(); } });
}

// exposed for testing in the console
window.__starlock = { scene, camera, player, renderer, room, keys, updatePlayer, view, flags };
