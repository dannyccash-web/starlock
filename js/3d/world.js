// Starlock — the ship: the cryo bay and science lab (cryo.js, lab.js) and the
// rest of the ship (ship_rooms.js), the sliding doors between them, click
// volumes for every hotspot in js/scenes.js, and the walkable areas.
import * as THREE from 'three';
import { W, H, GAP, DOOR } from './kit.js';
import { artMat } from './art.js';
import { buildCryo } from './cryo.js';
import { buildLab } from './lab.js';
import { buildShipRoom, finishWall, doorFrame } from './ship.js';
import { doorShape } from './kit.js';
import { SHIP_ROOMS } from './ship_rooms.js';

export const LAB_X = W + GAP;                 // the lab sits beyond cryo wall 2 (the +x wall)

// room-space wall index k ↔ the room's own wall numbering (scenes.js)
const square = (x, z) => [x - W / 2, x + W / 2, z - W / 2, z + W / 2];
export const ROOMS = {
  cryo: { origin: new THREE.Vector3(0, 0, 0), rot: 0, wallOfK: (k) => k, kOfWall: (i) => i, bounds: square(0, 0), name: 'Cryo Sleep' },
  science_lab: { origin: new THREE.Vector3(LAB_X, 0, 0), rot: -Math.PI / 2, wallOfK: (k) => k, kOfWall: (i) => i, bounds: square(LAB_X, 0), name: 'Science Lab' },
};
for (const s of SHIP_ROOMS) {
  ROOMS[s.id] = { origin: new THREE.Vector3(s.centre[0], 0, s.centre[1]), rot: 0, wallOfK: (k) => k, kOfWall: (i) => i, name: s.name,
    bounds: [s.centre[0] - s.size[0] / 2, s.centre[0] + s.size[0] / 2, s.centre[1] - s.size[1] / 2, s.centre[1] + s.size[1] / 2] };
}

// Hotspots in scenes.js that the 3D doors now handle (every door opens with a click for now)
const DOOR_HOTSPOTS = new Set(['lab_door_locked', 'lab_door_open', 'bridge_door_locked', 'bridge_door_open', 'cryo_return_door', 'shuttle_door']);

