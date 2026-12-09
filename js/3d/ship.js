// Starlock — builder for the rest of the ship (Bridge, Shuttle Bay, crew-quarters
// passages, cabins, Engineering). The rooms themselves are described in
// ship_rooms.js; this file turns those descriptions into 3D.
//
// Every wall is one painting (textures/ship/<name>.jpg, built by
// tools/extract_ship.py) mapped straight on: plate pixel (px, py) in 1920 x 1080
// units sits at x = (px - centre) * SX along the wall, y = (937 - py) * SY up it.
// Things that stand out from the wall (consoles, benches, beds, shelves, pipes,
// hatches) are reliefs of the painting: every vertex keeps the height of the
// painted row it shows and only gains depth, so seen from the front each piece
// lines up exactly with the painting around it, and from the side it has real depth.
//
// Textures load per room (the current room and its neighbours) and are released
// when you move further away, so the whole ship never sits in GPU memory at once.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { artMat } from './art.js';
import { H, tiled } from './kit.js';

export const SX = 4.877 / 1800, SY = H / 842;
const TEX = new URL('../../textures/ship/', import.meta.url).href;
let ANISO = 8;
export function setShipAnisotropy(a) { ANISO = a; }

// ---------------------------------------------------------------- per-room textures
const flatTex = (r, g, b, srgb) => {
  const t = new THREE.DataTexture(new Uint8Array([r, g, b, 255]), 1, 1);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.needsUpdate = true; return t;
};
let PH = null;   // placeholders keep each material's shader the same while its textures stream in
const ph = () => PH || (PH = { map: flatTex(34, 36, 40, true), normalMap: flatTex(128, 128, 255), alphaMap: flatTex(255, 255, 255) });
const texRooms = {};
const loader = new THREE.TextureLoader();

export function wallMaterial(room, name, { mask = false, tint = 0xffffff } = {}) {
  const P = ph();
  const mat = new THREE.MeshStandardMaterial({ map: P.map, normalMap: P.normalMap, normalScale: new THREE.Vector2(0.5, 0.5),
    roughness: 0.58, metalness: 0.35, color: tint });
  if (mask) { mat.alphaMap = P.alphaMap; mat.alphaTest = 0.5; }
  (texRooms[room] ||= { mats: [], loaded: false }).mats.push({ mat, name, mask });
  return mat;
}
export function loadRoomTextures(room) {
  const r = texRooms[room]; if (!r || r.loaded) return;
  r.loaded = true; const gen = (r.gen = (r.gen || 0) + 1);
  for (const e of r.mats) {
    const set = (key, file, srgb) => loader.load(TEX + file, (t) => {
      if (!r.loaded || r.gen !== gen) { t.dispose(); return; }
      t.anisotropy = ANISO; if (srgb) t.colorSpace = THREE.SRGBColorSpace;
      e[key] = t; e.mat[key] = t;
    });
    set('map', e.name + '.jpg', true); set('normalMap', e.name + '_n.jpg', false);
    if (e.mask) set('alphaMap', e.name + '_mask.png', false);
  }
}
export function unloadRoomTextures(room) {
  const r = texRooms[room]; if (!r || !r.loaded) return;
  r.loaded = false;
  const P = ph();
  for (const e of r.mats) for (const key of ['map', 'normalMap', 'alphaMap']) {
    if (e[key]) { e[key].dispose(); e[key] = null; }
    if (e.mat[key]) e.mat[key] = P[key];
  }
}
export const hasRoomTextures = (room) => !!texRooms[room];

// ---------------------------------------------------------------- geometry helpers
// A soup of quads/triangles with explicit uvs and a material group each
class Soup {
  constructor() { this.pos = []; this.uv = []; this.groups = [[], []]; }
  tri(group, ...v) { for (const [p, t] of v) { this.groups[group].push(this.pos.length / 3); this.pos.push(...p); this.uv.push(...t); } }
  quad(group, a, b, c, d) { this.tri(group, a, b, c); this.tri(group, a, c, d); }
  mesh(mats, parent, { shadow = true } = {}) {
    if (!this.pos.length) return null;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    const idx = []; let start = 0;
    this.groups.forEach((list, i) => { if (list.length) { g.addGroup(start, list.length, i); idx.push(...list); start += list.length; } });
    g.setIndex(idx); g.computeVertexNormals();
    const m = new THREE.Mesh(g, mats); m.castShadow = shadow; m.receiveShadow = true;
    parent.add(m); return m;
  }
}
const TILE = 0.45;
const tuv = (a, b) => [a / TILE, b / TILE];

