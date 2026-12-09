// Starlock — Cryo Sleep Bay (room 03), textured with the original 2D art.
//
// Each wall uses its own painting (Images/Cryo_Room_N.jpg → textures/art/cryo_wall*.jpg,
// built by tools/extract_art.py) and every wall-mounted part sits where it is
// painted, so it picks up its own pixels. Hotspot behaviour comes from
// js/scenes.js; HS below only says where each hotspot's click volume is.
import * as THREE from 'three';
import { artMat, aBox, aCyl, aCard, aInflated, boxUV, planarUV } from './art.js';
import { W, H, X, Y, WALL, BAYS, GAP, wallGroup, tiled, plateWall, panelsAt, platePanel, plateDoor, floorAndCeiling, reader, jambs, doorSlab } from './kit.js';

// ---------------------------------------------------------------- objects
function locker(cropName, M, { w = 0.70, h = 2.18, d = 0.44 } = {}) {
  const g = new THREE.Group();
  const L = artMat(cropName, { roughness: 0.55, metalness: 0.4 });
  const S = tiled('cryo_locker_inner'), o = { side: S, tile: 0.45 };
  const R = [-w / 2, 0, w, h];
  const y = (py) => (986 - py) * h / 814;
  aBox(w - 0.1, h, 0.02, 0, 0, 0, L, R, g);
  for (const s of [-1, 1]) {
    aBox(0.05, h, d, s * (w / 2 - 0.025), 0, 0, L, R, g, o);
    aBox(0.012, h - 0.3, d - 0.04, s * (w / 2 - 0.056), 0.14, 0.01, S, R, g, o);
  }
  aBox(w, h - y(228), d, 0, y(228), 0, L, R, g, o);
  aBox(w - 0.06, y(315) - y(335), d - 0.02, 0, y(335), 0, L, R, g, o);
  aBox(w - 0.06, y(790) - y(805), d - 0.02, 0, y(805), 0, L, R, g, o);
  aBox(w, y(935), d, 0, 0, 0, L, R, g, o);
  for (const yy of [y(228) - 0.008, y(335) - 0.008]) {
    const s = new THREE.Mesh(new THREE.BoxGeometry(w - 0.16, 0.006, 0.03), M.lampSoft);
    s.position.set(0, yy, d - 0.12); g.add(s);
  }
  return g;
}

// Footlocker, hollow: four walls and a floor with the lid hinged at the back.
// Textures come from the remastered chest art (tools/extract_lab.py): lid band and
// front from the closed picture, the front while open, the foam lid lining and the
// inside walls from the open picture, metal sides from the front panel.
const IN_CHEST = { '002': 'coded_message', '003': 'metal_shears', '004': 'schematic_1' };
function faceBox(w, h, d, mats, planar = [4]) {
  const geo = new THREE.BoxGeometry(w, h, d);
  const orig = geo.attributes.uv.clone();
  boxUV(geo, 0.3);
  for (const f of planar) for (let v = f * 4; v < f * 4 + 4; v++) geo.attributes.uv.setXY(v, orig.getX(v), orig.getY(v));
  const m = new THREE.Mesh(geo, mats); m.castShadow = m.receiveShadow = true;
  return m;
}
export function chest(k, { w = 0.84, h = 0.46, d = 0.45 } = {}) {
  const g = new THREE.Group();
  const mat = (n, o = {}) => artMat(`cryo_chest${k}_${n}`, { roughness: 0.5, metalness: 0.45, ...o });
  const tiledM = (n, e = 0) => { const m = artMat(`cryo_chest${k}_${n}`, { roughness: 0.6, metalness: 0.4, emissive: e }); for (const t of [m.map, m.normalMap]) if (t) t.wrapS = t.wrapT = THREE.MirroredRepeatWrapping; return m; };
  const side = tiledM('side'), inner = tiledM('inner', 0.25);      // a little glow so the inside isn't pitch black
  const frontShut = mat('bodyc'), frontOpen = mat('body'), lidFront = mat('lid'), foam = mat('foam', { roughness: 0.9, metalness: 0.05 });
  const hl = h * 0.25, hb = h - hl, t = 0.035;
  const add = (m, x, y, z) => { m.position.set(x, y, z); g.add(m); return m; };
  //                               +x     -x     +y     -y     +z     -z
  const front = add(faceBox(w, hb, t, [side, side, side, side, frontShut, inner]), 0, hb / 2, d / 2 - t / 2);
  add(faceBox(w, hb, t, [side, side, side, side, inner, side], []), 0, hb / 2, -d / 2 + t / 2);
  add(faceBox(t, hb, d - 2 * t, [inner, side, side, side, side, side], []), -w / 2 + t / 2, hb / 2, 0);
  add(faceBox(t, hb, d - 2 * t, [side, inner, side, side, side, side], []), w / 2 - t / 2, hb / 2, 0);
  add(faceBox(w - 2 * t, t, d - 2 * t, [inner, inner, inner, side, inner, inner], []), 0, t / 2, 0);
  const pivot = new THREE.Group(); pivot.position.set(0, hb, -d / 2); g.add(pivot);
  const lid = faceBox(w, hl, d, [side, side, side, foam, lidFront, side], [3, 4]);
  lid.position.set(0, hl / 2, d / 2); pivot.add(lid);
  g.userData = { lid: pivot, open: 0, target: 0, angle: 100, front, frontShut, frontOpen };
  // what's inside: the item's own icon lying in the bottom, until you take it
  const item = IN_CHEST[k];
  if (item) {
    const tex = new THREE.TextureLoader().load(STARLOCK_DATA.ITEMS[item].icon);
    tex.colorSpace = THREE.SRGBColorSpace;
    const card = new THREE.Mesh(new THREE.PlaneGeometry(0.26, 0.26),
      new THREE.MeshStandardMaterial({ map: tex, emissiveMap: tex, emissive: 0xffffff, emissiveIntensity: 0.6, transparent: true, alphaTest: 0.4, roughness: 0.7 }));
    card.rotation.x = -Math.PI / 2 + 0.35; card.position.set(0, t + 0.06, 0.0);
    g.add(card); g.userData.item = { id: item, card };
  }
  return g;
}

