// Starlock 3D — shared room kit.
//
// Every room is 20 x 20 ft with an 8 ft ceiling. The wall paintings show 16 ft
// of wall; the textures are widened to 20 ft (tools/artlib.py extend_plate) with
// a narrow panel and a new corner column at each end. Every room is painted with the same
// wall layout (three bays, pilasters, a light over each bay, a door in the
// middle of the door walls), so the cryo bay and the science lab are built
// from these parts with their own art.
//
// Coordinates: each wall is a group whose local x runs along the wall
// (left to right as you face it), y is up and +z points into the room.
// Painting pixels (1920 x 1080 plates) map to wall space with X()/Y(); props
// standing out from the wall use P(z), the painter's own perspective at
// distance z from the wall, so a painted bench 0.57 m out keeps its size.
import * as THREE from 'three';
import { artMat, aBox, aPlane, aShape, aPipe, aExtrude, chamferRect, planarUV } from './art.js';

export const W = 6.096, H = 2.438;                       // 20 ft x 8 ft
export const PW = 4.877;                                 // the 16 ft painted part of each wall
export const SX = PW / 1800, SY = H / 842;               // painting crop x 60-1860, y 95-937
export const X = (px) => (px - 960) * SX;
export const Y = (py) => (937 - py) * SY;
export const WALL = [-W / 2, 0, W, H];
export const BAYS = [-1.646, 0, 1.646];
export const PILASTERS = [-0.862, 0.862];
export const GAP = 0.3;                                  // wall thickness between rooms

// painter's perspective for an object whose front is z metres from the wall
export function P(z) {
  const s = 3.5 / (3.5 - z), yb = 576 + 1263.4 / (3.5 - z);
  const x = (px) => (px - 960) * SX / s, y = (py) => (yb - py) * SY / s;
  return { z, s, yb, x, y, w: (dpx) => dpx * SX / s, h: (dpx) => dpx * SY / s,
    rect: (x0, y0, x1, y1) => [x(x0), y(y1), (x1 - x0) * SX / s, (y1 - y0) * SY / s] };
}

// door opening (slab-sized, down to the floor) and its window, in wall space
export const DOOR = { x0: -0.442, x1: 0.442, y1: Y(282), c: 0.09, win: [-0.2, Y(400), 0.2, Y(335)] };
// (y0 > 0 when used as a hole: a hole touching the outline's edge isn't cut)
export function doorShape(path = new THREE.Shape(), d = DOOR, y0 = 0) {
  path.moveTo(d.x0, y0); path.lineTo(d.x1, y0); path.lineTo(d.x1, d.y1 - d.c); path.lineTo(d.x1 - d.c, d.y1);
  path.lineTo(d.x0 + d.c, d.y1); path.lineTo(d.x0, d.y1 - d.c); path.closePath();
  return path;
}
function windowPath(path = new THREE.Path()) {
  const [x0, y0, x1, y1] = DOOR.win, c = 0.03;
  path.moveTo(x0 + c, y0); path.lineTo(x1 - c, y0); path.lineTo(x1, y0 + c); path.lineTo(x1, y1 - c);
  path.lineTo(x1 - c, y1); path.lineTo(x0 + c, y1); path.lineTo(x0, y1 - c); path.lineTo(x0, y0 + c); path.closePath();
  return path;
}
const reversed = (s) => new THREE.Path(s.getPoints().reverse());

// Wall k of a room: 0 = front (-z), 1 = right (+x), 2 = back (+z), 3 = left (-x), in room space
export function wallGroup(k, room) {
  const g = new THREE.Group();
  const dirs = [[0, -1], [1, 0], [0, 1], [-1, 0]];
  g.position.set(dirs[k][0] * W / 2, 0, dirs[k][1] * W / 2);
  g.rotation.y = -k * Math.PI / 2;
  room.add(g);
  return g;
}

const tiledCache = {};
export function tiled(name) {
  if (tiledCache[name]) return tiledCache[name];
  const m = artMat(name, { roughness: 0.6, metalness: 0.4 });
  for (const t of [m.map, m.normalMap]) if (t) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return (tiledCache[name] = m);
}