// ---------------------------------------------------------------- a painted wall
export class Wall {
  // spec: { tex, pw (plate width, 1920 units), ext (20 ft widened texture), len (m), at: [x, z], rotY,
  //         mask, holes, props, lights, pil, skirt }
  constructor(room, spec) {
    this.room = room; this.spec = spec;
    const g = (this.g = new THREE.Group());
    g.position.set(spec.at[0], 0, spec.at[1]); g.rotation.y = spec.rotY;
    room.group.add(g); g.updateMatrixWorld(true);
    this.mat = wallMaterial(room.id, spec.tex, { mask: !!spec.mask, tint: room.tint });
    this.side = room.side;
    this.cx = spec.pw / 2;
    this.texW = spec.ext ? 2250 : spec.pw; this.u0 = spec.ext ? 165 : 0;
    this.len = spec.len;
  }
  X(px) { return (px - this.cx) * SX; }
  Y(py) { return (937 - py) * SY; }
  px(x) { return this.cx + x / SX; }
  py(y) { return 937 - y / SY; }
  u(px) { return (px + this.u0) / this.texW; }
  v(py) { return 1 - py / 1080; }
  uvAt(x, y) { return [this.u(this.px(x)), this.v(this.py(y))]; }
  mats() { return [this.mat, this.side]; }

  // the wall itself, with door openings cut out
  plane(holes) {
    const L = this.len, s = new THREE.Shape();
    s.moveTo(-L / 2, 0); s.lineTo(L / 2, 0); s.lineTo(L / 2, H); s.lineTo(-L / 2, H); s.closePath();
    for (const h of holes) s.holes.push(holePath(h.m, h.c));
    const geo = new THREE.ShapeGeometry(s, 1);
    const p = geo.attributes.position, uv = new Float32Array(p.count * 2);
    for (let i = 0; i < p.count; i++) { const [u, v] = this.uvAt(p.getX(i), p.getY(i)); uv[i * 2] = u; uv[i * 2 + 1] = v; }
    geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    const m = new THREE.Mesh(geo, this.mat); m.receiveShadow = true; this.g.add(m);
    return m;
  }