export function buildWorld(scene, M) {
  const roots = {}, built = {};
  for (const id of ['cryo', 'science_lab']) {
    const r = ROOMS[id];
    const g = new THREE.Group(); g.position.copy(r.origin); g.rotation.y = r.rot; scene.add(g); g.updateMatrixWorld(true);
    roots[id] = g;
  }
  built.cryo = buildCryo(roots.cryo, M);
  built.science_lab = buildLab(roots.science_lab, M);
  for (const id of ['cryo', 'science_lab']) {                     // one soft fill light per room
    const f = new THREE.PointLight(0xdfe8f0, 3, 6, 2); f.position.set(0, 2.3, 0); roots[id].add(f);
  }
  const ship = {};
  for (const spec of SHIP_ROOMS) {
    const r = buildShipRoom(scene, spec, M);
    ship[spec.id] = r; roots[spec.id] = r.group;
  }

  // ---- doorways: each joins two rooms through one hole of the same shape in
  // both walls, closed by one sliding door. The door shows each room's own
  // painted door on its side (so its painted label names the room beyond). ----
  if (!M.jamb) { M.jamb = M.trimDark.clone(); M.jamb.color = new THREE.Color(0x2c2f34); }
  const plateMat = (n) => artMat(n, { roughness: 0.58, metalness: 0.35 });
  const plateUV = (x, y) => [(x + W / 2) / W, y / H];
  const legacy = (room, wall, tex, label) => ({ room, wall, label, mat: plateMat(tex), uv: plateUV, rect: [DOOR.x0, 0, DOOR.x1, DOOR.y1], legacy: true });
  const holeSide = (roomId, key) => {
    const h = ship[roomId].holes[key];
    return { room: roomId, wall: h.wall.g, label: h.label, mat: h.wall.mat, uv: (x, y) => h.wall.uvAt(x, y), rect: h.m, c: h.c, hole: h, shipWall: h.wall };
  };
  const pairs = [
    [legacy('cryo', built.cryo.walls[1], 'cryo_wall2', 'Door — 02: Science Lab'), legacy('science_lab', built.science_lab.walls[2], 'lab_wall4', 'Door — 03: Cryo Sleep')],
    [legacy('science_lab', built.science_lab.walls[0], 'lab_wall2', 'Door — 01: Bridge'), holeSide('bridge', 'lab_bridge')],
    [legacy('cryo', built.cryo.walls[3], 'cryo_wall4', 'Door — 04: Shuttle Bay'), holeSide('shuttle_bay', 'cryo_bay')],
  ];
  const keys = {};
  for (const r of Object.values(ship)) for (const k of Object.keys(r.holes)) (keys[k] ||= []).push(r.id);
  for (const [k, ids] of Object.entries(keys)) if (ids.length === 2 && !['lab_bridge', 'cryo_bay'].includes(k)) pairs.push([holeSide(ids[0], k), holeSide(ids[1], k)]);
  const doors = pairs.map(([a, b], i) => makeDoor(scene, a, b, i, M));
  for (const r of Object.values(ship)) for (const w of r.walls) finishWall(r, w);

  // ---- walkable areas (world xz): each room, and each doorway while its door is open ----
  const R = 0.26;
  const rects = {};
  for (const [id, r] of Object.entries(ROOMS)) rects[id] = [r.bounds[0] + R, r.bounds[1] - R, r.bounds[2] + R, r.bounds[3] - R];

  // ---- click volumes, one per distinct painted rect (hotspots that share a rect share a volume) ----
  const volumes = [];
  const volMat = new THREE.MeshBasicMaterial({ visible: false });
  const dbgMat = new THREE.MeshBasicMaterial({ color: 0x6cd0ff, wireframe: true, transparent: true, opacity: 0.6 });
  const legacyRooms = { cryo: ROOMS.cryo, science_lab: ROOMS.science_lab };
  function addVolume(roomId, i, wall, list, cfg, b) {
    let x0, x1, y0, y1, z0, z1;
    const face = cfg.face && b.faces[cfg.face];
    if (cfg.box) [x0, x1, y0, y1, z0, z1] = cfg.box;
    else if (face) { x0 = face.cx - face.w / 2; x1 = face.cx + face.w / 2; y0 = face.cy - face.h / 2; y1 = face.cy + face.h / 2; z0 = 0; z1 = face.z + 0.01; }
    else {
      const [gx, gy, gw, gh] = list[0].geom || list[0].bbox, p = PP(cfg.p || 0);
      x0 = p.x(gx); x1 = p.x(gx + gw); y0 = Math.max(p.y(gy + gh), 0); y1 = p.y(gy);
      z0 = cfg.z0 ?? 0; z1 = cfg.z1 ?? 0.1;
    }
    const m = new THREE.Mesh(new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0).translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2), volMat);
    m.userData.volume = { room: roomId, wall: i, list, cfg, face: cfg.face || null,
      rect: { cx: (x0 + x1) / 2, cy: (y0 + y1) / 2, w: x1 - x0, h: y1 - y0, z: z1 }, obj: wall };
    wall.add(m); volumes.push(m);
  }
  for (const [roomId, r] of Object.entries(legacyRooms)) {
    const data = STARLOCK_DATA.ROOMS[roomId], b = built[roomId];
    data.walls.forEach((wd, i) => {
      const wall = b.walls[r.kOfWall(i)], cfgs = b.hs[r.kOfWall(i)] || {};
      const groups = new Map();
      for (const hs of wd.hotspots || []) {
        if (DOOR_HOTSPOTS.has(hs.id)) continue;
        const key = JSON.stringify(hs.geom || hs.bbox);
        if (!groups.has(key)) groups.set(key, []);
        groups.get(key).push(hs);
      }
      for (const list of groups.values()) addVolume(roomId, i, wall, list, Object.assign({}, ...list.map((h) => cfgs[h.id] || {})), b);
    });
    for (const e of b.extra || []) addVolume(roomId, e.wall, b.walls[r.kOfWall(e.wall)], [e.hs], e.cfg, b);
  }
  for (const d of doors) for (const s of d.sides) {
    const [x0, y0, x1, y1] = s.rect;
    addVolume(s.room, -1, s.wall, [{ id: `door_${d.id}_${s.room}`, label: s.label }], { box: [x0, x1, y0, y1, -0.04, 0.1], zoom: false, door: d }, {});
  }
  const faces = { ...built.cryo.faces, ...built.science_lab.faces };

  const lights = { cryo: built.cryo.lights, science_lab: built.science_lab.lights };
  const fills = {};
  for (const [id, r] of Object.entries(ship)) { lights[id] = r.lights; fills[id] = r.fill; }
  const obstacles = [...built.cryo.obstacles.map((o) => ({ ...o, room: 'cryo' })), ...built.science_lab.obstacles.map((o) => ({ ...o, room: 'science_lab' }))];
  for (const r of Object.values(ship)) obstacles.push(...r.obstacles);

  const neighbours = {};
  for (const id in ROOMS) neighbours[id] = [];
  for (const d of doors) { neighbours[d.rooms[0]].push(d.rooms[1]); neighbours[d.rooms[1]].push(d.rooms[0]); }

  return {
    roots, built, ship, doors, faces, volumes, lights, fills, obstacles, rects, neighbours,
    setDebug(on) { for (const v of volumes) v.material = on ? dbgMat : volMat; },
    sync(has) { for (const id of ['cryo', 'science_lab']) built[id].sync(has); },
    update(dt) { let m = false; for (const id of ['cryo', 'science_lab']) m = built[id].update(dt) || m; return m; },
  };
}