const SUIT_ASPECT = 0.371;    // cryo_pod_suit.png width / height (printed by tools/extract_art.py)
function box3(w, h, d, x, y, z, mat, parent) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(x, y + h / 2, z); parent.add(m); return m;
}

// Cryo pod (painting crop 400 x 787 px = 0.952 x 2.0 m). Pod 4 has a clear
// glass door that swings round into the shell when the pod is opened.
function pod(cropName, M, { glass = false, occupant = false } = {}) {
  const g = new THREE.Group();
  const Pm = artMat(cropName, { roughness: 0.45, metalness: 0.5 });
  const Pin = artMat(cropName, { roughness: 0.55, metalness: 0.3, side: THREE.BackSide });
  const R = [-0.476, 0, 0.952, 2.0];
  const open = THREE.MathUtils.degToRad(52);
  aCyl(0.46, 0.46, 0.30, 0, Pm, R, g);
  aCyl(0.43, 0.44, 0.06, 0.30, Pm, R, g);
  const fl = new THREE.Mesh(new THREE.CylinderGeometry(0.39, 0.39, 0.01, 40), M.trimDark);
  fl.position.y = 0.36; fl.receiveShadow = true; g.add(fl);
  aCyl(0.42, 0.42, 1.46, 0.36, Pm, R, g, { open: true, ts: open, tl: Math.PI * 2 - open * 2 });
  aCyl(0.40, 0.40, 1.46, 0.36, Pin, R, g, { open: true, ts: open, tl: Math.PI * 2 - open * 2 });
  for (const s of [-1, 1]) aBox(0.05, 1.46, 0.05, s * 0.335, 0.36, 0.23, Pm, R, g);
  aCyl(0.44, 0.44, 0.18, 1.82, Pm, R, g);
  const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.01, 0.05), M.lampSoft);
  lamp.position.set(0, 1.81, -0.2); g.add(lamp);
  g.userData = { open: 0, target: 0 };
  if (glass) {
    const door = new THREE.Group(); g.add(door);            // rotates about the pod axis
    const gl = aCyl(0.415, 0.415, 1.46, 0.36, M.glass, R, door, { open: true, ts: -open - 0.05, tl: open * 2 + 0.1, shadow: false });
    gl.castShadow = false; gl.userData.isGlass = true; gl.renderOrder = 2;
    box3(0.01, 1.46, 0.01, 0, 0.36, 0.41, M.trimDark, door);
    for (const yy of [0.37, 1.8]) {
      const r = new THREE.Mesh(new THREE.TorusGeometry(0.416, 0.008, 6, 48, open * 2 + 0.1), M.trimDark);
      r.rotation.set(Math.PI / 2, 0, Math.PI / 2 - open - 0.05); r.position.y = yy; door.add(r);
    }
    g.userData.door = door;
  }
  if (occupant) {
    const sh = 1.40, sw = sh * SUIT_ASPECT;
    const s = aInflated('cryo_pod_suit', sw, sh, 0.12);
    s.position.set(0, 0.37, -0.04); g.add(s);
    const cold = new THREE.PointLight(0x9fd0ff, 0.6, 1.6, 2);
    cold.position.set(0, 1.7, 0.15); g.add(cold);
    g.userData.occupant = s;
  }
  return g;
}