  // relief along x0..x1 (plate px) following a profile of [row, depth] points:
  // start at the wall (or floor), go out and up, end back at the wall.
  // Segments between two different rows show those painted rows; a step
  // between two equal rows is a flat top/underside and gets the side metal.
  profile(x0p, x1p, pts, soup) {
    const x0 = this.X(x0p), x1 = this.X(x1p), u0 = this.u(x0p), u1 = this.u(x1p);
    const P = pts.map(([r, z]) => [this.Y(r), z, r]);
    for (let i = 0; i < P.length - 1; i++) {
      const [ya, za, ra] = P[i], [yb, zb, rb] = P[i + 1];
      if (Math.abs(ya - yb) < 1e-5 && Math.abs(za - zb) < 1e-5) continue;
      const a = [x0, ya, za], b = [x1, ya, za], c = [x1, yb, zb], d = [x0, yb, zb];
      if (ra !== rb) soup.quad(0, [a, [u0, this.v(ra)]], [b, [u1, this.v(ra)]], [c, [u1, this.v(rb)]], [d, [u0, this.v(rb)]]);
      else {
        const len = Math.hypot(yb - ya, zb - za);
        soup.quad(1, [a, tuv(x0, 0)], [b, tuv(x1, 0)], [c, tuv(x1, len)], [d, tuv(x0, len)]);
      }
    }
    // end caps: the profile closed along the wall
    const poly = P.map(([y, z]) => [z, y]);
    if (poly[0][0] > 1e-4) poly.unshift([0, poly[0][1]]);
    if (poly[poly.length - 1][0] > 1e-4) poly.push([0, poly[poly.length - 1][1]]);
    const tris = THREE.ShapeUtils.triangulateShape(poly.map(([z, y]) => new THREE.Vector2(z, y)), []);
    for (const [i, j, k] of tris) {
      const [A, B, C] = [poly[i], poly[j], poly[k]];
      const c2 = (B[0] - A[0]) * (C[1] - A[1]) - (B[1] - A[1]) * (C[0] - A[0]);   // > 0: faces -x
      for (const [x, sgn] of [[x0, -1], [x1, 1]]) {
        const v = [A, B, C].map((q) => [[x, q[1], q[0]], tuv(q[0], q[1])]);
        soup.tri(1, ...((c2 > 0) === (sgn < 0) ? v : [v[0], v[2], v[1]]));
      }
    }
    const zmax = Math.max(...pts.map((q) => q[1]));
    return { x0, x1, zmax };
  }
  slab(x0p, y0p, x1p, y1p, z, soup) {
    return this.profile(x0p, x1p, [[y1p, 0], [y1p, z], [y0p, z], [y0p, 0]], soup);
  }
  // horizontal pipe (rows/px give its painted centre line and radius)
  pipe(x0p, x1p, row, rpx, z) {
    const r = rpx * SY, x0 = this.X(x0p), x1 = this.X(x1p), y = this.Y(row);
    const g = new THREE.CylinderGeometry(r, r, x1 - x0, 18, 1, true).rotateZ(Math.PI / 2).translate((x0 + x1) / 2, y, z);
    return this.planar(g);
  }
  vpipe(col, row0, row1, rpx, z) {
    const r = rpx * SX, x = this.X(col), y0 = this.Y(row1), y1 = this.Y(row0);
    const g = new THREE.CylinderGeometry(r, r, y1 - y0, 18, 1, true).translate(x, (y0 + y1) / 2, z);
    return this.planar(g);
  }
  // round hatch standing out from the wall
  disc(cxp, cyp, rpx, z) {
    const r = rpx * SX;
    const g = new THREE.CylinderGeometry(r, r, z, 40, 1).rotateX(Math.PI / 2).translate(this.X(cxp), this.Y(cyp), z / 2);
    return this.planar(g);
  }
  ring(cxp, cyp, rpx, tube, z) {
    const g = new THREE.TorusGeometry(rpx * SX, tube, 10, 48).translate(this.X(cxp), this.Y(cyp), z);
    return this.planar(g);
  }
  planar(g) {
    const p = g.attributes.position, uv = new Float32Array(p.count * 2);
    for (let i = 0; i < p.count; i++) { const [u, v] = this.uvAt(p.getX(i), p.getY(i)); uv[i * 2] = u; uv[i * 2 + 1] = v; }
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    const m = new THREE.Mesh(g, this.mat); m.castShadow = m.receiveShadow = true; this.g.add(m);
    return m;
  }
  toWorld(x, z) { return new THREE.Vector3(x, 0, z).applyMatrix4(this.g.matrixWorld); }
}

function holePath([x0, y0, x1, y1], c = 0) {      // a doorway: chamfered at the top corners only
  const p = new THREE.Path();
  p.moveTo(x0, y0); p.lineTo(x1, y0); p.lineTo(x1, y1 - c);
  p.lineTo(x1 - c, y1); p.lineTo(x0 + c, y1); p.lineTo(x0, y1 - c); p.closePath();
  return p;
}
export function chamferShape([x0, y0, x1, y1], c = 0) {
  const s = new THREE.Shape();
  s.moveTo(x0 + c, y0); s.lineTo(x1 - c, y0); s.lineTo(x1, y0 + c); s.lineTo(x1, y1 - c);
  s.lineTo(x1 - c, y1); s.lineTo(x0 + c, y1); s.lineTo(x0, y1 - c); s.lineTo(x0, y0 + c); s.closePath();
  return s;
}