// The painter's perspective used by the original hotspot rectangles (see kit.js P)
import { P as PP } from './kit.js';

// One doorway between two rooms. Its opening is where the two painted doors
// overlap, from the floor up, and is cut the same in both walls (a door in an
// original cryo/lab wall keeps that wall's doorway). One slab sits in the middle
// of the wall between them and slides sideways into it; each face shows the
// painted door of the room it faces.
function makeDoor(scene, a, b, id, M) {
  for (const s of [a, b]) s.wall.updateWorldMatrix(true, false);
  const toA = (s, x, y) => a.wall.worldToLocal(s.wall.localToWorld(new THREE.Vector3(x, y, 0)));
  const bx = [toA(b, b.rect[0], 0).x, toA(b, b.rect[2], 0).x];
  const depth = -toA(b, 0, 0).z;
  // Every doorway is the cryo/lab doorway: the same size, chamfered at the top
  // corners, centred on the cryo/lab door or else on where the two painted doors overlap.
  let cx;
  if (a.legacy) cx = 0;
  else if (b.legacy) cx = toA(b, 0, 0).x;
  else cx = (Math.max(a.rect[0], Math.min(...bx)) + Math.min(a.rect[2], Math.max(...bx))) / 2;
  const open = [cx + DOOR.x0, 0, cx + DOOR.x1, DOOR.y1], c = DOOR.c;
  // the same opening in each wall's own coordinates
  const inLocal = (s) => {
    if (s === a) return open;
    const p = [open[0], open[2]].map((x) => s.wall.worldToLocal(a.wall.localToWorld(new THREE.Vector3(x, 0, 0))).x);
    return [Math.min(...p), 0, Math.max(...p), open[3]];
  };
  for (const s of [a, b]) {
    s.open = inLocal(s);
    if (s.hole) { s.hole.final = s.open; s.hole.finalC = c; doorFrame(s.shipWall, (s.open[0] + s.open[2]) / 2); }
  }

  // the slab: the opening plus a lip hidden in the wall, in A's coordinates
  const lip = 0.04, t = depth - 0.016, z = -depth / 2;          // as thick as the wall: flush with both faces
  const [x0, , x1, y1] = open, sx0 = x0 - lip, sx1 = x1 + lip, sy1 = y1 + lip;
  const face = (s, zf, flip) => {
    const pts = [[sx0, 0.002], [sx1, 0.002], [sx1, sy1], [sx0, sy1]];
    const pos = [], uv = [];
    for (const [x, y] of pts) {
      pos.push(x, y, zf);
      const q = s === a ? new THREE.Vector3(x, y, 0) : toLocal(s, x, y);
      uv.push(...s.uv(q.x, q.y));
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(flip ? [0, 2, 1, 0, 3, 2] : [0, 1, 2, 0, 2, 3]); g.computeVertexNormals();
    const m = new THREE.Mesh(g, s.mat); m.castShadow = m.receiveShadow = true; return m;
  };
  const toLocal = (s, x, y) => s.wall.worldToLocal(a.wall.localToWorld(new THREE.Vector3(x, y, 0)));
  const slab = new THREE.Group();
  slab.add(face(a, z + t / 2, false), face(b, z - t / 2, true));
  const edge = new THREE.Mesh(new THREE.BoxGeometry(sx1 - sx0, sy1 - 0.002, t - 0.004).translate((sx0 + sx1) / 2, (sy1 + 0.002) / 2, z), M.trimDark);
  edge.castShadow = true; slab.add(edge);
  a.wall.add(slab); scene.attach(slab);                    // drawn whenever either room is
  lining(a.wall, open, c, depth, M);

  // slide toward the longer stretch of A's wall (the slab hides inside it)
  const dir = (x0 + x1) / 2 < 0 ? 1 : -1;
  const axis = new THREE.Vector3(1, 0, 0).transformDirection(a.wall.matrixWorld).multiplyScalar(dir * (sx1 - sx0 + 0.02));

  const centre = a.wall.localToWorld(new THREE.Vector3((x0 + x1) / 2, 0, -depth / 2));
  const n = new THREE.Vector3(0, 0, -1).transformDirection(a.wall.matrixWorld);       // from room A into room B
  const tg = new THREE.Vector3(1, 0, 0).transformDirection(a.wall.matrixWorld);
  const pa = a.wall.localToWorld(new THREE.Vector3(x0 + 0.13, 0, 0.6)), pb = a.wall.localToWorld(new THREE.Vector3(x1 - 0.13, 0, -depth - 0.6));
  const sides = [a, b].map((s) => ({ room: s.room, wall: s.wall, label: s.label, rect: s.open }));
  return {
    id, sides, slab: { obj: slab, base: slab.position.clone(), axis }, open: 0, target: 0, rooms: [a.room, b.room],
    centre, normal: n, tangent: tg, depth, width: x1 - x0,
    pass: [Math.min(pa.x, pb.x), Math.max(pa.x, pb.x), Math.min(pa.z, pb.z), Math.max(pa.z, pb.z)],
  };
}

// the doorway's lining through the wall, from A's face to B's, following its angled corners
function lining(wall, [x0, , x1, y1], c, depth, M) {
  const t = 0.03;
  const outer = doorShape(new THREE.Shape(), { x0: x0 - t, x1: x1 + t, y1: y1 + t, c: c + t * 0.414 });
  outer.holes.push(doorShape(new THREE.Path(), { x0, x1, y1, c }, 0.002));
  const g = new THREE.ExtrudeGeometry(outer, { depth, bevelEnabled: false, curveSegments: 1 }).translate(0, 0, -depth);
  const m = new THREE.Mesh(g, M.jamb); m.receiveShadow = true; wall.add(m);
  const sill = new THREE.Mesh(new THREE.BoxGeometry(x1 - x0, 0.006, depth), M.jamb);
  sill.position.set((x0 + x1) / 2, 0.003, -depth / 2); sill.receiveShadow = true; wall.add(sill);
}
