// Starlock 3D — reusable modelled parts. All dimensions in metres.
import * as THREE from 'three';

// ---------- helpers ----------
// Box-projected UVs in object space so textures keep a consistent
// real-world scale on every mesh (1 UV unit = 1 metre).
export function boxUV(geom) {
  const g = geom.index ? geom.toNonIndexed() : geom;
  if (!g.attributes.normal) g.computeVertexNormals();
  const p = g.attributes.position, n = g.attributes.normal;
  const uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) {
    const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)), az = Math.abs(n.getZ(i));
    let u, v;
    if (ax >= ay && ax >= az) { u = p.getZ(i); v = p.getY(i); }
    else if (ay >= az) { u = p.getX(i); v = p.getZ(i); }
    else { u = p.getX(i); v = p.getY(i); }
    uv[i * 2] = u; uv[i * 2 + 1] = v;
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return g;
}

export function mesh(geom, mat, x = 0, y = 0, z = 0, parent = null, { uv = true, shadow = true } = {}) {
  const m = new THREE.Mesh(uv ? boxUV(geom) : geom, mat);
  m.position.set(x, y, z);
  m.castShadow = shadow; m.receiveShadow = true;
  if (parent) parent.add(m);
  return m;
}

// Box positioned by its min corner-ish convenience: centre x, bottom y, back z
export function box(w, h, d, mat, cx, by, bz, parent, opts) {
  return mesh(new THREE.BoxGeometry(w, h, d), mat, cx, by + h / 2, bz + d / 2, parent, opts);
}

export function chamferRect(w, h, c, cx = 0, cy = 0) {
  const s = new THREE.Shape();
  const x0 = cx - w / 2, x1 = cx + w / 2, y0 = cy - h / 2, y1 = cy + h / 2;
  s.moveTo(x0 + c, y0); s.lineTo(x1 - c, y0); s.lineTo(x1, y0 + c); s.lineTo(x1, y1 - c);
  s.lineTo(x1 - c, y1); s.lineTo(x0 + c, y1); s.lineTo(x0, y1 - c); s.lineTo(x0, y0 + c); s.closePath();
  return s;
}

function holePath(w, h, c) {
  const s = chamferRect(w, h, c);
  return new THREE.Path(s.getPoints().reverse());
}

// Octagonal (chamfered) raised frame, extruded toward +z.
export function octFrame(w, h, c, border, depth, mat, bevel = 0.012) {
  const s = chamferRect(w, h, c);
  s.holes.push(holePath(w - border * 2, h - border * 2, Math.max(0.01, c - border * 0.45)));
  const g = new THREE.ExtrudeGeometry(s, {
    depth, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 2, curveSegments: 1,
  });
  return mesh(g, mat);
}

export function octPlate(w, h, c, depth, mat, bevel = 0.006) {
  const g = new THREE.ExtrudeGeometry(chamferRect(w, h, c), {
    depth, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 1,
  });
  return mesh(g, mat);
}

export function tube(points, r, mat, parent, segs = 64, closed = false) {
  const curve = new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(...p)), closed, 'catmullrom', 0.15);
  return mesh(new THREE.TubeGeometry(curve, segs, r, 10, closed), mat, 0, 0, 0, parent, { uv: false });
}

// Straight pipe from a to b
export function pipe(a, b, r, mat, parent) {
  const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b);
  const len = A.distanceTo(B);
  const m = mesh(new THREE.CylinderGeometry(r, r, len, 12), mat, 0, 0, 0, parent);
  m.position.copy(A).add(B).multiplyScalar(0.5);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), B.clone().sub(A).normalize());
  return m;
}

function plane(w, h, mat, x, y, z, parent) {
  return mesh(new THREE.PlaneGeometry(w, h), mat, x, y, z, parent, { uv: false, shadow: false });
}