// ---------------------------------------------------------------- a room
// spec: { id, name, centre: [x, z], size: [sx, sz], tint, light, walls: [...], build(room, M) }
export function buildShipRoom(scene, spec, M) {
  const group = new THREE.Group();
  group.position.set(spec.centre[0], 0, spec.centre[1]);
  scene.add(group); group.updateMatrixWorld(true);
  const side = tiled(spec.sideTile || 'cryo_metal_tile');
  const room = { id: spec.id, spec, group, walls: [], wallsByK: [], lights: [], obstacles: [], holes: {}, tint: spec.tint ?? 0xffffff, side, M,
    bounds: [spec.centre[0] - spec.size[0] / 2, spec.centre[0] + spec.size[0] / 2, spec.centre[1] - spec.size[1] / 2, spec.centre[1] + spec.size[1] / 2] };
  const [sx, sz] = spec.size;

  // floor and ceiling
  const fm = artMat('floor', { roughness: 0.5, metalness: 0.45, repeat: [sx / 6.096, sz / 6.096] });
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(sx, sz).rotateX(-Math.PI / 2).translate(0, 0.001, 0), fm);
  floor.receiveShadow = true; group.add(floor);
  const cm = artMat('cryo_ceiling_tile', { roughness: 0.7, metalness: 0.3, repeat: [sx / 0.5, sz / 0.42], side: THREE.DoubleSide, color: room.tint });
  const ceil = new THREE.Mesh(new THREE.PlaneGeometry(sx, sz).rotateX(Math.PI / 2).translate(0, H - 0.001, 0), cm);
  ceil.receiveShadow = true; group.add(ceil);
  const nb = Math.max(1, Math.round(sx / 2.6));
  for (let i = 0; i < nb; i++) {
    const b = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.1, sz), M.trimDark);
    b.position.set(-sx / 2 + (i + 0.5) * sx / nb, H - 0.05, 0); b.castShadow = b.receiveShadow = true; group.add(b);
  }

  // walls: k = 0 (-z), 1 (+x), 2 (+z), 3 (-x) like the cryo bay; 'along' slides a wall along itself
  const AT = [[0, -1, 0], [1, 0, -Math.PI / 2], [0, 1, -Math.PI], [-1, 0, Math.PI / 2]];
  for (const ws of spec.walls) {
    let at = ws.at, rotY = ws.rotY;
    if (ws.k !== undefined) {
      const [dx, dz, ry] = AT[ws.k], ax = Math.cos(ry), az = -Math.sin(ry);
      at = [dx * sx / 2 + ax * (ws.along || 0), dz * sz / 2 + az * (ws.along || 0)]; rotY = ry;
    }
    const w = new Wall(room, { ...ws, at, rotY });
    room.walls.push(w);
    if (ws.k !== undefined && !room.wallsByK[ws.k]) room.wallsByK[ws.k] = w;
    buildWallContents(room, w, ws, M);
  }
  spec.build?.(room, M);
  for (const f of [[0.0, 0.0]]) {                                   // soft fill light
    const l = new THREE.PointLight(spec.fill ?? 0xdfe8f0, spec.fillI ?? 2.5, Math.max(sx, sz) * 0.9, 2);
    l.position.set(f[0], 2.25, f[1]); group.add(l); room.fill = l;
  }
  return room;
}