// The painted wall with its raised trim. door: 'open' cuts a doorway, 'sealed' paints the door shut.
export function plateWall(w, Pm, M, lights, { door = null, tile = 'cryo_metal_tile' } = {}) {
  const S = tiled(tile);
  if (door === 'open') {
    const s = new THREE.Shape(); s.moveTo(-W / 2, 0); s.lineTo(W / 2, 0); s.lineTo(W / 2, H); s.lineTo(-W / 2, H); s.closePath();
    s.holes.push(reversed(doorShape(undefined, DOOR, 0.003)));
    aShape(s, 0, Pm, WALL, w);
  } else aPlane(W, H, 0, H / 2, 0, Pm, WALL, w);
  aBox(W, 0.12, 0.06, 0, H - 0.12, 0, Pm, WALL, w, { side: S, tile: 0.6 });   // crown
  aPipe(-W / 2, W / 2, 2.29, 0.075, 0.016, Pm, WALL, w);                       // top pipe run
  for (const px of PILASTERS) {
    aBox(0.21, 2.26, 0.08, px, 0, 0, Pm, WALL, w, { side: S, tile: 0.6 });
    aBox(0.27, 0.18, 0.12, px, 0, 0, Pm, WALL, w, { side: S, tile: 0.6 });
  }
  for (const s of [-1, 1]) {
    aBox(0.15, 2.26, 0.06, s * (W / 2 - 0.075), 0, 0, Pm, WALL, w, { side: S, tile: 0.6 });     // corner column
    aBox(0.15, 2.26, 0.06, s * (PW / 2 - 0.075), 0, 0, Pm, WALL, w, { side: S, tile: 0.6 });    // the painting's own corner column
    const fw = W / 2 - 0.15 - PW / 2, fx = s * (PW / 2 + fw / 2);                                // narrow end panel
    platePanel(fx, fw, Y(203), Y(838), Pm, w, tile, fw / (X(590) - X(115)));
    const strip = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.006, 0.05), M.lamp);
    strip.position.set(fx, 2.193, 0.05); w.add(strip);
  }
  const runs = [[-W / 2 + 0.15, -0.99], [0.99, W / 2 - 0.15]];
  if (!door) runs.push([-0.757, 0.757]);
  for (const [a, b] of runs) {
    aBox(b - a, 0.165, 0.06, (a + b) / 2, 0, 0, Pm, WALL, w, { side: S, tile: 0.6 });
    aPipe(a, b, 0.229, 0.075, 0.018, Pm, WALL, w);
  }
  for (const bx of BAYS) {
    aBox(0.36, 0.035, 0.09, bx, 2.195, 0, Pm, WALL, w, { side: S, tile: 0.6 });
    const strip = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.006, 0.05), M.lamp);
    strip.position.set(bx, 2.193, 0.05); w.add(strip);
    const s = new THREE.SpotLight(0xfff1de, 7, 7, 1.05, 0.85, 2);
    s.position.set(bx, 2.16, 0.2);
    s.target.position.set(bx, 0.7, -0.05);
    s.shadow.mapSize.set(1024, 1024);
    s.shadow.bias = -0.0004; s.shadow.normalBias = 0.02;
    s.shadow.camera.near = 0.05; s.shadow.camera.far = 7;
    w.add(s, s.target); lights.push(s);
  }
}

// Octagonal wall panel: raised frame + inner plate, both showing the painting
export function platePanel(cx, pw, top, bottom, Pm, parent, tile = 'cryo_metal_tile', k = 1) {
  const h = top - bottom, cy = (top + bottom) / 2, S = tiled(tile), b = 0.16 * Math.min(1, k * 1.6);
  aExtrude(chamferRect(pw - 0.1 * k, h - 0.1, 0.16 * k, cx, cy), 0.008, 0.003, 0, Pm, WALL, parent, [], S);
  aExtrude(chamferRect(pw, h, 0.2 * k, cx, cy), 0.03, 0.01, 0, Pm, WALL, parent, [chamferRect(pw - b, h - 0.16, 0.165 * k, cx, cy)], S);
}
export const panelsAt = (xs, Pm, w, tile) => xs.forEach((x) => platePanel(x, X(590) - X(115), Y(203), Y(838), Pm, w, tile));

// Bulkhead door frame measured from the painting. open: leave the doorway clear
// (the sliding slab is built separately); otherwise a fixed recessed slab.
export function plateDoor(Pm, parent, { open = false, tile = 'cryo_metal_tile' } = {}) {
  const S = tiled(tile);
  const ow = X(1198) - X(722), top = Y(203);
  // outline chamfered at the top only: the doorway reaches the floor and a hole must stay inside its outline
  const outline = () => doorShape(new THREE.Shape(), { x0: -ow / 2, x1: ow / 2, y1: top, c: 0.22 });
  aExtrude(outline(), 0.012, 0, 0, Pm, WALL, parent, open ? [doorShape(undefined, DOOR, 0.003)] : []);
  const hb = Y(930), ht = Y(245), hw = X(1158) - X(762);
  aExtrude(outline(), 0.055, 0.012, 0, Pm, WALL, parent, [chamferRect(hw, ht - hb, 0.13, 0, (ht + hb) / 2)], S);
  if (!open) {
    const sb = Y(905), st = Y(282), sw = X(1122) - X(798);
    aExtrude(chamferRect(sw, st - sb, 0.09, 0, (st + sb) / 2), 0.03, 0.006, 0.012, Pm, WALL, parent, [], S);
  }
}