function hose(points) {
  const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)), false, 'catmullrom', 0.2);
  const len = curve.getLength();
  const geo = new THREE.TubeGeometry(curve, Math.ceil(len * 30), 0.045, 12);
  const uv = geo.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * len / 1.8);
  const m = new THREE.Mesh(geo, artMat('cryo_hose', { roughness: 0.6, metalness: 0.2, repeat: [1, 1] }));
  m.castShadow = m.receiveShadow = true;
  return m;
}

// ---------------------------------------------------------------- click volumes
// Per wall: hotspot id (js/scenes.js) → where it is in 3D.
//   box: [x0, x1, y0, y1, z0, z1] in wall space;  otherwise the painted rect
//   at depth p, from z0 to z1.  zoom: false = act without zooming in.
//   face: the close-up whose UI is laid over this object's screen.
const chestBox = (x) => ({ box: [x - 0.43, x + 0.43, 0, 0.47, 0.13, 0.59], pitch: -60, view: { cy: 0.2 } });
const podBox = (x) => ({ box: [x - 0.47, x + 0.47, 0, 2.0, 0.03, 0.97], view: { cy: 1.12, h: 1.45, fill: 0.95 } });
export const CRYO_HS = [
  { terminal: { face: 'cryo_terminal', z1: 0.1 }, eva_suit: { box: [1.035, 1.735, 0, 2.18, 0, 0.46] } },
  { lab_door_locked: { zoom: false, z1: 0.07 }, lab_door_open: { zoom: false, z1: 0.07 }, lab_keycard_reader: { z1: 0.06 },
    chest2_001: chestBox(-1.48), chest2_002: chestBox(1.52), foil_jacket: { z1: 0.12 } },
  { pod1: podBox(-1.48), pod2: podBox(-0.555), pod3: podBox(0.37), pod4: podBox(1.295), pod4_open_search: podBox(1.295),
    pod4_open_searched: podBox(1.295), wiring_box: { box: [2.12, 2.44, 0.44, 0.88, 0, 0.16] } },
  { shuttle_door: { zoom: false, z1: 0.07 }, chest4_003: chestBox(-1.49), chest4_004: chestBox(1.50) },
];