function buildWallContents(room, w, ws, M) {
  const holes = (ws.holes || []).map((h) => {
    const [x0, y0, x1, y1] = h.r;
    const m = [w.X(x0), Math.max(0.003, w.Y(y1)), w.X(x1), w.Y(y0)];
    const hole = { ...h, m, c: (h.c ?? 0) * SX, wall: w };
    if (h.door) room.holes[h.door] = hole;
    return hole;
  });
  w.pending = { holes, ws };
  const soup = new Soup();
  const block = (r, zmin = 0.15) => { if (r && r.zmax >= zmin) addObstacle(room, w, r.x0, r.x1, 0, r.zmax); };

  const L = w.len;
  w.profile(w.px(-L / 2), w.px(L / 2), [[135, 0], [135, 0.05], [95, 0.05]], soup);
  if (ws.pil) for (const [a, b] of [[603, 680], [1240, 1317]]) w.profile(a, b, [[937, 0.07], [135, 0.07], [135, 0]], soup);

  for (const p of ws.props || []) {
    const [kind, ...a] = p;
    if (kind === 'p') block(w.profile(a[0], a[1], a[2], soup));
    else if (kind === 's') block(w.slab(a[0], a[1], a[2], a[3], a[4], soup));
    else if (kind === 'pipe') w.pipe(...a);
    else if (kind === 'vpipe') w.vpipe(...a);
    else if (kind === 'disc') w.disc(...a);
    else if (kind === 'ring') w.ring(...a);
    else if (kind === 'red') {
      const l = new THREE.PointLight(0xff2a14, 0.45, 2.6, 2); l.position.set(w.X(a[0]), w.Y(a[1]), 0.3); w.g.add(l);
      const b = new THREE.Mesh(new THREE.SphereGeometry(0.06, 16, 10), M.ledRed); b.position.set(w.X(a[0]), w.Y(a[1]), 0.07); w.g.add(b);
    }
  }
  soup.mesh(w.mats(), w.g);

  // lights under the painted fixtures
  for (const lx of ws.lights || []) {
    const s = new THREE.SpotLight(room.spec.light ?? 0xfff1de, room.spec.lightI ?? 6, 7, 1.05, 0.85, 2);
    s.position.set(w.X(lx), 2.16, 0.22);
    s.target.position.set(w.X(lx), 0.7, -0.05);
    s.shadow.mapSize.set(1024, 1024);
    s.shadow.bias = -0.0004; s.shadow.normalBias = 0.02;
    s.shadow.camera.near = 0.05; s.shadow.camera.far = 7;
    w.g.add(s, s.target); room.lights.push(s);
  }
}

// Once every doorway is settled (world.js gives each hole its final shape, the
// same in both walls it joins): the wall itself with the doorways cut out, the
// skirting broken by them, and a keep-off strip along the wall that leaves them clear.
export function finishWall(room, w) {
  const { holes, ws } = w.pending, L = w.len;
  const final = holes.map((h) => ({ m: h.final || h.m, c: h.finalC ?? h.c }));
  w.plane(final);
  const gaps = final.map((h) => [h.m[0], h.m[2]]).sort((a, b) => a[0] - b[0]);
  const runs = []; let x = -L / 2;
  for (const [a, b] of gaps) { if (a > x) runs.push([x, a]); x = Math.max(x, b); }
  if (x < L / 2) runs.push([x, L / 2]);
  if (ws.skirt !== false) {
    const soup = new Soup();
    for (const [a, b] of runs) if (b - a > 0.02) w.profile(w.px(a), w.px(b), [[937, 0.045], [895, 0.045], [895, 0]], soup);
    soup.mesh(w.mats(), w.g);
  }
  // the keep-off strip stops a body's width short of each doorway so it never snags you
  const R = 0.26, wide = final.map((h) => [h.m[0] - R, h.m[2] + R]).sort((a, b) => a[0] - b[0]);
  let xo = -L / 2;
  for (const [a, b] of wide) { if (a - xo > 0.02) addObstacle(room, w, xo, a, 0, 0.12); xo = Math.max(xo, b); }
  if (L / 2 - xo > 0.02) addObstacle(room, w, xo, L / 2, 0, 0.12);
}

export function addObstacle(room, w, x0, x1, z0, z1) {
  const pts = [[x0, z0], [x1, z0], [x0, z1], [x1, z1]].map(([x, z]) => w.toWorld(x, z));
  room.obstacles.push({ minX: Math.min(...pts.map((p) => p.x)), maxX: Math.max(...pts.map((p) => p.x)),
    minZ: Math.min(...pts.map((p) => p.z)), maxZ: Math.max(...pts.map((p) => p.z)), room: room.id });
}
export function addObstacleWorld(room, x0, x1, z0, z1) { room.obstacles.push({ minX: x0, maxX: x1, minZ: z0, maxZ: z1, room: room.id }); }

