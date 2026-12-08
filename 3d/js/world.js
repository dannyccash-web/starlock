// Starlock 3D — the ship: cryo bay + science lab joined by a sliding door,
// click volumes for every hotspot in js/scenes.js, walkable areas and doors.
import * as THREE from 'three';
import { W, X, Y, P, GAP, DOOR, doorSlab, jambs } from './kit.js';
import { artMat } from './art.js';
import { buildCryo } from './cryo.js';
import { buildLab } from './lab.js';

export const LAB_X = W + GAP;                 // the lab sits beyond cryo wall 2 (the +x wall)

// room-space wall index k ↔ the room's own wall numbering (scenes.js)
export const ROOMS = {
  cryo: { origin: new THREE.Vector3(0, 0, 0), rot: 0, wallOfK: (k) => k, kOfWall: (i) => i },
  science_lab: { origin: new THREE.Vector3(LAB_X, 0, 0), rot: -Math.PI / 2, wallOfK: (k) => k, kOfWall: (i) => i },
};

export function buildWorld(scene, M) {
  const roots = {}, built = {};
  for (const [id, r] of Object.entries(ROOMS)) {
    const g = new THREE.Group(); g.position.copy(r.origin); g.rotation.y = r.rot; scene.add(g); g.updateMatrixWorld(true);
    roots[id] = g;
  }
  built.cryo = buildCryo(roots.cryo, M);
  built.science_lab = buildLab(roots.science_lab, M);
  for (const id in ROOMS) {                     // one soft fill light per room
    const f = new THREE.PointLight(0xdfe8f0, 3, 6, 2); f.position.set(0, 2.3, 0); roots[id].add(f);
  }

  // ---- the shared sliding door: cryo wall 2 ↔ lab wall B ----
  const cw = built.cryo.walls[1];
  jambs(cw, M, GAP);
  const shared = doorSlab(M, artMat('cryo_wall2', { roughness: 0.58, metalness: 0.35 }), artMat('lab_wall4', { roughness: 0.58, metalness: 0.35 }));
  shared.group.position.z = -GAP / 2; cw.add(shared.group);
  const doors = [
    { slab: shared.group, wall: cw, flag: 'lab_door_unlocked', open: 0, rooms: ['cryo', 'science_lab'] },
    built.science_lab.bridgeDoor,
  ];
  for (const d of doors) {
    d.wall.updateWorldMatrix(true, false);
    d.centre = new THREE.Vector3(0, 0, -GAP / 2).applyMatrix4(d.wall.matrixWorld);
  }

  // ---- walkable areas (world xz). The passage only counts while its door is open. ----
  const R = 0.26, half = W / 2;
  const rects = {
    cryo: [-half + R, half - R, -half + R, half - R],
    science_lab: [LAB_X - half + R, LAB_X + half - R, -half + R, half - R],
  };
  const passage = [half - R - 0.02, LAB_X - half + R + 0.02, DOOR.x0 + 0.2, DOOR.x1 - 0.2];

  // ---- click volumes, one per distinct painted rect (hotspots that share a rect share a volume) ----
  const volumes = [];
  const volMat = new THREE.MeshBasicMaterial({ visible: false });
  const dbgMat = new THREE.MeshBasicMaterial({ color: 0x6cd0ff, wireframe: true, transparent: true, opacity: 0.6 });
  function addVolume(roomId, i, wall, list, cfg, b) {
    let x0, x1, y0, y1, z0, z1;
    const face = cfg.face && b.faces[cfg.face];
    if (cfg.box) [x0, x1, y0, y1, z0, z1] = cfg.box;
    else if (face) { x0 = face.cx - face.w / 2; x1 = face.cx + face.w / 2; y0 = face.cy - face.h / 2; y1 = face.cy + face.h / 2; z0 = 0; z1 = face.z + 0.01; }
    else {
      const [gx, gy, gw, gh] = list[0].geom || list[0].bbox, p = P(cfg.p || 0);
      x0 = p.x(gx); x1 = p.x(gx + gw); y0 = Math.max(p.y(gy + gh), 0); y1 = p.y(gy);
      z0 = cfg.z0 ?? 0; z1 = cfg.z1 ?? 0.1;
    }
    const m = new THREE.Mesh(new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0).translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2), volMat);
    m.userData.volume = { room: roomId, wall: i, list, cfg, face: cfg.face || null,
      rect: { cx: (x0 + x1) / 2, cy: (y0 + y1) / 2, w: x1 - x0, h: y1 - y0, z: z1 }, obj: wall };
    wall.add(m); volumes.push(m);
  }
  for (const [roomId, r] of Object.entries(ROOMS)) {
    const data = STARLOCK_DATA.ROOMS[roomId], b = built[roomId];
    data.walls.forEach((wd, i) => {
      const wall = b.walls[r.kOfWall(i)], cfgs = b.hs[r.kOfWall(i)] || {};
      const groups = new Map();
      for (const hs of wd.hotspots || []) {
        const key = JSON.stringify(hs.geom || hs.bbox);
        if (!groups.has(key)) groups.set(key, []);
        groups.get(key).push(hs);
      }
      for (const list of groups.values()) addVolume(roomId, i, wall, list, Object.assign({}, ...list.map((h) => cfgs[h.id] || {})), b);
    });
    for (const e of b.extra || []) addVolume(roomId, e.wall, b.walls[r.kOfWall(e.wall)], [e.hs], e.cfg, b);
  }
  const faces = { ...built.cryo.faces, ...built.science_lab.faces };

  const lights = { cryo: built.cryo.lights, science_lab: built.science_lab.lights };
  const obstacles = [...built.cryo.obstacles, ...built.science_lab.obstacles];

  return {
    roots, built, doors, faces, volumes, lights, obstacles, rects, passage,
    setDebug(on) { for (const v of volumes) v.material = on ? dbgMat : volMat; },
    sync(has) { for (const id in built) built[id].sync(has); for (const d of doors) d.unlocked = has(d.flag); },
    update(dt) { let m = false; for (const id in built) m = built[id].update(dt) || m; return m; },
  };
}
