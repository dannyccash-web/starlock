// Starlock — the ship: the cryo bay and science lab (cryo.js, lab.js) and the
// rest of the ship (ship_rooms.js), the sliding doors between them, click
// volumes for every hotspot in js/scenes.js, and the walkable areas.
import * as THREE from 'three';
import { W, GAP, DOOR } from './kit.js';
import { artMat } from './art.js';
import { buildCryo } from './cryo.js';
import { buildLab } from './lab.js';
import { doorSlab, jambs } from './kit.js';
import { buildShipRoom, wallDoorSlab } from './ship.js';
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

  // ---- the cryo ↔ lab door (one slab inside the wall, painted on both sides) ----
  const cw = built.cryo.walls[1];
  jambs(cw, M, GAP);
  const shared = doorSlab(M, artMat('cryo_wall2', { roughness: 0.58, metalness: 0.35 }), artMat('lab_wall4', { roughness: 0.58, metalness: 0.35 }));
  shared.group.position.z = -GAP / 2; cw.add(shared.group);
  scene.attach(shared.group);           // drawn whichever of the two rooms you can see

  // ---- doors: each joins two rooms; a side is a hole in one room's wall ----
  if (!M.jamb) { M.jamb = M.trimDark.clone(); M.jamb.color = new THREE.Color(0x2c2f34); }
  const DR = [DOOR.x0, 0, DOOR.x1, DOOR.y1];
  const legacy = (room, wall, label, slab) => ({ room, wall, rect: DR, label, slab, legacy: true });
  const holeSide = (roomId, key) => {
    const h = ship[roomId].holes[key];
    return { room: roomId, wall: h.wall.g, rect: h.m, label: h.label, hole: h, shipWall: h.wall };
  };
  const pairs = [
    [legacy('cryo', cw, 'Door — 02: Science Lab', shared.group), legacy('science_lab', built.science_lab.walls[2], 'Door — 03: Cryo Sleep', null)],
    [legacy('science_lab', built.science_lab.walls[0], 'Door — 01: Bridge', built.science_lab.bridgeDoor.slab), holeSide('bridge', 'lab_bridge')],
    [legacy('cryo', built.cryo.walls[3], 'Door — 04: Shuttle Bay', built.cryo.bayDoor.slab), holeSide('shuttle_bay', 'cryo_bay')],
  ];
  const keys = {};
  for (const r of Object.values(ship)) for (const k of Object.keys(r.holes)) (keys[k] ||= []).push(r.id);
  for (const [k, ids] of Object.entries(keys)) if (ids.length === 2 && !['lab_bridge', 'cryo_bay'].includes(k)) pairs.push([holeSide(ids[0], k), holeSide(ids[1], k)]);
  const doors = pairs.map(([a, b], i) => makeDoor(a, b, i, M));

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
    addVolume(s.room, -1, s.wall, [{ id: `door_${d.id}_${s.room}`, label: s.label }], { box: [x0, x1, y0, y1, -0.02, 0.1], zoom: false, door: d }, {});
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