// ---------- room-scale constants ----------
export const ROOM = { W: 4.877, H: 2.438 }; // 16 ft x 16 ft x 8 ft
export const PANEL = { bottom: 0.34, h: 1.58, w: 1.28 };
// Three bays per wall, separated by pilasters
export const BAYS = [-1.6, 0, 1.6];
export const PILASTERS = [-2.39, -0.8, 0.8, 2.39];

// ---------- wall shell: back plate, pilasters, plinth, pipes, lights ----------
// Local frame: wall runs along x (-W/2..W/2), face at z = 0, room is +z.
// gap: [x0, x1] opening (e.g. a door) where the plinth and floor pipe stop.
export function wallShell(M, lights, { bays = BAYS, gap = null } = {}) {
  const { W, H } = ROOM;
  const g = new THREE.Group();
  const runs = gap ? [[-W / 2, gap[0]], [gap[1], W / 2]] : [[-W / 2, W / 2]];
  // back plate
  box(W, H, 0.04, M.wallDark, 0, 0, -0.04, g);
  // plinth
  for (const [a, b] of runs) {
    box(b - a, 0.14, 0.11, M.wallDark, (a + b) / 2, 0, 0, g);
    box(b - a, 0.02, 0.12, M.trimDark, (a + b) / 2, 0.14, 0, g);
    pipe([a, 0.27, 0.075], [b, 0.27, 0.075], 0.02, M.trimDark, g);
  }
  // header band + ceiling cove
  box(W, 0.16, 0.07, M.wallDark, 0, 2.06, 0, g);
  box(W, 0.012, 0.075, M.trim, 0, 2.06, 0, g);
  box(W, H - 2.22, 0.26, M.ceiling, 0, 2.22, 0, g);
  box(W, 0.02, 0.27, M.trimDark, 0, 2.22, 0, g);
  // pipes
  pipe([-W / 2, 2.18, 0.10], [W / 2, 2.18, 0.10], 0.018, M.trimDark, g);
  pipe([-W / 2, 2.13, 0.09], [W / 2, 2.13, 0.09], 0.011, M.trim, g);
  // pilasters
  for (const px of PILASTERS) {
    box(0.14, 2.06, 0.1, M.wall, px, 0, 0, g);
    box(0.2, 0.16, 0.14, M.wallDark, px, 0, 0, g); // flared foot
    box(0.155, 0.02, 0.112, M.trim, px, 1.5, 0, g);
    // louvres top & bottom
    plane(0.07, 0.15, M.louver, px, 1.83, 0.101, g);
    plane(0.07, 0.15, M.louver, px, 0.42, 0.101, g);
    // pipe couplers
    mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.05, 12), M.trim, px, 0.27, 0.075, g).rotation.z = Math.PI / 2;
  }
  // plinth grilles
  for (const bx of bays) {
    if (gap && bx > gap[0] && bx < gap[1]) continue;
    plane(0.16, 0.07, M.grille, bx, 0.075, 0.111, g);
    plane(0.12, 0.07, M.grille, bx - 0.5, 0.075, 0.111, g);
    plane(0.12, 0.07, M.grille, bx + 0.5, 0.075, 0.111, g);
  }
  // light fixtures + a spot light per bay
  for (const bx of bays) {
    box(0.4, 0.035, 0.12, M.trimDark, bx, 2.02, 0.03, g);
    box(0.33, 0.008, 0.07, M.lamp, bx, 2.012, 0.06, g, { shadow: false });
    const s = new THREE.SpotLight(0xfff1de, 14, 0, 1.05, 0.85, 2);
    s.position.set(bx, 1.99, 0.17);
    s.target.position.set(bx, 0.7, -0.05);
    s.castShadow = true;
    s.shadow.mapSize.set(1024, 1024);
    s.shadow.bias = -0.0004; s.shadow.normalBias = 0.02;
    s.shadow.camera.near = 0.05; s.shadow.camera.far = 6;
    g.add(s, s.target);
    lights.push(s);
  }
  return g;
}

