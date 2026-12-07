// Starlock 3D — Cryo Sleep Bay (room 01), textured with the original 2D art.
//
// Each wall uses its own painting (Images/Cryo Room 1-4.png, built into
// textures/art/cryo_wall*.jpg by tools/extract_art.py). The painting spans
// the whole wall, ceiling line to floor line, and every wall-mounted part is
// placed where it appears in the painting, so it picks up its own pixels.
// Px → metre helpers X()/Y() convert painting coordinates to wall space.
// Hotspot text comes from js/scenes.js.
import * as THREE from 'three';
import { artMat, aBox, aPlane, aPipe, aExtrude, aCyl, aCard, aInflated, chamferRect, boxUV, planarUV } from './art.js';

export const ROOM = { W: 4.877, H: 2.438 }; // 16 ft x 16 ft x 8 ft
const { W, H } = ROOM;
const SX = W / 1800, SY = H / 842;               // painting crop x 60-1860, y 95-937
const X = (px) => (px - 960) * SX;
const Y = (py) => (937 - py) * SY;
const WALL = [-W / 2, 0, W, H];                   // whole-wall texture rect
const BAYS = [-1.646, 0, 1.646];
const PILASTERS = [-0.862, 0.862];

const CLOSEUP = {
  cryo_terminal: '../Images/closeups/Cryo%20Room%201%20Terminal%20Closeup.png',
  cryo_chest_combo: '../Images/closeups/Cryo%20Room%204%20Chest%20Closeup.png?v=2',
};

// Wall k: 0 = front (terminal), 1 = right (lab door), 2 = back (pods), 3 = left (shuttle door)
function wallGroup(k) {
  const g = new THREE.Group();
  const dirs = [[0, -1], [1, 0], [0, 1], [-1, 0]];
  g.position.set(dirs[k][0] * W / 2, 0, dirs[k][1] * W / 2);
  g.rotation.y = -k * Math.PI / 2;
  return g;
}

// ---------------------------------------------------------------- walls
function tiled(name) { const m = artMat(name, { roughness: 0.6, metalness: 0.4 }); for (const t of [m.map, m.normalMap]) if (t) t.wrapS = t.wrapT = THREE.RepeatWrapping; return m; }

function plateWall(w, P, M, lights, { door = false } = {}) {
  const S = tiled('cryo_metal_tile');
  aPlane(W, H, 0, H / 2, 0, P, WALL, w);                         // the painting itself
  aBox(W, 0.12, 0.06, 0, H - 0.12, 0, P, WALL, w, { side: S, tile: 0.6 });   // crown
  aPipe(-W / 2, W / 2, 2.29, 0.075, 0.016, P, WALL, w);           // top pipe run
  for (const px of PILASTERS) {
    aBox(0.21, 2.26, 0.08, px, 0, 0, P, WALL, w, { side: S, tile: 0.6 });
    aBox(0.27, 0.18, 0.12, px, 0, 0, P, WALL, w, { side: S, tile: 0.6 });   // flared foot
  }
  for (const s of [-1, 1]) aBox(0.15, 2.26, 0.06, s * (W / 2 - 0.075), 0, 0, P, WALL, w, { side: S, tile: 0.6 });
  const runs = [[-W / 2 + 0.15, -0.99], [0.99, W / 2 - 0.15]];
  if (!door) runs.push([-0.757, 0.757]);
  for (const [a, b] of runs) {
    aBox(b - a, 0.165, 0.06, (a + b) / 2, 0, 0, P, WALL, w, { side: S, tile: 0.6 });   // plinth
    aPipe(a, b, 0.229, 0.075, 0.018, P, WALL, w);                 // floor pipe
  }
  for (const bx of BAYS) {                                        // light fixtures
    aBox(0.36, 0.035, 0.09, bx, 2.195, 0, P, WALL, w, { side: S, tile: 0.6 });
    const strip = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.006, 0.05), M.lamp);
    strip.position.set(bx, 2.193, 0.05); w.add(strip);
    const s = new THREE.SpotLight(0xfff1de, 7, 0, 1.05, 0.85, 2);
    s.position.set(bx, 2.16, 0.2);
    s.target.position.set(bx, 0.7, -0.05);
    s.shadow.mapSize.set(1024, 1024);
    s.shadow.bias = -0.0004; s.shadow.normalBias = 0.02;
    s.shadow.camera.near = 0.05; s.shadow.camera.far = 7;
    w.add(s, s.target); lights.push(s);
  }
}