// ---------------------------------------------------------------- doorway frame
// The cryo bay's bulkhead door frame (kit.js plateDoor), around a doorway centred at
// x = cx on a new wall: a thin plate with the doorway cut out and a raised frame,
// both showing this wall's painted pixels.
export function doorFrame(w, cx) {
  const ow = 1.29, top = 2.125, c = 0.22;
  const hb = 0.02, ht = 2.003, hw = 1.073;
  const outline = () => {
    const s = new THREE.Shape();
    s.moveTo(cx - ow / 2, 0); s.lineTo(cx + ow / 2, 0); s.lineTo(cx + ow / 2, top - c); s.lineTo(cx + ow / 2 - c, top);
    s.lineTo(cx - ow / 2 + c, top); s.lineTo(cx - ow / 2, top - c); s.closePath(); return s;
  };
  const DX0 = -0.442, DX1 = 0.442, DY1 = 1.896, DC = 0.09;
  const door = new THREE.Path();
  door.moveTo(cx + DX0, 0.003); door.lineTo(cx + DX1, 0.003); door.lineTo(cx + DX1, DY1 - DC); door.lineTo(cx + DX1 - DC, DY1);
  door.lineTo(cx + DX0 + DC, DY1); door.lineTo(cx + DX0, DY1 - DC); door.closePath();
  const plate = outline(); plate.holes.push(door);
  const frame = outline(); frame.holes.push(chamferShape([cx - hw / 2, hb, cx + hw / 2, ht], 0.13));
  for (const [sh, depth, z] of [[plate, 0.012, 0], [frame, 0.055, 0.012]]) {
    const g = new THREE.ExtrudeGeometry(sh, { depth, bevelEnabled: depth > 0.02, bevelThickness: 0.01, bevelSize: 0.01, bevelSegments: 2, curveSegments: 1 }).translate(0, 0, z);
    const p = g.attributes.position, uv = new Float32Array(p.count * 2);
    for (let i = 0; i < p.count; i++) { const [u, v] = w.uvAt(p.getX(i), p.getY(i)); uv[i * 2] = u; uv[i * 2 + 1] = v; }
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    const m = new THREE.Mesh(g, [w.mat, w.side]); m.castShadow = m.receiveShadow = true; w.g.add(m);
  }
}

// ---------------------------------------------------------------- freestanding props
const mat = (o) => new THREE.MeshStandardMaterial(o);
const MATS = {};
export function propMats() {
  if (MATS.leather) return MATS;
  MATS.leather = mat({ color: 0x3b342d, roughness: 0.55, metalness: 0.05 });
  MATS.steel = mat({ color: 0x5b5f64, roughness: 0.45, metalness: 0.75 });
  MATS.dark = mat({ color: 0x1c1e21, roughness: 0.6, metalness: 0.6 });
  MATS.red = mat({ color: 0x7a1d16, roughness: 0.5, metalness: 0.45 });
  MATS.screen = mat({ color: 0x050708, roughness: 0.25, metalness: 0.2, emissive: 0x0d1a22, emissiveIntensity: 1 });
  MATS.amber = mat({ color: 0x221100, emissive: 0xffa030, emissiveIntensity: 2.2 });
  MATS.fabric = mat({ color: 0x3a3834, roughness: 0.9, metalness: 0 });
  MATS.hazard = (() => {
    const c = document.createElement('canvas'); c.width = 256; c.height = 32; const x = c.getContext('2d');
    x.fillStyle = '#c9a227'; x.fillRect(0, 0, 256, 32); x.fillStyle = '#151515';
    for (let i = -32; i < 256; i += 32) { x.beginPath(); x.moveTo(i, 32); x.lineTo(i + 16, 32); x.lineTo(i + 32, 0); x.lineTo(i + 16, 0); x.fill(); }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; t.repeat.set(4, 1);
    return mat({ map: t, roughness: 0.6, metalness: 0.3 });
  })();
  return MATS;
}
export function box(w, h, d, x, y, z, m, parent, { rx = 0, ry = 0, rz = 0, round = 0 } = {}) {
  const b = new THREE.Mesh(round ? new RoundedBoxGeometry(w, h, d, 3, round) : new THREE.BoxGeometry(w, h, d), m);
  b.position.set(x, y, z); b.rotation.set(rx, ry, rz); b.castShadow = b.receiveShadow = true; parent.add(b); return b;
}
export function cyl(rt, rb, h, x, y, z, m, parent, { rx = 0, rz = 0, segs = 24 } = {}) {
  const c = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, segs), m);
  c.position.set(x, y, z); c.rotation.set(rx, 0, rz); c.castShadow = c.receiveShadow = true; parent.add(c); return c;
}
export function stencil(text, w, h, { color = '#a3271d', bg = null, font = 'bold 64px Lekton, monospace' } = {}) {
  const c = document.createElement('canvas'); c.width = 1024; c.height = Math.round(1024 * h / w);
  const x = c.getContext('2d');
  if (bg) { x.fillStyle = bg; x.fillRect(0, 0, c.width, c.height); }
  x.fillStyle = color; x.font = font; x.textAlign = 'center'; x.textBaseline = 'middle';
  x.fillText(text, c.width / 2, c.height / 2);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return new THREE.MeshStandardMaterial({ map: t, transparent: !bg, roughness: 0.7, metalness: 0.2, depthWrite: !!bg });
}