// Standard octagonal wall bay (raised double frame + inner plate)
export function panelBay(M, cx, { hatch = 'right', hatch2 = false } = {}) {
  const g = new THREE.Group();
  const cy = PANEL.bottom + PANEL.h / 2;
  const w = PANEL.w;
  const outer = octFrame(w, 1.58, 0.16, 0.08, 0.035, M.trim);
  outer.position.set(cx, cy, 0.0); g.add(outer);
  const inner = octFrame(w - 0.14, 1.44, 0.13, 0.022, 0.018, M.trimDark, 0.004);
  inner.position.set(cx, cy, 0.0); g.add(inner);
  const plate = octPlate(w - 0.16, 1.42, 0.125, 0.012, M.panel, 0.003);
  plate.position.set(cx, cy, 0.0); g.add(plate);
  // vertical vent slots near the top corners
  plane(0.03, 0.17, M.louver, cx - (w / 2 - 0.14), cy + 0.42, 0.017, g);
  // access hatch(es)
  const ho = w / 2 - 0.26;
  const hx = hatch === 'right' ? cx + ho : cx - ho;
  box(0.13, 0.17, 0.008, M.trim, hx, PANEL.bottom + 0.14, 0.014, g);
  if (hatch2) box(0.13, 0.17, 0.008, M.trim, cx - ho, PANEL.bottom + 0.14, 0.014, g);
  for (const [dx, dy] of [[-0.05, 0.02], [0.05, 0.02], [-0.05, 0.15], [0.05, 0.15]]) {
    mesh(new THREE.SphereGeometry(0.006, 6, 4), M.trimDark, hx + dx, PANEL.bottom + 0.14 + dy, 0.024, g);
  }
  return g;
}

// Sealed bulkhead door with label, window, hazard bands, latch housing
export function bulkheadDoor(M, label, labelTex) {
  const g = new THREE.Group();
  const frame = octFrame(1.24, 2.04, 0.17, 0.11, 0.06, M.trim, 0.015);
  frame.position.set(0, 1.02, 0); g.add(frame);
  const frame2 = octFrame(1.06, 1.88, 0.13, 0.025, 0.035, M.trimDark, 0.006);
  frame2.position.set(0, 1.02, 0); g.add(frame2);
  const slab = octPlate(1.0, 1.83, 0.11, 0.03, M.panel, 0.006);
  slab.position.set(0, 1.02, 0.0); g.add(slab);
  // window
  const win = octFrame(0.3, 0.17, 0.035, 0.03, 0.025, M.trim, 0.006);
  win.position.set(0, 1.69, 0.03); g.add(win);
  plane(0.25, 0.12, M.glassDark, 0, 1.69, 0.04, g);
  // label
  const lm = new THREE.MeshStandardMaterial({ map: labelTex, transparent: true, roughness: 0.8, emissive: 0xffffff, emissiveMap: labelTex, emissiveIntensity: 0.08 });
  plane(0.5, 0.095, lm, 0, 1.49, 0.0375, g);
  // hazard bands
  plane(0.7, 0.075, M.hazard, -0.15, 1.06, 0.038, g);
  plane(0.86, 0.075, M.hazard, 0, 0.19, 0.038, g);
  // latch housing
  const lh = octPlate(0.19, 0.27, 0.03, 0.05, M.trim, 0.008);
  lh.position.set(0.36, 1.0, 0.03); g.add(lh);
  box(0.11, 0.1, 0.02, M.void, 0.36, 0.98, 0.07, g);
  pipe([0.31, 1.02, 0.085], [0.41, 1.02, 0.085], 0.012, M.trim, g);
  box(0.12, 0.02, 0.01, M.trimDark, 0.36, 0.89, 0.085, g);
  g.userData.label = label;
  return g;
}