// Octagonal wall panel: raised frame + inner plate, both showing the painting
function platePanel(cx, pw, top, bottom, P, parent) {
  const h = top - bottom, cy = (top + bottom) / 2, S = tiled('cryo_metal_tile');
  aExtrude(chamferRect(pw - 0.1, h - 0.1, 0.16, cx, cy), 0.008, 0.003, 0, P, WALL, parent, [], S);
  aExtrude(chamferRect(pw, h, 0.2, cx, cy), 0.03, 0.01, 0, P, WALL, parent, [chamferRect(pw - 0.16, h - 0.16, 0.165, cx, cy)], S);
}

// Bulkhead door, measured from the painting: backing, raised frame, recessed slab
function plateDoor(P) {
  const g = new THREE.Group(), S = tiled('cryo_metal_tile');
  const ow = X(1198) - X(722), top = Y(203);
  aExtrude(chamferRect(ow, top, 0.22, 0, top / 2), 0.012, 0, 0, P, WALL, g);
  const hb = Y(930), ht = Y(245), hw = X(1158) - X(762);
  aExtrude(chamferRect(ow, top, 0.22, 0, top / 2), 0.055, 0.012, 0, P, WALL, g, [chamferRect(hw, ht - hb, 0.13, 0, (ht + hb) / 2)], S);
  const sb = Y(905), st = Y(282), sw = X(1122) - X(798);
  aExtrude(chamferRect(sw, st - sb, 0.09, 0, (st + sb) / 2), 0.03, 0.006, 0.012, P, WALL, g, [], S);
  return g;
}

// ---------------------------------------------------------------- objects
// Locker, front-mapped from its painting crop (x0..x1, y 172..986)
function locker(cropName, M, { w = 0.70, h = 2.18, d = 0.44 } = {}) {
  const g = new THREE.Group();
  const L = artMat(cropName, { roughness: 0.55, metalness: 0.4 });
  const S = tiled('cryo_locker_inner'), o = { side: S, tile: 0.45 };
  const R = [-w / 2, 0, w, h];
  const y = (py) => (986 - py) * h / 814;
  aBox(w - 0.1, h, 0.02, 0, 0, 0, L, R, g);                                  // back (shows the painted interior)
  for (const s of [-1, 1]) {
    aBox(0.05, h, d, s * (w / 2 - 0.025), 0, 0, L, R, g, o);                 // posts
    aBox(0.012, h - 0.3, d - 0.04, s * (w / 2 - 0.056), 0.14, 0.01, S, R, g, o); // inner sides
  }
  aBox(w, h - y(228), d, 0, y(228), 0, L, R, g, o);                          // header
  aBox(w - 0.06, y(315) - y(335), d - 0.02, 0, y(335), 0, L, R, g, o);       // upper shelf
  aBox(w - 0.06, y(790) - y(805), d - 0.02, 0, y(805), 0, L, R, g, o);       // lower shelf
  aBox(w, y(935), d, 0, 0, 0, L, R, g, o);                                   // plinth
  for (const yy of [y(228) - 0.008, y(335) - 0.008]) {
    const s = new THREE.Mesh(new THREE.BoxGeometry(w - 0.16, 0.006, 0.03), M.lampSoft);
    s.position.set(0, yy, d - 0.12); g.add(s);
  }
  return g;
}

// Footlocker chest: front from its painting, sides/top tiled from the same metal; lid opens
function chest(cropName, { w = 0.84, h = 0.46, d = 0.45 } = {}) {
  const g = new THREE.Group();
  const front = artMat(cropName, { roughness: 0.5, metalness: 0.45 });
  const side = artMat(cropName + '_side', { roughness: 0.65, metalness: 0.4, repeat: [0.5, 1.07] });   // 2x2 mirrored tile ≈ 0.56 x 0.26 m
  const mats = [side, side, side, side, front, side];
  const hb = h * 0.74, R = [-w / 2, 0, w, h];
  const make = (y0, y1) => {
    const geo = new THREE.BoxGeometry(w, y1 - y0, d).translate(0, (y0 + y1) / 2, 0);
    const front = planarUV(geo.clone(), R).attributes.uv;
    boxUV(geo, 0.28);
    const n = geo.attributes.normal, uv = geo.attributes.uv;
    for (let i = 0; i < n.count; i++) if (n.getZ(i) > 0.5) uv.setXY(i, front.getX(i), front.getY(i));
    return geo;
  };
  const body = new THREE.Mesh(make(0, hb), mats); body.castShadow = body.receiveShadow = true; g.add(body);
  const inside = new THREE.Mesh(new THREE.PlaneGeometry(w - 0.06, d - 0.06).rotateX(-Math.PI / 2).translate(0, hb + 0.001, 0),
    new THREE.MeshStandardMaterial({ color: 0x0b0c0d, roughness: 0.9 }));
  g.add(inside);
  const pivot = new THREE.Group(); pivot.position.set(0, hb, -d / 2); g.add(pivot);
  const lidGeo = make(hb, h).translate(0, -hb, d / 2);
  const lid = new THREE.Mesh(lidGeo, mats); lid.castShadow = lid.receiveShadow = true; pivot.add(lid);
  g.userData.lid = pivot; g.userData.open = 0; g.userData.target = 0;
  return g;
}