// Build one door from two sides. Each side has its own hole (and its own sliding
// slab, unless one slab inside the wall serves both); behind each hole a dark
// collar fills whatever isn't shared with the other side's hole, and the shared
// opening is lined through the wall.
function makeDoor(a, b, id, M) {
  const sides = [a, b];
  for (const s of sides) s.wall.updateWorldMatrix(true, false);
  const corners = (s) => [[s.rect[0], s.rect[1]], [s.rect[2], s.rect[3]]].map(([x, y]) => s.wall.localToWorld(new THREE.Vector3(x, y, 0)));
  // the other side's hole in A's coordinates
  const bin = corners(b).map((v) => a.wall.worldToLocal(v.clone()));
  const depth = -(bin[0].z + bin[1].z) / 2;
  const inter = [Math.max(a.rect[0], Math.min(bin[0].x, bin[1].x)), Math.max(a.rect[1], b.rect[1]),
    Math.min(a.rect[2], Math.max(bin[0].x, bin[1].x)), Math.min(a.rect[3], b.rect[3])];
  const interIn = (s) => {
    if (s === a) return inter;
    const p = [[inter[0], inter[1]], [inter[2], inter[3]]].map(([x, y]) => s.wall.worldToLocal(a.wall.localToWorld(new THREE.Vector3(x, y, 0))));
    return [Math.min(p[0].x, p[1].x), inter[1], Math.max(p[0].x, p[1].x), inter[3]];
  };
  const slabs = [];
  for (const s of sides) {
    let obj = s.slab;
    if (obj === undefined || (obj === null && !s.legacy)) obj = wallDoorSlab(s.shipWall, s.hole, M);
    if (obj) {
      const cx = (s.rect[0] + s.rect[2]) / 2, w = s.rect[2] - s.rect[0];
      const dir = s.legacy ? -1 : (cx < 0 ? 1 : -1);
      // slides along its wall; the axis is kept in the slab's parent's space
      obj.parent.updateWorldMatrix(true, false);
      const axis = new THREE.Vector3(1, 0, 0).transformDirection(s.wall.matrixWorld)
        .transformDirection(new THREE.Matrix4().copy(obj.parent.matrixWorld).invert()).multiplyScalar(dir * (w + 0.06));
      slabs.push({ obj, base: obj.position.clone(), axis });
    }
    // collar: this side's hole minus the shared opening, just behind the wall
    const [x0, y0, x1, y1] = s.rect, it = interIn(s);
    if (it[0] - x0 > 0.01 || x1 - it[2] > 0.01 || it[1] - y0 > 0.01 || y1 - it[3] > 0.01) {
      const sh = new THREE.Shape(); sh.moveTo(x0 - 0.05, Math.max(0.001, y0 - 0.05)); sh.lineTo(x1 + 0.05, Math.max(0.001, y0 - 0.05)); sh.lineTo(x1 + 0.05, y1 + 0.05); sh.lineTo(x0 - 0.05, y1 + 0.05); sh.closePath();
      const hp = new THREE.Path(); hp.moveTo(it[0], it[1] + 0.0005); hp.lineTo(it[0], it[3]); hp.lineTo(it[2], it[3]); hp.lineTo(it[2], it[1] + 0.0005); hp.closePath();
      sh.holes.push(hp);
      const c = new THREE.Mesh(new THREE.ShapeGeometry(sh, 1).translate(0, 0, s.legacy ? -0.02 : -0.045), M.jamb);
      c.receiveShadow = true; s.wall.add(c);
    }
  }
  // lining through the wall around the shared opening (the legacy cryo/lab doors have their own)
  if (!(a.legacy && b.legacy) && !a.legacy) lining(a.wall, inter, depth, M);
  else if (!(a.legacy && b.legacy)) lining(b.wall, interIn(b), depth, M);

  const mid = new THREE.Vector3((inter[0] + inter[2]) / 2, 0, -depth / 2);
  const centre = a.wall.localToWorld(mid.clone());
  const n = new THREE.Vector3(0, 0, -1).transformDirection(a.wall.matrixWorld);       // from room A into room B
  const t = new THREE.Vector3(1, 0, 0).transformDirection(a.wall.matrixWorld);
  const pa = a.wall.localToWorld(new THREE.Vector3(inter[0] + 0.15, 0, 0.55)), pb = a.wall.localToWorld(new THREE.Vector3(inter[2] - 0.15, 0, -depth - 0.55));
  return {
    id, sides, slabs, open: 0, target: 0, rooms: [a.room, b.room], centre, normal: n, tangent: t, depth,
    width: inter[2] - inter[0],
    pass: [Math.min(pa.x, pb.x), Math.max(pa.x, pb.x), Math.min(pa.z, pb.z), Math.max(pa.z, pb.z)],
  };
}

function lining(wall, [x0, y0, x1, y1], depth, M) {
  const t = 0.02;
  const add = (w, h, x, y) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, depth), M.jamb); m.position.set(x, y, -depth / 2 + 0.002); m.receiveShadow = true; wall.add(m); };
  add(t, y1 - y0, x0 - t / 2, (y0 + y1) / 2); add(t, y1 - y0, x1 + t / 2, (y0 + y1) / 2);
  add(x1 - x0 + 2 * t, t, (x0 + x1) / 2, y1 + t / 2);
  add(x1 - x0 + 2 * t, Math.max(0.004, y0), (x0 + x1) / 2, Math.max(0.002, y0 / 2));
}