export function keycardReader(M) {
  const g = new THREE.Group();
  box(0.06, 0.17, 0.03, M.trimDark, 0, 0, 0, g);
  box(0.04, 0.12, 0.01, M.void, 0, 0.025, 0.03, g);
  const led = box(0.012, 0.035, 0.004, M.ledRed, 0, 0.1, 0.04, g, { shadow: false });
  g.userData.led = led;
  return g;
}

// Floor locker chest with combination display
export function chest(M, digitsTex) {
  const g = new THREE.Group();
  const w = 0.56, h = 0.32, d = 0.36;
  box(w - 0.04, h - 0.04, d - 0.04, M.chest, 0, 0.02, -d / 2 + 0.02, g);
  box(w, 0.03, d, M.chest, 0, h - 0.07, -d / 2, g); // lid seam band
  box(w - 0.02, 0.04, d - 0.02, M.chest, 0, h - 0.04, -d / 2 + 0.01, g);
  box(w, 0.03, d, M.trimDark, 0, 0, -d / 2, g);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    box(0.05, h, 0.05, M.trimDark, sx * (w / 2 - 0.025), 0, sz * (d / 2 - 0.025) - 0.025, g);
    box(0.06, 0.05, 0.06, M.trim, sx * (w / 2 - 0.03), h - 0.045, sz * (d / 2 - 0.03) - 0.03, g);
  }
  // lock plate + digits
  const lp = octPlate(0.15, 0.08, 0.015, 0.012, M.trim, 0.004);
  lp.position.set(0, h - 0.085, d / 2 - 0.01); g.add(lp);
  plane(0.1, 0.035, new THREE.MeshStandardMaterial({ map: digitsTex, roughness: 0.5 }), 0, h - 0.085, d / 2 + 0.007, g);
  box(w - 0.16, 0.02, 0.005, M.trimDark, 0, 0.06, d / 2 - 0.02, g);
  return g;
}

// Wall-mounted monitor (cryo control terminal)
export function terminal(M) {
  const g = new THREE.Group();
  const bez = octPlate(0.98, 0.56, 0.05, 0.05, M.trimDark, 0.01);
  g.add(bez);
  const rim = octFrame(0.9, 0.48, 0.035, 0.03, 0.02, M.trim, 0.005);
  rim.position.z = 0.05; g.add(rim);
  plane(0.8, 0.39, M.screen, 0, 0, 0.061, g);
  // side controls
  for (let i = 0; i < 3; i++) {
    const b = mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.01, 12), i === 1 ? M.wireOrange : M.trimDark, -0.43, 0.08 - i * 0.06, 0.06, g);
    b.rotation.x = Math.PI / 2;
  }
  const knob = mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.02, 16), M.trim, 0.43, -0.1, 0.06, g);
  knob.rotation.x = Math.PI / 2;
  for (let i = 0; i < 4; i++) box(0.012, 0.006, 0.004, i < 2 ? M.ledRed : M.amber, 0.43, 0.13 - i * 0.02, 0.056, g, { shadow: false });
  for (let i = 0; i < 5; i++) box(0.04, 0.012, 0.008, M.trim, -0.1 + i * 0.05, -0.255, 0.05, g);
  return g;
}