// Doorway lining through the wall thickness (from the wall face back to -depth)
export function jambs(parent, M, depth) {
  const d = DOOR, t = 0.02;
  if (!M.jamb) { M.jamb = M.trimDark.clone(); M.jamb.color = new THREE.Color(0x2c2f34); }
  const add = (w, h, x, y) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, depth), M.jamb); m.position.set(x, y, -depth / 2 + 0.002); m.receiveShadow = true; parent.add(m); };
  add(t, d.y1, d.x0 - t / 2, d.y1 / 2); add(t, d.y1, d.x1 + t / 2, d.y1 / 2);
  add(d.x1 - d.x0 + 2 * t, t, 0, d.y1 + t / 2);
  const sill = new THREE.Mesh(new THREE.BoxGeometry(d.x1 - d.x0, 0.004, depth), M.jamb);
  sill.position.set(0, 0.002, -depth / 2); sill.receiveShadow = true; parent.add(sill);
}

// Sliding door slab with a glass window. Faces show the painted door of each
// side: front (+z) uses matA over rectA, back uses matB over rectB (the other
// room's wall space, whose x runs the other way).
export function doorSlab(M, matA, matB, t = 0.05) {
  const g = new THREE.Group();
  const face = () => { const s = doorShape(); s.holes.push(reversed(windowPath())); return s; };
  const front = new THREE.Mesh(planarUV(new THREE.ShapeGeometry(face(), 1).translate(0, 0, t / 2), WALL), matA);
  front.castShadow = front.receiveShadow = true; g.add(front);
  const back = new THREE.Mesh(planarUV(new THREE.ShapeGeometry(face(), 1).rotateY(Math.PI).translate(0, 0, -t / 2), WALL), matB || M.trimDark);
  back.castShadow = back.receiveShadow = true; g.add(back);
  const edge = new THREE.ExtrudeGeometry(face(), { depth: t, bevelEnabled: false, curveSegments: 1 }).translate(0, 0, -t / 2);
  const e = new THREE.Mesh(edge, [M.hidden, M.trimDark]); e.castShadow = true; g.add(e);
  const [x0, y0, x1, y1] = DOOR.win;
  const glass = new THREE.Mesh(new THREE.PlaneGeometry(x1 - x0, y1 - y0).translate((x0 + x1) / 2, (y0 + y1) / 2, 0), M.glass);
  glass.userData.isGlass = true; glass.renderOrder = 2; g.add(glass);
  return { group: g, front, back };
}

// Floor and ceiling: straightened strips along each wall + tiled centres
export function floorAndCeiling(room, M, prefix) {
  // the floor: one painted image (Images/floor.jpg) across the whole room
  const fm = artMat('floor', { roughness: 0.5, metalness: 0.45 });
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(W, W).rotateX(-Math.PI / 2).translate(0, 0.001, 0), fm);
  floor.receiveShadow = true; room.add(floor);
  strips(room, `${prefix}_ceiling_strip`, 0.56, H - 0.001, true, `${prefix}_ceiling_tile`, [0.5, 0.42]);
  for (const t of [-1.46, 1.46]) for (const along of [0, 1]) {
    const b = new THREE.Mesh(new THREE.BoxGeometry(along ? 0.2 : W, 0.1, along ? W : 0.2), M.trimDark);
    b.position.set(along ? t : 0, H - 0.05, along ? 0 : t); b.castShadow = b.receiveShadow = true; room.add(b);
  }
}
function strips(room, name, depth, y, faceDown, tileName, tile) {
  const mat = artMat(name, { roughness: faceDown ? 0.7 : 0.45, metalness: faceDown ? 0.3 : 0.45, side: THREE.DoubleSide });
  for (let k = 0; k < 4; k++) {
    const g = wallGroup(k, room);
    const pos = [-W / 2, y, 0, W / 2, y, 0, W / 2 - depth, y, depth, -W / 2 + depth, y, depth];
    const uv = [0, 1, 1, 1, (W - depth) / W, 0, depth / W, 0];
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
  centre.receiveShadow = true; room.add(centre);
}

// Card reader beside a door, with a status LED
export function reader(w, Pm, M) {
  const g = new THREE.Group(); w.add(g);
  aBox(X(1237) - X(1203), Y(533) - Y(640), 0.03, X(1220), Y(640), 0, Pm, WALL, g);
  const led = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.08, 0.004), M.ledRed);
  led.position.set(X(1219.5), Y(575), 0.032); g.add(led);
  return { set(green) { led.material = green ? M.ledGreen : M.ledRed; } };
}

// Front-mapped prop builder: boxes given in painting px at perspective p,
// each showing its own pixels of one texture crop [x0, y0, x1, y1].
export function propKit(parent, p, texName, crop, sideTile, opts = {}) {
  const F = artMat(texName, { roughness: 0.5, metalness: 0.4, ...opts });
  const S = tiled(sideTile);
  const R = p.rect(...crop);
  return {
    mat: F, rect: R,
    box(x0, y0, x1, y1, z0, z1, mat = F) {
      return aBox(p.x(x1) - p.x(x0), p.y(y0) - p.y(y1), z1 - z0, (p.x(x0) + p.x(x1)) / 2, p.y(y1), z0, mat, R, parent, { side: S, tile: 0.45 });
    },
  };
}
