// Starlock — renderer, movement, point-and-click, zoom-ins, doors.
// This is the "view" behind the game engine (engine3d.js): game rules,
// inventory, puzzles, saving and menus are the original 2D game's modules.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { makeMaterials } from './materials.js';
import { setAnisotropy } from './art.js';
import { W } from './kit.js';
import { buildWorld, ROOMS, LAB_X } from './world.js';
import { setShipAnisotropy, loadRoomTextures, unloadRoomTextures } from './ship.js';

const STAGE_W = 1920, STAGE_H = 1080;
const $ = (id) => document.getElementById(id);
const gameScreen = $('game-screen'), canvas = $('view3d'), closeupEl = $('closeup'), closeupHtml = $('closeup-html');
const hoverLabel = $('hover-label'), loadingEl = $('loading3d');

// ---------- renderer / scene / camera ----------
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.0;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.shadowMap.autoUpdate = false;           // static rooms: shadows are re-rendered only when something moves
renderer.setSize(STAGE_W, STAGE_H, false);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x000000);
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.35;
scene.add(new THREE.HemisphereLight(0xc3ccd6, 0x2a2a2a, 0.55));

const camera = new THREE.PerspectiveCamera(55, STAGE_W / STAGE_H, 0.04, 160);
camera.rotation.order = 'YXZ';
{ const hfov = THREE.MathUtils.degToRad(86); camera.fov = THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(hfov / 2) / camera.aspect)); camera.updateProjectionMatrix(); }

function fitPixels() {
  const scale = Math.min(innerWidth / STAGE_W, innerHeight / STAGE_H);
  renderer.setPixelRatio(THREE.MathUtils.clamp(scale * devicePixelRatio, 0.5, 1.5));
  renderer.setSize(STAGE_W, STAGE_H, false);
}
addEventListener('resize', fitPixels); fitPixels();

// ---------- the ship ----------
setAnisotropy(Math.min(8, renderer.capabilities.getMaxAnisotropy()));
setShipAnisotropy(Math.min(8, renderer.capabilities.getMaxAnisotropy()));
const M = makeMaterials(renderer);
const world = buildWorld(scene, M);