// EVA suit, built from primitives. withHelmet / withBoots options.
export function evaSuit(M, { helmet = true, boots = true } = {}) {
  const g = new THREE.Group();
  const cap = (r, l, x, y, z, mat = M.suit, rz = 0, rx = 0) => {
    const m = mesh(new THREE.CapsuleGeometry(r, l, 6, 14), mat, x, y, z, g);
    m.rotation.z = rz; m.rotation.x = rx; return m;
  };
  // legs
  for (const s of [-1, 1]) {
    cap(0.075, 0.3, s * 0.1, 0.62, 0, M.suit, s * 0.03);
    cap(0.065, 0.3, s * 0.11, 0.27, 0.0);
    box(0.11, 0.1, 0.03, M.suitDark, s * 0.105, 0.42, 0.05, g); // knee pad
    if (boots) { box(0.12, 0.13, 0.22, M.suitDark, s * 0.11, 0.0, -0.08, g); }
  }
  // hips/belt
  cap(0.15, 0.12, 0, 0.84, 0, M.suit, Math.PI / 2).scale.set(1, 1, 0.75);
  box(0.34, 0.05, 0.22, M.suitDark, 0, 0.84, -0.11, g);
  // torso
  const torso = cap(0.17, 0.22, 0, 1.13, 0); torso.scale.set(1.05, 1, 0.72);
  box(0.22, 0.2, 0.06, M.suitDark, 0, 1.08, 0.08, g); // chest pack
  box(0.16, 0.05, 0.02, M.amber, 0, 1.2, 0.135, g, { shadow: false }).scale.set(0.3, 0.2, 1);
  box(0.3, 0.36, 0.12, M.suitDark, 0, 0.98, -0.2, g); // life-support pack
  // shoulders + arms
  for (const s of [-1, 1]) {
    mesh(new THREE.SphereGeometry(0.085, 14, 10), M.suit, s * 0.21, 1.3, 0, g);
    cap(0.06, 0.24, s * 0.24, 1.11, 0, M.suit, s * 0.1);
    cap(0.055, 0.22, s * 0.265, 0.82, 0.02, M.suit, s * 0.04);
    box(0.08, 0.1, 0.08, M.suitDark, s * 0.27, 0.62, -0.02, g); // glove
  }
  // neck ring
  const ring = mesh(new THREE.TorusGeometry(0.1, 0.02, 8, 24), M.trim, 0, 1.4, 0, g);
  ring.rotation.x = Math.PI / 2;
  if (helmet) g.add(evaHelmet(M, 0, 1.52, 0));
  return g;
}

export function evaHelmet(M, x, y, z) {
  const g = new THREE.Group();
  mesh(new THREE.SphereGeometry(0.135, 24, 18), M.suit, 0, 0, 0, g);
  const v = mesh(new THREE.SphereGeometry(0.138, 24, 18, -Math.PI * 0.38, Math.PI * 0.76, Math.PI * 0.28, Math.PI * 0.4), M.visor, 0, 0, 0, g, { uv: false });
  const r = mesh(new THREE.TorusGeometry(0.1, 0.018, 8, 24), M.trimDark, 0, -0.1, 0, g);
  r.rotation.x = Math.PI / 2;
  g.position.set(x, y, z);
  return g;
}

// Crumpled sheet in the shape of a polygon (used for the foil jacket)
export function crumpledSheet(poly, w, h, mat, amp = 0.012, seg = [36, 54]) {
  const geo = new THREE.PlaneGeometry(w, h, seg[0], seg[1]);
  geo.translate(0, -h / 2, 0); // top edge at y = 0
  const pos = geo.attributes.position;
  const inside = (x, y) => {
    let c = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const [xi, yi] = poly[i], [xj, yj] = poly[j];
      if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) c = !c;
    }
    return c;
  };
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i);
    const n = Math.sin(x * 41 + y * 13) * Math.cos(y * 33 - x * 19) * 0.7 + Math.sin(x * 97 - y * 71) * 0.3 + (Math.random() - 0.5) * 0.25;
    const bulge = Math.max(0, 0.03 - Math.abs(x) * 0.08) * (1 - Math.abs(y + h / 2) / h);
    pos.setZ(i, n * amp + bulge);
  }
  const idx = geo.index.array, keep = [];
  for (let t = 0; t < idx.length; t += 3) {
    const a = idx[t], b = idx[t + 1], c = idx[t + 2];
    const cx = (pos.getX(a) + pos.getX(b) + pos.getX(c)) / 3, cy = (pos.getY(a) + pos.getY(b) + pos.getY(c)) / 3;
    if (inside(cx, cy)) keep.push(a, b, c);
  }
  geo.setIndex(keep);
  geo.computeVertexNormals();
  return mesh(geo, mat, 0, 0, 0, null, { uv: false });
}