// ================================================================= room
export function buildCryo(root, M) {
  const lights = [], obstacles = [], animated = [], walls = [];
  const blockRect = (wall, x0, x1, z0, z1) => {
    wall.updateWorldMatrix(true, false);
    const pts = [[x0, z0], [x1, z0], [x0, z1], [x1, z1]].map(([x, z]) => new THREE.Vector3(x, 0, z).applyMatrix4(wall.matrixWorld));
    obstacles.push({ minX: Math.min(...pts.map((p) => p.x)), maxX: Math.max(...pts.map((p) => p.x)), minZ: Math.min(...pts.map((p) => p.z)), maxZ: Math.max(...pts.map((p) => p.z)) });
  };
  const blockCircle = (wall, x, z, r) => {
    wall.updateWorldMatrix(true, false);
    const p = new THREE.Vector3(x, 0, z).applyMatrix4(wall.matrixWorld);
    obstacles.push({ x: p.x, z: p.z, r });
  };
  const faces = {}, chests = {};
  const placeChest = (wall, cropName, x, key) => {
    const c = chest(key); c.position.set(x, 0, 0.355); wall.add(c);
    animated.push(c); chests[key] = c;
    blockRect(wall, x - 0.42, x + 0.42, 0.13, 0.58);
  };

  floorAndCeiling(root, M, 'cryo');

  // ---------------- WALL 1 — terminal + crew lockers ----------------
  {
    const w = wallGroup(0, root); walls.push(w);
    const Pm = artMat('cryo_wall1', { roughness: 0.58, metalness: 0.35 });
    plateWall(w, Pm, M, lights);
    platePanel(0, X(1200) - X(720), Y(205), Y(835), Pm, w);
    // terminal: the close-up art on a bezel box with the close-up's proportions,
    // so the 2D terminal UI lines up exactly when the camera zooms in
    const th = Y(338) - Y(574), tw = th * 1833 / 960, tx = (X(1182) + X(741)) / 2, ty = Y(574);
    const T = artMat('cryo_terminal', { roughness: 0.35, metalness: 0.4, emissive: 0.3 });
    aBox(tw, th, 0.06, tx, ty, 0.03, T, [tx - tw / 2, ty, tw, th], w);
    faces.cryo_terminal = { obj: w, cx: tx, cy: ty + th / 2, z: 0.091, w: tw, h: th, art: [52, 55, 1833, 960] };
    [-2.09, -1.385, 1.385, 2.09].forEach((x, i) => {
      const L = locker(['cryo_locker1', 'cryo_locker2', 'cryo_locker4', 'cryo_locker4'][i], M); L.position.set(x, 0, 0); w.add(L);
      blockRect(w, x - 0.35, x + 0.35, 0, 0.46);
      if (i === 2) {
        const suit = aInflated('cryo_suit', 0.55, 1.195, 0.09);
        suit.position.set(-0.03, 1.10 - 1.195 / 2, 0.19); L.add(suit);
        aCard('cryo_helmet', 0.231, 0.204, -0.172, 1.897, 0.22, L);
      }
    });
    blockRect(w, -W / 2, W / 2, 0, 0.13);
  }

  // ---------------- WALL 2 — Science Lab door (the sliding door is built in world.js) ----------------
  let labReader;
  {
    const w = wallGroup(1, root); walls.push(w);
    const Pm = artMat('cryo_wall2', { roughness: 0.58, metalness: 0.35 });
    plateWall(w, Pm, M, lights, { door: 'open' });
    panelsAt([-1.646, 1.646], Pm, w);
    plateDoor(Pm, w, { open: true });
    labReader = reader(w, Pm, M);
    aBox(X(547) - X(205), Y(322) - Y(392), 0.05, (X(205) + X(547)) / 2, Y(392), 0, artMat('cryo_rack', { roughness: 0.5, metalness: 0.5 }), [X(205), Y(392), X(547) - X(205), Y(322) - Y(392)], w);
    const jk = aCard('cryo_jacket', X(532) - X(362), Y(378) - Y(678), (X(362) + X(532)) / 2, (Y(378) + Y(678)) / 2, 0.065, w);
    jk.material.roughness = 0.35; jk.material.metalness = 0.7;
    placeChest(w, 'cryo_chest001', -1.48, '001');
    placeChest(w, 'cryo_chest002', 1.52, '002');
    blockRect(w, -W / 2, -0.5, 0, 0.13); blockRect(w, 0.5, W / 2, 0, 0.13);
  }

  // ---------------- WALL 3 — cryo pods ----------------
  let pod4, wirebox;
  {
    const w = wallGroup(2, root); walls.push(w);
    const Pm = artMat('cryo_wall3', { roughness: 0.58, metalness: 0.35 });
    plateWall(w, Pm, M, lights);
    panelsAt(BAYS, Pm, w);
    [-1.48, -0.555, 0.37, 1.295].forEach((x, i) => {
      const p = pod(i === 3 ? 'cryo_pod3' : `cryo_pod${i + 1}`, M, { glass: i === 3, occupant: i === 3 });
      p.position.set(x, 0, 0.5); w.add(p);
      blockCircle(w, x, 0.5, 0.47);
      if (i === 3) { pod4 = p; animated.push(p); }
    });
    wirebox = aBox(0.30, 0.41, 0.1, 2.28, 0.455, 0, artMat('cryo_wirebox', { roughness: 0.5, metalness: 0.45 }), [2.13, 0.455, 0.30, 0.41], w);
    w.add(hose([[2.3, 2.44, 0.13], [2.3, 1.6, 0.13], [2.29, 0.9, 0.13], [2.28, 0.87, 0.1]]));
    w.add(hose([[2.28, 0.45, 0.1], [2.3, 0.3, 0.14], [2.25, 0.07, 0.3], [2.0, 0.06, 0.45], [1.76, 0.08, 0.5]]));
    w.add(hose([[-1.94, 0.08, 0.5], [-2.2, 0.06, 0.45], [-2.33, 0.06, 0.25], [-2.4, 0.07, 0.12]]));
    blockRect(w, -W / 2, W / 2, 0, 0.13);
    blockRect(w, 2.1, 2.44, 0, 0.3);
  }

  // ---------------- WALL 4 — Shuttle Bay door ----------------
  let bayDoor;
  {
    const w = wallGroup(3, root); walls.push(w);
    const Pm = artMat('cryo_wall4', { roughness: 0.58, metalness: 0.35 });
    plateWall(w, Pm, M, lights, { door: 'open' });
    panelsAt([-1.646, 1.646], Pm, w);
    plateDoor(Pm, w, { open: true });
    jambs(w, M, GAP);
    const slab = doorSlab(M, Pm, M.trimDark);
    slab.group.position.z = -GAP / 2; w.add(slab.group);
    bayDoor = { slab: slab.group, wall: w };
    placeChest(w, 'cryo_chest003', -1.49, '003');
    placeChest(w, 'cryo_chest004', 1.50, '004');
    blockRect(w, -W / 2, -0.5, 0, 0.13); blockRect(w, 0.5, W / 2, 0, 0.13);
  }

  const wireA = wirebox.material, wireB = artMat('cryo_wirebox_b', { roughness: 0.5, metalness: 0.45 });

  // game state → props
  function sync(has) {
    chests['001'].userData.target = has('chest2_001_opened') ? 1 : 0;
    chests['002'].userData.target = has('chest2_002_opened') ? 1 : 0;
    chests['003'].userData.target = has('chest4_003_opened') ? 1 : 0;
    chests['004'].userData.target = has('chest4_004_opened') ? 1 : 0;
    for (const c of Object.values(chests)) if (c.userData.item) c.userData.item.card.visible = has('inchest_' + c.userData.item.id);
    pod4.userData.target = has('pod4_opened') ? 1 : 0;
    pod4.userData.occupant.visible = !has('bridge_door_unlocked');
    wirebox.material = has('pod4_wiring_repaired') ? wireB : wireA;
    labReader.set(has('lab_door_unlocked'));
  }

  // chest lids swing up, pod 4's glass door slides round into the shell
  function update(dt) {
    let moving = false;
    for (const c of animated) {
      const u = c.userData;
      if (u.open === u.target) continue;
      u.open = u.target > u.open ? Math.min(u.target, u.open + dt / 0.7) : Math.max(u.target, u.open - dt / 0.7);
      const e = u.open < 0.5 ? 4 * u.open ** 3 : 1 - (-2 * u.open + 2) ** 3 / 2;
      if (u.lid) u.lid.rotation.x = -e * THREE.MathUtils.degToRad(u.angle);
      if (u.front) u.front.material[4] = u.open > 0.03 ? u.frontOpen : u.frontShut;
      if (u.door) u.door.rotation.y = e * THREE.MathUtils.degToRad(150);
      moving = true;
    }
    return moving;
  }

  // clicking an item lying in an open chest takes it (3D only: the 2D game hands it over on opening)
  const extra = [];
  for (const [key, wall] of [['002', 1], ['003', 3], ['004', 3]]) {
    const c = chests[key], id = c.userData.item.id, x = c.position.x;
    // look straight down into the chest, then take the item
    extra.push({ wall, cfg: { box: [x - 0.38, x + 0.38, 0.02, 0.34, 0.16, 0.56], pitch: -80, delay: 500, view: { cy: 0.05, z: 0.355, w: 0.7, h: 0.5 } },
      hs: { id: 'take_' + id, label: STARLOCK_DATA.ITEMS[id].name, showIf: { all: ['inchest_' + id] }, action: { type: 'takeFromChest', item: id } } });
  }
  return { walls, lights, obstacles, faces, sync, update, hs: CRYO_HS, extra, bayDoor };
}