// stars outside the bridge windows (the ship drifts, so they turn slowly)
const stars = (() => {
  const n = 2600, pos = new Float32Array(n * 3), col = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const u = Math.random() * 2 - 1, a = Math.random() * Math.PI * 2, r = 90 + Math.random() * 30, q = Math.sqrt(1 - u * u);
    pos.set([Math.cos(a) * q * r, u * r, Math.sin(a) * q * r], i * 3);
    const b = 0.35 + Math.random() ** 3 * 0.65, h = Math.random();
    col.set([b * (h > 0.85 ? 1 : 0.85 + h * 0.15), b * 0.92, b * (h < 0.15 ? 1 : 0.9 + h * 0.1)], i * 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const p = new THREE.Points(g, new THREE.PointsMaterial({ size: 2.2, sizeAttenuation: false, vertexColors: true, depthWrite: false }));
  p.position.copy(ROOMS.bridge.origin); p.frustumCulled = false; p.renderOrder = -1;
  scene.add(p); return p;
})();
const has = (f) => Engine.hasFlag(f);

// Each shadow-casting light takes a texture unit in every lit material (as well
// as the material's own maps); many GPUs allow only 16. Only the room you're in
// casts shadows, using the lights over each wall's centre bay first.
const MAX_SHADOWS = THREE.MathUtils.clamp(renderer.capabilities.maxTextures - 8, 0, 12);
const ORDER = [1, 4, 7, 10, 6, 8, 0, 2, 3, 5, 9, 11];
function shadowsFor(room) {
  for (const id in world.lights) world.lights[id].forEach((l) => { l.castShadow = false; });
  const list = world.lights[room] || [];
  const order = list.length === 12 ? ORDER : list.map((_, i) => i);
  order.slice(0, MAX_SHADOWS).forEach((i) => { const l = list[i]; if (l) l.castShadow = true; });
  renderer.shadowMap.needsUpdate = true;
}
// Only the room you're in and the rooms next to it are drawn. Their wall lights
// come on when you're in them, or look in through an open door.
function lightRooms() {
  const lit = new Set([player.room]);
  for (const d of world.doors) if (d.open > 0.02 && d.rooms.includes(player.room)) d.rooms.forEach((r) => lit.add(r));
  const key = [...lit].sort().join();
  if (key === view.litKey) return;
  view.litKey = key;
  for (const [id, list] of Object.entries(world.lights)) for (const l of list) l.visible = lit.has(id);
  renderer.shadowMap.needsUpdate = true;
}
function showRooms(room) {
  const near = new Set([room, ...world.neighbours[room]]);
  for (const [id, g] of Object.entries(world.roots)) g.visible = near.has(id);
  // textures: this room and its neighbours; let go of rooms two doors or more away
  const keep = new Set(near);
  for (const r of near) for (const n of world.neighbours[r]) keep.add(n);
  for (const id in ROOMS) { if (near.has(id)) loadRoomTextures(id); else if (!keep.has(id)) unloadRoomTextures(id); }
  stars.visible = near.has('bridge');
  view.litKey = null; lightRooms();
}

let loaded = false;
THREE.DefaultLoadingManager.onLoad = () => { loaded = true; renderer.shadowMap.needsUpdate = true; loadingEl.classList.add('done'); };

// ---------- player ----------
const EYE = 1.45, TURN = THREE.MathUtils.degToRad(100), WALK = 1.7, PITCH = THREE.MathUtils.degToRad(-5);
const player = { x: 0, z: 0.6, yaw: 0, vTurn: 0, vWalk: 0, room: 'cryo' };
const keys = new Set();
const view = { mode: 'walk', tween: null, focus: null, walkPose: null, faceId: null };
const pose = () => ({ pos: camera.position.clone(), yaw: camera.rotation.y, pitch: camera.rotation.x });

function roomAt(x, z, prev = player.room) {
  const inside = (id, m = 0) => { const b = ROOMS[id].bounds; return x > b[0] - m && x < b[1] + m && z > b[2] - m && z < b[3] + m; };
  if (prev && inside(prev)) return prev;
  for (const id in ROOMS) if (inside(id)) return id;
  return prev;
}
function facingOf(room, wall) {
  const r = ROOMS[room], k = r.kOfWall(wall);
  const d = [[0, -1], [1, 0], [0, 1], [-1, 0]][k], c = Math.cos(r.rot), s = Math.sin(r.rot);
  return [d[0] * c + d[1] * s, -d[0] * s + d[1] * c];
}
function yawOf(fx, fz) { return Math.atan2(-fx, -fz); }

function place(room, wall) {
  const [fx, fz] = facingOf(room, wall), o = ROOMS[room].origin;
  player.x = o.x - fx * 0.6; player.z = o.z - fz * 0.6; player.yaw = yawOf(fx, fz);
  player.vTurn = player.vWalk = 0;
  endFocusImmediately();
  for (const d of world.doors) { d.target = d.open = 0; for (const s of d.slabs) s.obj.position.copy(s.base); }
  setRoom(room);
  camera.position.set(player.x, EYE, player.z); camera.rotation.set(PITCH, player.yaw, 0);
}
function setRoom(room) {
  if (player.room === room && view.shadowRoom === room) return;
  const changed = view.shadowRoom !== undefined;
  player.room = room; view.shadowRoom = room;
  Engine._state.currentRoom = room;
  showRooms(room);
  shadowsFor(room);
  if (changed && gameScreen.classList.contains('active')) Engine._triggerSave();
}
function currentWall() {
  const r = ROOMS[player.room], fx = -Math.sin(player.yaw), fz = -Math.cos(player.yaw);
  const c = Math.cos(-r.rot), s = Math.sin(-r.rot), lx = fx * c + fz * s, lz = -fx * s + fz * c;
  const k = Math.abs(lx) > Math.abs(lz) ? (lx > 0 ? 1 : 3) : (lz > 0 ? 2 : 0);
  return r.wallOfK(k);
}

// ---------- collision: rooms, the doorway while open, furniture ----------
function collide(nx, nz) {
  const areas = Object.values(world.rects);
  for (const d of world.doors) if (d.open > 0.85) areas.push(d.pass);
  let best = null, bd = Infinity;
  for (const [x0, x1, z0, z1] of areas) {
    const cx = THREE.MathUtils.clamp(nx, x0, x1), cz = THREE.MathUtils.clamp(nz, z0, z1);
    const d = (cx - nx) ** 2 + (cz - nz) ** 2;
    if (d < bd) { bd = d; best = [cx, cz]; }
  }
  [nx, nz] = best;
  const R = 0.26;
  for (const o of world.obstacles) {
    if (o.room && o.room !== player.room) continue;
    if (o.r !== undefined) {
      const dx = nx - o.x, dz = nz - o.z, d = Math.hypot(dx, dz), min = o.r + R;
      if (d < min && d > 1e-5) { nx = o.x + dx / d * min; nz = o.z + dz / d * min; }
    } else {
      const x0 = o.minX - R, x1 = o.maxX + R, z0 = o.minZ - R, z1 = o.maxZ + R;
      if (nx > x0 && nx < x1 && nz > z0 && nz < z1) {
        const pen = [nx - x0, x1 - nx, nz - z0, z1 - nz], m = Math.min(...pen);
        if (m === pen[0]) nx = x0; else if (m === pen[1]) nx = x1; else if (m === pen[2]) nz = z0; else nz = z1;
      }
    }
  }
  return [nx, nz];
}

function updateWalk(dt) {
  const turnIn = (keys.has('ArrowLeft') ? 1 : 0) - (keys.has('ArrowRight') ? 1 : 0);
  const walkIn = (keys.has('ArrowUp') ? 1 : 0) - (keys.has('ArrowDown') ? 1 : 0);
  const k = 1 - Math.exp(-dt * 10);
  player.vTurn += (turnIn * TURN - player.vTurn) * k;
  player.vWalk += (walkIn * WALK * (walkIn < 0 ? 0.7 : 1) - player.vWalk) * k;
  player.yaw += player.vTurn * dt;
  const fx = -Math.sin(player.yaw), fz = -Math.cos(player.yaw);
  let nx = player.x + fx * player.vWalk * dt, nz = player.z + fz * player.vWalk * dt;
  // walking at an open doorway: ease into line with it so you don't snag on the frame
  for (const d of world.doors) {
    if (d.open < 0.3 || player.vWalk < 0.05) continue;
    const rx = nx - d.centre.x, rz = nz - d.centre.z;
    const along = rx * d.normal.x + rz * d.normal.z, side = rx * d.tangent.x + rz * d.tangent.z;
    const facing = fx * d.normal.x + fz * d.normal.z;
    if (Math.abs(along) < 1.3 && Math.abs(side) < 0.9 && Math.abs(facing) > 0.6 && Math.sign(facing) === -Math.sign(along || -facing)) {
      const k = Math.min(1, dt * 4) * side; nx -= d.tangent.x * k; nz -= d.tangent.z * k;
    }
  }
  [player.x, player.z] = collide(nx, nz);
  setRoom(roomAt(player.x, player.z));
  const bob = Math.sin(performance.now() / 160) * 0.006 * Math.min(1, Math.abs(player.vWalk));
  camera.position.set(player.x, EYE + bob, player.z);
  camera.rotation.set(PITCH, player.yaw, 0);
  return Math.abs(player.vTurn) > 0.01 || Math.abs(player.vWalk) > 0.01;
}

// ---------- doors: a click opens one; it closes again once you've walked on ----------
let lastDoorSfx = -1e9;
function openDoor(d) {
  if (d.target === 1) return;
  d.target = 1; d.openedFrom = player.room;
  if (performance.now() - lastDoorSfx > 600) { GameAudio.playDoorOpen(); lastDoorSfx = performance.now(); }
}
function inPass(d) { const [x0, x1, z0, z1] = d.pass; return player.x > x0 - 0.1 && player.x < x1 + 0.1 && player.z > z0 - 0.1 && player.z < z1 + 0.1; }
function updateDoors(dt) {
  let moving = false;
  for (const d of world.doors) {
    // close behind you once you're through (or once you've walked well away from it)
    if (d.target === 1 && view.mode !== 'auto' && !inPass(d)) {
      const dist = Math.hypot(camera.position.x - d.centre.x, camera.position.z - d.centre.z);
      if ((player.room !== d.openedFrom && d.rooms.includes(player.room) && dist > 1.2) || dist > 5.5) d.target = 0;
    }
    if (d.open === d.target) continue;
    d.open = d.target > d.open ? Math.min(1, d.open + dt / 0.9) : Math.max(0, d.open - dt / 0.9);
    const e = d.open < 0.5 ? 2 * d.open * d.open : 1 - (-2 * d.open + 2) ** 2 / 2;
    for (const s of d.slabs) s.obj.position.copy(s.base).addScaledVector(s.axis, e);
    moving = true;
  }
  if (moving) lightRooms();
  return moving;
}

// ---------- tweens: zoom in/out, snap turns, walking through doors ----------
const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
function tweenTo(to, dur, done, path = null) {
  const from = pose();
  let dy = to.yaw - from.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
  view.tween = { from, to: { ...to, yaw: from.yaw + dy }, t: 0, dur, done, path };
}
function updateTween(dt) {
  const tw = view.tween; if (!tw) return false;
  tw.t = Math.min(1, tw.t + dt / tw.dur);
  const e = tw.path ? tw.t : ease(tw.t);
  if (tw.path) {
    const p = tw.path.getPointAt(ease(tw.t)); camera.position.set(p.x, EYE, p.z);
    player.x = p.x; player.z = p.z; setRoom(roomAt(p.x, p.z));
  } else camera.position.lerpVectors(tw.from.pos, tw.to.pos, e);
  const ye = tw.path ? Math.min(1, ease(tw.t) * 1.6) : e;
  camera.rotation.set(THREE.MathUtils.lerp(tw.from.pitch, tw.to.pitch, e), THREE.MathUtils.lerp(tw.from.yaw, tw.to.yaw, ye), 0);
  if (tw.t >= 1) { view.tween = null; tw.done && tw.done(); }
  return true;
}

// where the camera goes to look at a hotspot (or a screen, filling most of the view)
function clearOf(pos, c) {                        // camera spot not inside furniture (other than the target)
  for (const o of world.obstacles) {
    if (o.r !== undefined) {
      if (Math.hypot(c.x - o.x, c.z - o.z) < o.r + 0.02) continue;
      if (Math.hypot(pos.x - o.x, pos.z - o.z) < o.r + 0.12) return false;
    } else {
      const inC = c.x > o.minX - 0.1 && c.x < o.maxX + 0.1 && c.z > o.minZ - 0.1 && c.z < o.maxZ + 0.1;
      if (inC) continue;
      if (pos.x > o.minX - 0.12 && pos.x < o.maxX + 0.12 && pos.z > o.minZ - 0.12 && pos.z < o.maxZ + 0.12 && pos.y < 2.0) return false;
    }
  }
  return true;
}
function focusPose(rect0, obj, { face = false, pitch = null, view = null } = {}) {
  const rect = { ...rect0, ...(view || {}) };
  obj.updateWorldMatrix(true, false);
  const c = new THREE.Vector3(rect.cx, rect.cy, rect.z).applyMatrix4(obj.matrixWorld);
  const n0 = new THREE.Vector3(0, 0, 1).transformDirection(obj.matrixWorld);
  const fill = rect.fill || (face ? 0.9 : 0.6);
  const w = face ? rect.w : Math.max(rect.w, 0.55), h = face ? rect.h : Math.max(rect.h, 0.42);
  const tv = Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2), th = tv * camera.aspect;
  const d = Math.max(w / (2 * th * fill), h / (2 * tv * (face ? 0.86 : fill)));
  let p = pitch !== null ? pitch : face ? 0 : rect.cy < 0.75 ? -40 : rect.cy < 1.1 ? -22 : 0;
  p = THREE.MathUtils.degToRad(p);
  const b = ROOMS[roomAt(c.x + n0.x * 0.05, c.z + n0.z * 0.05)].bounds;
  let best = null;
  // straight on if possible, otherwise swing round a little to keep out of the furniture
  for (const a of face ? [0] : [0, 20, -20, 35, -35, 50, -50]) {
    const n = n0.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), THREE.MathUtils.degToRad(a));
    const pos = c.clone().addScaledVector(n, d * Math.cos(p)).add(new THREE.Vector3(0, -d * Math.sin(p), 0));
    pos.x = THREE.MathUtils.clamp(pos.x, b[0] + 0.12, b[1] - 0.12); pos.z = THREE.MathUtils.clamp(pos.z, b[2] + 0.12, b[3] - 0.12);
    pos.y = THREE.MathUtils.clamp(pos.y, 0.35, 2.3);
    const look = c.clone().sub(pos);
    const cand = { pos, yaw: Math.atan2(-look.x, -look.z), pitch: Math.atan2(look.y, Math.hypot(look.x, look.z)) };
    if (!best) best = cand;
    if (face || clearOf(pos, c)) return cand;
  }
  return best;
}