// Cryo pod. open: front glass absent; occupant: suited figure inside.
export function cryoPod(M, { open = true, occupant = false } = {}) {
  const g = new THREE.Group();
  const R = 0.38;
  const cyl = (rt, rb, h, y, mat, segs = 40, o = {}) =>
    mesh(new THREE.CylinderGeometry(rt, rb, h, segs, 1, o.open ?? false, o.ts ?? 0, o.tl ?? Math.PI * 2), mat, 0, y + h / 2, 0, g, { uv: o.uv ?? true });
  // base
  cyl(0.44, 0.45, 0.1, 0, M.wallDark);
  cyl(0.42, 0.43, 0.07, 0.1, M.trimDark);
  cyl(R + 0.01, R + 0.02, 0.03, 0.17, M.trim);
  cyl(R - 0.04, R - 0.04, 0.01, 0.2, M.floor);
  // amber floor lights
  for (const a of [-0.5, 0.5]) box(0.05, 0.008, 0.012, M.amber, Math.sin(a) * 0.3, 0.201, Math.cos(a) * 0.3, g, { shadow: false });
  // back shell (outside) + padded interior
  const ts = Math.PI * 0.36, tl = Math.PI * 1.28;
  cyl(R, R, 1.52, 0.2, M.trimDark, 40, { open: true, ts, tl });
  cyl(R - 0.025, R - 0.025, 1.52, 0.2, M.padded, 40, { open: true, ts, tl, uv: false });
  // blue-grey side panels
  for (const s of [-1, 1]) {
    const p = cyl(R + 0.012, R + 0.012, 1.3, 0.3, M.podSide, 16, { open: true, ts: s > 0 ? Math.PI * 0.4 : Math.PI * 1.35, tl: Math.PI * 0.25 });
    p.material = M.podSide;
  }
  // front posts at the opening edges
  for (const s of [-1, 1]) {
    const a = s * Math.PI * 0.36;
    box(0.045, 1.56, 0.05, M.trim, Math.sin(a) * R, 0.18, Math.cos(a) * R - 0.025, g);
    box(0.02, 0.1, 0.02, M.void, Math.sin(a) * (R - 0.01), 0.95, Math.cos(a) * R + 0.02, g);
  }
  // top
  cyl(R + 0.03, R + 0.02, 0.08, 1.72, M.trimDark);
  cyl(R + 0.05, R + 0.05, 0.11, 1.8, M.trim);
  cyl(R - 0.02, R + 0.03, 0.05, 1.91, M.trimDark);
  box(0.14, 0.05, 0.02, M.void, 0, 1.83, R + 0.045, g);
  for (const s of [-1, 1]) box(0.06, 0.04, 0.02, M.void, s * 0.22, 1.835, R + 0.01, g);
  box(0.18, 0.012, 0.04, M.lampSoft, 0, 1.715, -0.2, g, { shadow: false });
  if (!open) {
    const glass = cyl(R - 0.005, R - 0.005, 1.52, 0.2, M.frost, 40, { open: true, ts: -Math.PI * 0.36, tl: Math.PI * 0.72, uv: false });
    glass.castShadow = false;
    glass.userData.isGlass = true;
    g.userData.glass = glass;
    box(0.012, 1.5, 0.01, M.trimDark, 0, 0.21, R - 0.01, g); // door seam
  }
  if (occupant) {
    const s = evaSuit(M, { helmet: true, boots: true });
    s.position.set(0, 0.22, -0.06);
    s.scale.setScalar(0.93);
    g.add(s);
  }
  return g;
}