// Cryo pod, front-mapped from its painting crop (400 x 787 px = 0.952 x 2.0 m)
function pod(cropName, M, { glass = false, occupant = false } = {}) {
  const g = new THREE.Group();
  const P = artMat(cropName, { roughness: 0.45, metalness: 0.5 });
  const Pin = artMat(cropName, { roughness: 0.55, metalness: 0.3, side: THREE.BackSide });
  const R = [-0.476, 0, 0.952, 2.0];
  const open = THREE.MathUtils.degToRad(52);
  aCyl(0.46, 0.46, 0.30, 0, P, R, g);                                        // base
  aCyl(0.43, 0.44, 0.06, 0.30, P, R, g);                                     // step
  const fl = new THREE.Mesh(new THREE.CylinderGeometry(0.39, 0.39, 0.01, 40), M.trimDark);   // floor plate
  fl.position.y = 0.36; fl.receiveShadow = true; g.add(fl);
  aCyl(0.42, 0.42, 1.46, 0.36, P, R, g, { open: true, ts: open, tl: Math.PI * 2 - open * 2 }); // shell
  aCyl(0.40, 0.40, 1.46, 0.36, Pin, R, g, { open: true, ts: open, tl: Math.PI * 2 - open * 2 }); // padded inside
  for (const s of [-1, 1]) aBox(0.05, 1.46, 0.05, s * 0.335, 0.36, 0.23, P, R, g);            // door posts
  aCyl(0.44, 0.44, 0.18, 1.82, P, R, g);                                     // cap
  const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.01, 0.05), M.lampSoft);
  lamp.position.set(0, 1.81, -0.2); g.add(lamp);
  if (glass) {
    // clear cylindrical glass door: you see straight through to the occupant
    const gm = new THREE.MeshPhysicalMaterial({
      color: 0xd8ecff, roughness: 0.03, metalness: 0, transparent: true, opacity: 0.16,
      clearcoat: 1, clearcoatRoughness: 0.04, envMapIntensity: 1.6, side: THREE.DoubleSide, depthWrite: false,
    });
    const gl = aCyl(0.415, 0.415, 1.46, 0.36, gm, R, g, { open: true, ts: -open - 0.05, tl: open * 2 + 0.1, shadow: false });
    gl.castShadow = false; gl.userData.isGlass = true; gl.renderOrder = 2;
    box3(0.01, 1.46, 0.01, 0, 0.36, 0.41, M.trimDark, g);                  // door seam
    for (const yy of [0.37, 1.8]) {                                          // glass retaining rings
      const r = new THREE.Mesh(new THREE.TorusGeometry(0.416, 0.008, 6, 48, open * 2 + 0.1), M.trimDark);
      r.rotation.set(Math.PI / 2, 0, Math.PI / 2 - open - 0.05); r.position.y = yy; g.add(r);
    }
  }
  if (occupant) {
    // the EVA suit (helmet on), cut from the locker art and given real volume
    const sh = 1.40, sw = sh * SUIT_ASPECT;
    const s = aInflated('cryo_pod_suit', sw, sh, 0.12);
    s.position.set(0, 0.37, -0.04); g.add(s);
    const cold = new THREE.PointLight(0x9fd0ff, 0.6, 1.6, 2);              // faint light inside the sealed pod
    cold.position.set(0, 1.7, 0.15); g.add(cold);
  }
  return g;
}

const SUIT_ASPECT = 0.371;    // cryo_pod_suit.png width / height (printed by tools/extract_art.py)
function box3(w, h, d, x, y, z, mat, parent) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(x, y + h / 2, z); parent.add(m); return m;
}