function zoomTo(key, target, done) {
  if (view.mode === 'walk') view.walkPose = { pos: new THREE.Vector3(player.x, EYE, player.z), yaw: player.yaw, pitch: PITCH };
  view.mode = 'moving'; view.focus = key;
  document.body.classList.add('zoomed');
  hideHover();
  tweenTo(target, 0.9, () => { view.mode = 'focused'; done && done(); });
}
function exitZoom() {
  if (view.mode !== 'focused' && view.mode !== 'moving') return;
  if (Engine._state.activeCloseup) Engine.closeCloseup();
  view.mode = 'moving'; view.focus = null;
  tweenTo(view.walkPose, 0.8, () => {
    view.mode = 'walk'; player.vTurn = player.vWalk = 0; keys.clear();
    document.body.classList.remove('zoomed');
    Engine._triggerSave();
  });
}
function endFocusImmediately() {
  view.tween = null; view.mode = 'walk'; view.focus = null; view.faceId = null;
  document.body.classList.remove('zoomed');
  closeupEl.classList.remove('face-mode', 'flat-mode', 'shown');
}

// walk through an open door into the room on the other side
function walkThroughDoor(d) {
  if (view.mode === 'auto') return;
  if (view.mode !== 'walk') endFocusImmediately();
  const from = player.room, to = d.rooms[0] === from ? d.rooms[1] : d.rooms[0];
  const s = d.rooms[0] === from ? 1 : -1, n = d.normal, c = d.centre, h = d.depth / 2;
  const at = (k) => new THREE.Vector3(c.x + n.x * s * k, 0, c.z + n.z * s * k);
  const pts = [new THREE.Vector3(player.x, 0, player.z), at(-h - 0.95), at(h + 0.4), at(h + 1.15)];
  if (Math.hypot(pts[0].x - pts[1].x, pts[0].z - pts[1].z) < 0.2) pts.shift();
  const path = new THREE.CatmullRomCurve3(pts, false, 'centripetal');
  openDoor(d);
  view.mode = 'auto'; hideHover();
  tweenTo({ pos: null, yaw: yawOf(n.x * s, n.z * s), pitch: PITCH }, Math.max(1.6, path.getLength() / 1.3), () => {
    player.yaw = camera.rotation.y; view.mode = 'walk'; keys.clear(); player.vTurn = player.vWalk = 0;
    setRoom(to); Engine._triggerSave();
  }, path);
}
// gotoRoom (scenes.js): through the door that joins this room to that one
function walkThrough(room) {
  const d = world.doors.find((q) => q.rooms.includes(room) && q.rooms.includes(player.room));
  if (d) walkThroughDoor(d);
}