// ======================================================================
// Art-textured parts: surfaces cut from the original 2D wall plates
// (see tools/extract_art.py). Every piece of one object shares a single
// planar mapping, so the painting lines up across frame, recess and slab.
// ======================================================================
const artLoader = new THREE.TextureLoader();
const artCache = {};
export function artMaterial(name, { roughness = 0.6, metalness = 0.3, normalScale = 0.55 } = {}) {
  if (artCache[name]) return artCache[name];
  const map = artLoader.load(`textures/art/${name}.jpg`);
  map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8;
  const normalMap = artLoader.load(`textures/art/${name}_n.jpg`);
  return (artCache[name] = new THREE.MeshStandardMaterial({
    map, normalMap, normalScale: new THREE.Vector2(normalScale, normalScale), roughness, metalness,
  }));
}

// u,v from object-space x,y over the rectangle (x0, y0, w, h)
export function planarUV(geom, x0, y0, w, h) {
  const p = geom.attributes.position;
  const uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) { uv[i * 2] = (p.getX(i) - x0) / w; uv[i * 2 + 1] = (p.getY(i) - y0) / h; }
  geom.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return geom;
}

function artExtrude(shape, depth, bevel, mat, rect, z, parent) {
  const g = new THREE.ExtrudeGeometry(shape, {
    depth, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 2, curveSegments: 1,
  });
  planarUV(g, ...rect);
  const m = new THREE.Mesh(g, mat);
  m.position.z = z; m.castShadow = true; m.receiveShadow = true;
  parent.add(m);
  return m;
}

// Bulkhead door sized to the painting: outer frame, recessed channel, door slab.
// dims (metres, door centred on x = 0, floor at y = 0) are measured from the plate.
export function artDoor(mat, { w = 1.336, h = 2.04, c = 0.22, holeW = 1.116, holeTop = 1.93, holeBottom = 0.07, holeC = 0.13,
  slabW = 0.909, slabTop = 1.818, slabBottom = 0.07, slabC = 0.09 } = {}) {
  const g = new THREE.Group();
  const rect = [-w / 2, 0, w, h];
  const outer = chamferRect(w, h, c, 0, h / 2);
  artExtrude(outer, 0.012, 0, mat, rect, 0, g);                         // recessed channel (backing)
  const frame = chamferRect(w, h, c, 0, h / 2);
  frame.holes.push(new THREE.Path(chamferRect(holeW, holeTop - holeBottom, holeC, 0, (holeTop + holeBottom) / 2).getPoints().reverse()));
  artExtrude(frame, 0.055, 0.012, mat, rect, 0.0, g);                  // raised frame moulding
  artExtrude(chamferRect(slabW, slabTop - slabBottom, slabC, 0, (slabTop + slabBottom) / 2), 0.03, 0.006, mat, rect, 0.012, g);
  return g;
}

// Wall bay (raised frame + inner rim + plate) with the painted panel mapped over it
export function artPanelBay(mat, cx, { w = 1.28, h = 1.68, bottom = 0.3, c = 0.2, border = 0.08 } = {}) {
  const g = new THREE.Group();
  const cy = bottom + h / 2;
  const rect = [cx - w / 2, bottom, w, h];
  artExtrude(chamferRect(w - 0.1, h - 0.1, c - 0.04, cx, cy), 0.008, 0.003, mat, rect, 0, g);   // plate
  const outer = chamferRect(w, h, c, cx, cy);
  outer.holes.push(new THREE.Path(chamferRect(w - border * 2, h - border * 2, c - border * 0.45, cx, cy).getPoints().reverse()));
  artExtrude(outer, 0.03, 0.01, mat, rect, 0, g);                       // raised frame
  return g;
}

// Keycard reader plate textured from the painting, plus a live status LED
export function artReader(mat, M, { w = 0.095, h = 0.3 } = {}) {
  const g = new THREE.Group();
  box(w + 0.01, h + 0.01, 0.025, M.trimDark, 0, -h / 2 - 0.005, 0, g);
  const face = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
  face.position.set(0, 0, 0.0255); g.add(face);
  // LED sits over the painted light window (measured from the plate)
  const led = box(0.032, 0.08, 0.004, M.ledRed, -0.001, 0.033 - 0.04, 0.026, g, { shadow: false });
  g.userData.led = led;
  return g;
}