function hose(points, M) {
  const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)), false, 'catmullrom', 0.2);
  const len = curve.getLength();
  const mat = artMat('cryo_hose', { roughness: 0.6, metalness: 0.2, repeat: [1, 1] });
  const geo = new THREE.TubeGeometry(curve, Math.ceil(len * 30), 0.045, 12);
  const uv = geo.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * len / 1.8);   // texture repeats every 1.8 m
  const m = new THREE.Mesh(geo, mat);
  m.castShadow = m.receiveShadow = true;
  return m;
}

// ---------------------------------------------------------------- floor & ceiling
function strips(scene, name, depth, y, faceDown, tileName, tile) {
  const mat = artMat(name, { roughness: faceDown ? 0.7 : 0.45, metalness: faceDown ? 0.3 : 0.45, side: THREE.DoubleSide });
  for (let k = 0; k < 4; k++) {
    const g = wallGroup(k); scene.add(g);
    const pos = [-W / 2, y, 0, W / 2, y, 0, W / 2 - depth, y, depth, -W / 2 + depth, y, depth];
    const uv = [0, 1, 1, 1, (W - depth) / W, 1 - depth / depth, depth / W, 0];
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(Array(4).fill([0, faceDown ? -1 : 1, 0]).flat(), 3));
    geo.setIndex(faceDown ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]);
    const m = new THREE.Mesh(geo, mat); m.receiveShadow = true; g.add(m);
  }
  const c = W - depth * 2;
  const tm = artMat(tileName, { roughness: faceDown ? 0.7 : 0.45, metalness: faceDown ? 0.3 : 0.45, repeat: [c / tile[0], c / tile[1]], side: THREE.DoubleSide });
  const centre = new THREE.Mesh(new THREE.PlaneGeometry(c, c).rotateX(faceDown ? Math.PI / 2 : -Math.PI / 2).translate(0, y, 0), tm);
  centre.receiveShadow = true; scene.add(centre);
}