// ---------- close-ups ----------
// Screens: the camera fills the view with the 3D screen and the 2D game's
// interactive UI (a 1920x1080 layer in close-up coordinates) is mapped onto it.
// Everything else (combination lock, workbench): the close-up art fades in.
function faceRect(id) { const f = world.faces[id]; return { cx: f.cx, cy: f.cy, w: f.w, h: f.h, z: f.z }; }
function showCloseup(id, remount, mount) {
  const f = world.faces[id];
  if (remount) { mount(); if (f) placeFaceUI(); return; }
  if (f) {
    const key = 'face:' + id;
    const go = () => { view.faceId = id; mount(); closeupEl.classList.add('face-mode'); placeFaceUI(); };
    if (view.focus === key && view.mode === 'focused') go();
    else zoomTo(key, focusPose(faceRect(id), f.obj, { face: true }), go);
  } else {
    mount();
    closeupEl.classList.add('flat-mode');
    requestAnimationFrame(() => closeupEl.classList.add('shown'));
  }
}
function closeupClosed() {
  view.faceId = null;
  closeupEl.classList.remove('face-mode', 'flat-mode', 'shown');
  closeupHtml.style.transform = '';
}
function placeFaceUI() {
  if (!view.faceId) return;
  const f = world.faces[view.faceId]; f.obj.updateWorldMatrix(true, false);
  const pts = [[-1, 1], [1, 1], [1, -1], [-1, -1]].map(([sx, sy]) =>
    new THREE.Vector3(f.cx + sx * f.w / 2, f.cy + sy * f.h / 2, f.z).applyMatrix4(f.obj.matrixWorld).project(camera));
  const xs = pts.map((p) => (p.x + 1) / 2 * STAGE_W), ys = pts.map((p) => (1 - p.y) / 2 * STAGE_H);
  view.faceRect = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
  const [ax, ay, aw, ah] = f.art;
  const kx = (Math.max(...xs) - Math.min(...xs)) / aw, ky = (Math.max(...ys) - Math.min(...ys)) / ah;
  closeupHtml.style.transform = `matrix(${kx}, 0, 0, ${ky}, ${Math.min(...xs) - ax * kx}, ${Math.min(...ys) - ay * ky})`;
}