// Flight seat: pedestal, cushioned seat and back, armrests, headrest, harness
export function flightChair(parent, { pips = false } = {}) {
  const K = propMats(), g = new THREE.Group(); parent.add(g);
  cyl(0.28, 0.32, 0.05, 0, 0.025, 0, K.dark, g, { segs: 32 });
  cyl(0.07, 0.09, 0.36, 0, 0.23, 0, K.steel, g);
  box(0.46, 0.08, 0.46, 0, 0.44, 0, K.dark, g, { round: 0.02 });
  box(0.54, 0.13, 0.52, 0, 0.54, 0, K.leather, g, { round: 0.05 });
  for (const s of [-1, 1]) box(0.1, 0.08, 0.5, s * 0.24, 0.6, 0, K.leather, g, { round: 0.035 });      // side bolsters
  const back = new THREE.Group(); back.position.set(0, 0.58, 0.22); back.rotation.x = -0.2; g.add(back);
  box(0.52, 0.7, 0.13, 0, 0.36, 0, K.leather, back, { round: 0.05 });
  for (const s of [-1, 1]) box(0.09, 0.62, 0.1, s * 0.23, 0.36, -0.05, K.leather, back, { round: 0.035 });
  box(0.32, 0.2, 0.13, 0, 0.82, -0.01, K.leather, back, { round: 0.05 });
  box(0.5, 0.66, 0.04, 0, 0.36, 0.075, K.dark, back, { round: 0.015 });
  if (pips) for (const x of [-0.06, 0, 0.06]) box(0.03, 0.03, 0.01, x, 0.86, -0.08, K.amber, back);
  for (const s of [-1, 1]) {
    box(0.08, 0.06, 0.42, s * 0.32, 0.78, 0.02, K.leather, g, { round: 0.025 });
    box(0.04, 0.2, 0.04, s * 0.32, 0.65, 0.15, K.steel, g);
    box(0.04, 0.2, 0.04, s * 0.32, 0.65, -0.12, K.steel, g);
    box(0.05, 0.52, 0.012, s * 0.15, 0.36, -0.072, K.hazard, back, { rx: 0.05 });
  }
  return g;
}
export function deskChair(parent) {
  const K = propMats(), g = new THREE.Group(); parent.add(g);
  for (let i = 0; i < 5; i++) {
    const a = i / 5 * Math.PI * 2;
    box(0.04, 0.03, 0.3, Math.sin(a) * 0.15, 0.05, Math.cos(a) * 0.15, K.dark, g, { ry: a });
  }
  cyl(0.03, 0.03, 0.36, 0, 0.24, 0, K.steel, g);
  box(0.44, 0.08, 0.42, 0, 0.45, 0, K.fabric, g, { round: 0.03 });
  box(0.42, 0.42, 0.07, 0, 0.74, 0.2, K.fabric, g, { rx: -0.1, round: 0.03 });
  return g;
}