// ================================================================= room
export function buildCryoRoom(scene, M, game) {
  const lights = [], hotspots = [], obstacles = [], animated = [];
  const hs = (obj, def) => { obj.userData.hotspot = def; hotspots.push(obj); return obj; };
  const message = (text) => () => game.message(text);
  const closeup = (key, text) => () => game.closeup(CLOSEUP[key], text);
  const blockRect = (wall, x0, x1, z0, z1) => {
    wall.updateMatrixWorld(true);
    const pts = [[x0, z0], [x1, z0], [x0, z1], [x1, z1]].map(([x, z]) => new THREE.Vector3(x, 0, z).applyMatrix4(wall.matrixWorld));
    obstacles.push({ minX: Math.min(...pts.map((p) => p.x)), maxX: Math.max(...pts.map((p) => p.x)), minZ: Math.min(...pts.map((p) => p.z)), maxZ: Math.max(...pts.map((p) => p.z)) });
  };
  const blockCircle = (wall, x, z, r) => {
    wall.updateMatrixWorld(true);
    const p = new THREE.Vector3(x, 0, z).applyMatrix4(wall.matrixWorld);
    obstacles.push({ x: p.x, z: p.z, r });
  };
  const openableChest = (wall, cropName, x, label, msg) => {
    const c = chest(cropName); c.position.set(x, 0, 0.355); wall.add(c);
    hs(c, { id: cropName, label, onClick: () => {
      if (!c.userData.target) { c.userData.target = 1; game.sfx('drawerOpen'); }
      game.message(msg);
    } });
    animated.push(c);
    blockRect(wall, x - 0.42, x + 0.42, 0.13, 0.58);
    return c;
  };

  // floor, ceiling, beams
  strips(scene, 'cryo_floor_strip', 1.0, 0.001, false, 'cryo_floor_tile', [0.87, 0.51]);
  strips(scene, 'cryo_ceiling_strip', 0.56, H - 0.001, true, 'cryo_ceiling_tile', [0.5, 0.42]);
  for (const t of [-1.17, 1.17]) {
    for (const along of [0, 1]) {
      const b = new THREE.Mesh(new THREE.BoxGeometry(along ? 0.2 : W, 0.1, along ? W : 0.2), M.trimDark);
      b.position.set(along ? t : 0, H - 0.05, along ? 0 : t); b.castShadow = true; b.receiveShadow = true; scene.add(b);
    }
  }

  // ---------------- WALL 1 — terminal + crew lockers ----------------
  {
    const w = wallGroup(0); scene.add(w);
    const P = artMat('cryo_wall1', { roughness: 0.58, metalness: 0.35 });
    plateWall(w, P, M, lights);
    platePanel(0, X(1200) - X(720), Y(205), Y(835), P, w);
    // terminal: the high-resolution close-up art on a bezel box
    // Same proportions as the close-up art (1833 x 960 px), so the 2D game's
    // interactive screen lines up exactly when the camera zooms in.
    const th = Y(338) - Y(574), tw = th * 1833 / 960, tx = (X(1182) + X(741)) / 2, ty = Y(574);
    const T = artMat('cryo_terminal', { roughness: 0.35, metalness: 0.4, emissive: 0.3 });
    const term = aBox(tw, th, 0.06, tx, ty, 0.03, T, [tx - tw / 2, ty, tw, th], w);
    term.userData.face = { wall: w, cx: tx, cy: ty + th / 2, z: 0.09, w: tw, h: th, art: [52, 55, 1833, 960] };
    hs(term, { id: 'terminal', label: 'Cryo control terminal', onClick: () => game.useTerminal(term, 'cryo_terminal') });
    const xs = [-2.09, -1.385, 1.385, 2.09], crops = ['cryo_locker1', 'cryo_locker2', 'cryo_locker4', 'cryo_locker4'];
    xs.forEach((x, i) => {
      const L = locker(crops[i], M); L.position.set(x, 0, 0.0); w.add(L);
      blockRect(w, x - 0.35, x + 0.35, 0, 0.46);
      if (i === 2) {
        // spacesuit (+ boots) and helmet cut out of the painting, standing inside the locker
        const suit = aInflated('cryo_suit', 0.55, 1.195, 0.09);
        suit.position.set(-0.03, 1.10 - 1.195 / 2, 0.19); L.add(suit);
        aCard('cryo_helmet', 0.231, 0.204, -0.172, 1.897, 0.22, L);
        hs(L, { id: 'eva_suit', label: 'EVA suit', onClick: message('Your EVA suit. The others that should be hanging here are gone — either in use, or missing.') });
      }
    });
    blockRect(w, -W / 2, W / 2, 0, 0.13);
  }

  // ---------------- WALL 2 — Science Lab door ----------------
  {
    const w = wallGroup(1); scene.add(w);
    const P = artMat('cryo_wall2', { roughness: 0.58, metalness: 0.35 });
    plateWall(w, P, M, lights, { door: true });
    for (const s of [-1, 1]) platePanel(s * 1.646, X(590) - X(115), Y(203), Y(838), P, w);
    const door = plateDoor(P); w.add(door);
    hs(door, { id: 'lab_door', label: 'Door — 02: Science Lab', onClick: message('The door is sealed. A card reader is mounted on the panel to the right.') });
    const rd = new THREE.Group(); w.add(rd);
    aBox(X(1237) - X(1203), Y(533) - Y(640), 0.03, X(1220), Y(640), 0, P, WALL, rd);
    const led = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.08, 0.004), M.ledRed);
    led.position.set(X(1219.5), Y(575), 0.032); rd.add(led);
    hs(rd, { id: 'lab_keycard_reader', label: 'Keycard reader — Science Lab', onClick: message('A keycard reader. Label: 02 — SCIENCE LAB.') });
    // coat rack (painted hooks) + foil jacket cut out of the painting
    aBox(X(547) - X(205), Y(322) - Y(392), 0.05, (X(205) + X(547)) / 2, Y(392), 0, artMat('cryo_rack', { roughness: 0.5, metalness: 0.5 }), [X(205), Y(392), X(547) - X(205), Y(322) - Y(392)], w);
    const jk = aCard('cryo_jacket', X(532) - X(362), Y(378) - Y(678), (X(362) + X(532)) / 2, (Y(378) + Y(678)) / 2, 0.065, w);
    jk.material.roughness = 0.35; jk.material.metalness = 0.7;
    hs(jk, { id: 'foil_jacket', label: 'Metallic foil jacket', onClick: message('A metallic thermal jacket — standard issue for warming the body after cryo sleep. The layered foil lining holds heat quickly.') });
    openableChest(w, 'cryo_chest001', -1.48, 'Locker 001 — your locker', 'Your locker. Empty.');
    openableChest(w, 'cryo_chest002', 1.52, 'Locker 002 — Reyes', "Reyes' locker. Inside, a folded piece of paper covered in symbols you don't recognise.");
    blockRect(w, -W / 2, W / 2, 0, 0.13);
  }

  // ---------------- WALL 3 — cryo pods ----------------
  {
    const w = wallGroup(2); scene.add(w);
    const P = artMat('cryo_wall3', { roughness: 0.58, metalness: 0.35 });
    plateWall(w, P, M, lights);
    for (const x of BAYS) platePanel(x, X(590) - X(115), Y(203), Y(838), P, w);
    const px = [-1.48, -0.555, 0.37, 1.295];
    const msgs = [
      ['pod1', 'Pod 01 — your pod', 'Your pod. The lid is up and the inside is still cold.'],
      ['pod2', 'Pod 02', 'The pod is empty.'],
      ['pod3', 'Pod 03', 'The pod is empty.'],
      ['pod4', 'Pod 04', "Someone is inside, sealed in an EVA suit. Looks dead — but you're not sure."],
    ];
    px.forEach((x, i) => {
      const p = pod(i === 3 ? 'cryo_pod3' : `cryo_pod${i + 1}`, M, { glass: i === 3, occupant: i === 3 });
      p.position.set(x, 0, 0.5); w.add(p);
      hs(p, { id: msgs[i][0], label: msgs[i][1], onClick: message(msgs[i][2]) });
      blockCircle(w, x, 0.5, 0.47);
    });
    const wb = aBox(0.30, 0.41, 0.1, 2.28, 0.455, 0, artMat('cryo_wirebox', { roughness: 0.5, metalness: 0.45 }), [2.13, 0.455, 0.30, 0.41], w);
    hs(wb, { id: 'wiring_box', label: 'Wiring access panel', onClick: message("A small panel hangs open beside pod 4, exposing a bundle of wiring. Each connection has been cleanly severed — this wasn't an accident. Maybe the right materials could bridge the breaks.") });
    w.add(hose([[2.3, 2.44, 0.13], [2.3, 1.6, 0.13], [2.29, 0.9, 0.13], [2.28, 0.87, 0.1]], M));
    w.add(hose([[2.28, 0.45, 0.1], [2.3, 0.3, 0.14], [2.25, 0.07, 0.3], [2.0, 0.06, 0.45], [1.76, 0.08, 0.5]], M));
    w.add(hose([[-1.94, 0.08, 0.5], [-2.2, 0.06, 0.45], [-2.33, 0.06, 0.25], [-2.4, 0.07, 0.12]], M));
    blockRect(w, -W / 2, W / 2, 0, 0.13);
    blockRect(w, 2.1, 2.44, 0, 0.3);
  }

  // ---------------- WALL 4 — Shuttle Bay door ----------------
  {
    const w = wallGroup(3); scene.add(w);
    const P = artMat('cryo_wall4', { roughness: 0.58, metalness: 0.35 });
    plateWall(w, P, M, lights, { door: true });
    for (const s of [-1, 1]) platePanel(s * 1.646, X(590) - X(115), Y(203), Y(838), P, w);
    const door = plateDoor(P); w.add(door);
    hs(door, { id: 'shuttle_door', label: 'Door — 04: Shuttle Bay', onClick: message('SEALED. Label: 04 — SHUTTLE BAY. The bay beyond is exposed to vacuum. Opening this would kill you.') });
    const c3 = chest('cryo_chest003'); c3.position.set(-1.49, 0, 0.355); w.add(c3);
    hs(c3, { id: 'chest4_003', label: 'Locker 003 — Tarn', onClick: closeup('cryo_chest_combo', "Tarn's locker. A combination lock holds it shut.") });
    blockRect(w, -1.91, -1.07, 0.13, 0.58);
    openableChest(w, 'cryo_chest004', 1.50, 'Locker 004 — Vance', "Vance's locker. At the bottom, tucked flat: a sheet of clear acetate covered in lines and numbers — some kind of technical diagram.");
    blockRect(w, -W / 2, W / 2, 0, 0.13);
  }

  // chest lids swing open over ~0.6 s
  const update = (dt) => {
    let moving = false;
    for (const c of animated) {
      const u = c.userData;
      if (u.open !== u.target) {
        u.open = Math.min(u.target, u.open + dt / 0.6);
        const e = 1 - Math.pow(1 - u.open, 3);
        u.lid.rotation.x = -e * THREE.MathUtils.degToRad(100);
        moving = true;
      }
    }
    return moving;
  };

  return { lights, hotspots, obstacles, update };
}