// ---------- pointer: hover labels, clicks ----------
const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(9, 9);
let mouse = { x: 0, y: 0, inside: false }, hovered = null, pointerDirty = false;
canvas.addEventListener('pointermove', (e) => {
  const r = canvas.getBoundingClientRect();
  ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
  mouse = { x: (e.clientX - r.left) / r.width * STAGE_W, y: (e.clientY - r.top) / r.height * STAGE_H, inside: true };
  pointerDirty = true;
});
canvas.addEventListener('pointerleave', () => { mouse.inside = false; ndc.set(9, 9); pointerDirty = true; });

const solids = [];
scene.traverse((o) => { if (o.isMesh && !o.userData.volume) solids.push(o); });
function activeHotspot(vol) { return vol.list.find((h) => Engine.visibleByFlags(h)) || null; }
function pick() {
  ray.setFromCamera(ndc, camera);
  let best = null;
  for (const h of ray.intersectObjects(world.volumes, false)) {
    const v = h.object.userData.volume;
    if (v.room !== player.room || !activeHotspot(v)) continue;
    best = h; break;
  }
  if (!best) return null;
  // nothing solid (apart from glass) in front of it
  for (const h of ray.intersectObjects(solids, false)) {
    if (h.object.userData.isGlass || !h.object.visible || h.object.material === M.hidden) continue;
    if (Array.isArray(h.object.material) ? false : h.object.material.visible === false) continue;
    if (h.distance < best.distance - 0.3) return null;
    break;
  }
  return best.object;
}
function hideHover() { hovered = null; hoverLabel.classList.remove('show'); canvas.classList.remove('hot'); }
function updateHover() {
  if (!mouse.inside || (view.mode !== 'walk' && view.mode !== 'focused') || view.faceId || closeupEl.classList.contains('shown')) return hideHover();
  const h = pick();
  hovered = h;
  canvas.classList.toggle('hot', !!h);
  if (h) {
    hoverLabel.textContent = activeHotspot(h.userData.volume).label;
    hoverLabel.style.transform = `translate(${mouse.x + 18}px, ${mouse.y + 20}px)`;
    hoverLabel.classList.add('show');
  } else hoverLabel.classList.remove('show');
}
canvas.addEventListener('click', () => {
  if (view.mode !== 'walk' && view.mode !== 'focused') return;
  if (view.faceId) {                               // at a screen: clicking off the screen steps back
    const r = view.faceRect;
    if (r && (mouse.x < r[0] || mouse.x > r[2] || mouse.y < r[1] || mouse.y > r[3])) exitZoom();
    return;
  }
  updateHover();
  if (!hovered) {
    if (view.mode === 'focused' && !Inventory.getEquipped()) exitZoom();
    else Engine.missClick();
    return;
  }
  activate(hovered);
});
function activate(mesh) {
  const vol = mesh.userData.volume, hs = activeHotspot(vol);
  if (!hs) return;
  const key = 'vol:' + world.volumes.indexOf(mesh);
  if (vol.cfg.door) {                               // doors: the first click opens, the next walks through
    if (view.mode === 'focused') exitZoom();
    const d = vol.cfg.door;
    if (d.target === 0) openDoor(d); else walkThroughDoor(d);
    return;
  }
  if (vol.cfg.zoom === false) { Engine.runHotspot(hs); return; }
  if (vol.face) {                                   // screens: zoom straight onto the screen
    const fk = 'face:' + vol.face;
    if (view.focus === fk && view.mode === 'focused') Engine.runHotspot(hs);
    else zoomTo(fk, focusPose(faceRect(vol.face), world.faces[vol.face].obj, { face: true }), () => Engine.runHotspot(hs));
    return;
  }
  if (view.focus === key && view.mode === 'focused') { Engine.runHotspot(hs); return; }
  const act = vol.cfg.delay ? () => setTimeout(() => Engine.runHotspot(hs), vol.cfg.delay) : () => Engine.runHotspot(hs);
  zoomTo(key, focusPose(vol.rect, vol.obj, { pitch: vol.cfg.pitch ?? null, view: vol.cfg.view }), act);
}

// ---------- keyboard ----------
const ARROWS = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'];
addEventListener('keydown', (e) => {
  if (!gameScreen.classList.contains('active')) return;
  if (e.target.closest && e.target.closest('input, textarea')) return;
  if (ARROWS.includes(e.key)) {
    e.preventDefault();
    if (view.mode === 'focused') { exitZoom(); return; }
    if (view.mode === 'walk') keys.add(e.key);
  }
  if (e.key === 'Escape' && (view.mode === 'focused' || Engine._state.activeCloseup)) exitZoom();
});
addEventListener('keyup', (e) => keys.delete(e.key));
addEventListener('blur', () => keys.clear());
$('closeup-down').addEventListener('click', () => exitZoom());
// the mouse steps back too: right-click anywhere, or click away from what you're looking at
addEventListener('contextmenu', (e) => {
  if (!gameScreen.classList.contains('active')) return;
  if (view.mode === 'focused' || view.mode === 'moving' || Engine._state.activeCloseup) { e.preventDefault(); exitZoom(); }
});

// ---------- loop ----------
let last = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - last) / 1000) * (window.__starlock?.timeScale || 1); last = now;
  if (!gameScreen.classList.contains('active')) return;
  let moved = view.tween ? updateTween(dt) : view.mode === 'walk' ? updateWalk(dt) : false;
  if (world.update(dt)) renderer.shadowMap.needsUpdate = true;
  if (updateDoors(dt)) { renderer.shadowMap.needsUpdate = true; moved = true; }
  if (moved || pointerDirty) { updateHover(); pointerDirty = false; }
  if (view.faceId) placeFaceUI();
  renderer.render(scene, camera);
}
requestAnimationFrame(frame);

// ---------- hook up to the engine ----------
place('cryo', 0);
Engine._attachView({
  place, walkThrough, showCloseup, closeupClosed,
  sync() { world.sync(has); renderer.shadowMap.needsUpdate = true; pointerDirty = true; },
  currentRoom: () => player.room,
  currentWall,
  doorSfxPlayed() { lastDoorSfx = performance.now(); },
  setDebug: (on) => world.setDebug(on),
});

// exposed for testing in the console
window.__starlock = {
  probe(x, y) {
    ray.setFromCamera(new THREE.Vector2(x, y), camera);
    return ray.intersectObjects(scene.children, true).slice(0, 6).map((h) => {
      const m = Array.isArray(h.object.material) ? h.object.material[0] : h.object.material;
      return [h.object.geometry.type, +h.distance.toFixed(3), (m.map?.source?.data?.src || '').split('/').pop(), h.object.visible, m.visible];
    });
  },
  clickHotspot(id) { const m = world.volumes.find((v) => v.userData.volume.list.some((h) => h.id === id)); if (m) activate(m); return !!m; },
  scene, camera, player, renderer, world, view, keys, zoomTo, exitZoom, focusPose, walkThrough, walkThroughDoor, openDoor, place, ROOMS, LAB_X };
