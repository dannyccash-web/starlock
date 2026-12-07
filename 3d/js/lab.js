// Starlock 3D — Science Lab (room 02).
//
// Walls: Images/Science_Lab_N.jpg (bare, same layout as the cryo bay), so the
// walls reuse the cryo kit. Furniture comes from the original 2D overlays,
// colour-graded to the new plates (tools/extract_lab.py), and is placed with
// the painter's perspective P(z) so each piece keeps its painted size.
// Lab wall index (js/scenes.js) → plate:  0 = Wall A (Science_Lab_2, bridge door),
// 1 = Wall C (Science_Lab_3, specimens), 2 = Wall B (Science_Lab_4, cryo door),
// 3 = Wall D (Science_Lab_1, workbench).
import * as THREE from 'three';
import { artMat, aBox, aCard, aInflated } from './art.js';
import { W, H, X, Y, P, WALL, BAYS, GAP, wallGroup, tiled, plateWall, panelsAt, plateDoor, floorAndCeiling, reader,
  propKit, doorSlab, jambs, DOOR } from './kit.js';

const T = 'lab_metal_tile';
const rng = (p, z0, z1, o = {}) => ({ p, z0, z1, ...o });

// click volumes (see cryo.js for the format)
export const LAB_HS = [
  { bridge_door_locked: { zoom: false, z1: 0.07 }, bridge_door_open: { zoom: false, z1: 0.07 }, bridge_keycard_reader: { z1: 0.06 },
    scilab_upgrade_terminal: { face: 'scilab_upgrade_terminal' }, scilab_upgrade_terminal_done: { face: 'scilab_upgrade_terminal' },
    scilab_lab_coat: rng(0.575, 0.3, 0.75), scilab_lab_coat_empty: rng(0.575, 0.3, 0.75),
    scilab_power_supply_hs: rng(0.499, 0.3, 0.53), scilab2_drawer_a_hs: rng(0.499, 0.3, 0.53), scilab2_drawer_b_hs: rng(0.499, 0.3, 0.53) },
  { scilab_specimen_terminal: { face: 'scilab_specimen_terminal' },
    scilab_diagram_glitch: { z1: 0.05 }, scilab_diagram_soundwaves: { z1: 0.05 },
    scilab_glitch1_pickup: rng(0.562, 0.12, 0.42), scilab_glitch2_pickup: rng(0.562, 0.12, 0.42), scilab_glitch3_examine: rng(0.562, 0.12, 0.42),
    scilab3_drawer_a_hs: rng(0.562, 0.3, 0.59), scilab3_drawer_b_hs: rng(0.562, 0.3, 0.59), scilab3_freq_emitter_hs: rng(0.562, 0.3, 0.6) },
  { scilab_log_terminal: { face: 'scilab_log_terminal' }, cryo_return_door: { zoom: false, z1: 0.07 },
    scilab_cabinet_lock_hs: rng(0.541, 0.3, 0.6), scilab_cabinet_door_first_open_hs: rng(0.541, 0.1, 0.57),
    scilab_signal_amplifier_hs: rng(0.541, 0.1, 0.5), scilab_cabinet_door_open_hs: rng(0.541, 0.1, 0.57),
    scilab_cabinet_door_close_hs: rng(0.541, 0.1, 0.57), scilab4_drawer_a_hs: rng(0.499, 0.3, 0.53) },
  { scilab_wall_d_drawer_hs: rng(0.569, 0.3, 0.6), scilab_workbench_hs: rng(0.569, 0.1, 0.62, { pitch: -50 }),
    scilab_backlight_display: { face: 'scilab_backlight' }, scilab_scanner_cover_hs: rng(0.622, 0.2, 0.66) },
];

// cut-out card from a painted overlay box [x0, y0, x1, y1] (+pad) at perspective p, placed at depth z
function propCard(name, box, p, z, parent, { pad = 4, part = null, emissive = 0, mat = null } = {}) {
  const [x0, y0, x1, y1] = [box[0] - pad, box[1] - pad, box[2] + pad, box[3] + pad];
  const w = p.w(x1 - x0), h = p.h(y1 - y0), cx = p.x((x0 + x1) / 2), cy = (p.y(y0) + p.y(y1)) / 2;
  let m = mat;
  if (!m && emissive) m = artMat(name, { png: true, roughness: 0.5, metalness: 0.2, emissive });
  return aCard(name, w, h, cx, cy, z, parent, { mat: m, part: part && [p.x(part[0]), p.y(part[3]), p.w(part[2] - part[0]), p.h(part[3] - part[1])] });
}

export function buildLab(root, M) {
  const lights = [], obstacles = [], walls = [], faces = {}, animated = [];
  const blockRect = (wall, x0, x1, z0, z1) => {
    wall.updateWorldMatrix(true, false);
    const pts = [[x0, z0], [x1, z0], [x0, z1], [x1, z1]].map(([x, z]) => new THREE.Vector3(x, 0, z).applyMatrix4(wall.matrixWorld));
    obstacles.push({ minX: Math.min(...pts.map((q) => q.x)), maxX: Math.max(...pts.map((q) => q.x)), minZ: Math.min(...pts.map((q) => q.z)), maxZ: Math.max(...pts.map((q) => q.z)) });
  };
  const plate = (n) => artMat(`lab_wall${n}`, { roughness: 0.58, metalness: 0.35 });
  const screen = (name, e = 0.3) => artMat(name, { roughness: 0.35, metalness: 0.4, emissive: e });

  floorAndCeiling(root, M, 'lab');

  // ---------------- WALL A — bridge door, coat stand, upgrade terminal ----------------
  let bridgeReader, bridgeDoor, coat;
  {
    const w = wallGroup(0, root); walls.push(w);
    const Pm = plate(2);
    plateWall(w, Pm, M, lights, { door: 'open', tile: T });
    panelsAt([-1.646, 1.646], Pm, w, T);
    plateDoor(Pm, w, { open: true, tile: T });
    bridgeReader = reader(w, Pm, M);
    // the bridge door slides into the wall; beyond it, a dark corridor (the bridge is not built yet)
    jambs(w, M, GAP);
    const slab = doorSlab(M, Pm, M.trimDark);
    slab.group.position.z = -GAP / 2; w.add(slab.group);
    const stub = new THREE.Mesh(new THREE.BoxGeometry(1.6, 2.3, 2.2), new THREE.MeshStandardMaterial({ color: 0x0d0f12, roughness: 0.8, metalness: 0.3, side: THREE.BackSide }));
    stub.position.set(0, 1.15, -GAP - 1.1); w.add(stub);
    const red = new THREE.PointLight(0xff3020, 0.8, 3, 2); red.position.set(0, 2.0, -GAP - 1.6); w.add(red);
    bridgeDoor = { slab: slab.group, wall: w, flag: 'bridge_door_unlocked', open: 0, dead: true };

    // coat stand with the lab coat (cut out of the overlay, given volume)
    const pc = P(0.575), cb = [230, 331, 513, 1008];
    coat = aInflated('lab_coat', pc.w(cb[2] - cb[0]), pc.h(cb[3] - cb[1]), 0.2, { back: 0.9 });
    coat.position.set(pc.x((cb[0] + cb[2]) / 2), pc.y(cb[3]), 0.42); w.add(coat);
    blockRect(w, pc.x(250), pc.x(490), 0.2, 0.65);

    // drawer cabinet with the card-upgrade terminal on top
    const p = P(0.499), k = propKit(w, p, 'lab_cab2', [1315, 580, 1802, 1002], T);
    k.box(1321, 950, 1797, 997, 0, 0.5); k.box(1328, 650, 1790, 950, 0, 0.48); k.box(1324, 630, 1793, 650, 0, 0.52);
    k.box(1345, 585, 1772, 630, 0, 0.3);
    blockRect(w, p.x(1321), p.x(1797), 0, 0.52);
    const uh = 0.5, uw = uh * 1110 / 925, ux = p.x(1566), uy = p.y(585), uz = 0.1, ud = 0.17;
    aBox(uw, uh, ud, ux, uy, uz, screen('lab_upgrade_term', 0.25), [ux - uw / 2, uy, uw, uh], w, { side: tiled(T), tile: 0.45 });
    faces.scilab_upgrade_terminal = { obj: w, cx: ux, cy: uy + uh / 2, z: uz + ud + 0.001, w: uw, h: uh, art: [405, 35, 1110, 925] };
  }

  // ---------------- WALL C — specimen monitor, diagrams, specimen desk ----------------
  const glitch = [];
  {
    const w = wallGroup(1, root); walls.push(w);
    const Pm = plate(3);
    plateWall(w, Pm, M, lights, { tile: T });
    panelsAt(BAYS, Pm, w, T);
    // monitor on a wheeled stand: stand from the overlay, screen from the close-up art
    const p = P(0.62), sb = [201, 295, 658, 1027];
    const mw = p.w(447), mh = mw * 824 / 1646, mx = p.x(430), my = p.y(440);
    propCard('lab_stand', sb, p, 0.36, w, { part: [sb[0] - 4, 560, sb[2] + 4, sb[3] + 4] });
    aBox(mw, mh, 0.07, mx, my - mh / 2, 0.33, screen('lab_specimen_term'), [mx - mw / 2, my - mh / 2, mw, mh], w, { side: M.trimDark });
    faces.scilab_specimen_terminal = { obj: w, cx: mx, cy: my, z: 0.401, w: mw, h: mh, art: [110, 80, 1646, 824] };
    blockRect(w, p.x(250), p.x(600), 0.15, 0.62);
    // diagrams pinned to the wall
    for (const [n, b] of [[1, [800, 343, 1122, 559]], [2, [1375, 340, 1714, 563]]])
      aBox(X(b[2]) - X(b[0]), Y(b[1]) - Y(b[3]), 0.01, (X(b[0]) + X(b[2])) / 2, Y(b[3]), 0.005, artMat(`lab_diagram${n}`, { roughness: 0.8, metalness: 0.05 }),
        [X(b[0]), Y(b[3]), X(b[2]) - X(b[0]), Y(b[1]) - Y(b[3])], w);
    // specimen desk with three sample wells
    const pd = P(0.562), k = propKit(w, pd, 'lab_desk', [840, 612, 1730, 1010], T);
    k.box(845, 950, 1723, 1006, 0, 0.562); k.box(857, 740, 1710, 950, 0, 0.54); k.box(850, 680, 1718, 740, 0, 0.58);
    k.box(881, 620, 1687, 680, 0, 0.3);
    blockRect(w, pd.x(845), pd.x(1723), 0, 0.58);
    [[1145, 498, 1227, 678], [1242, 499, 1324, 678], [1340, 500, 1422, 675]].forEach((b, i) => {
      const c = propCard(`lab_glitch${i + 1}`, b, pd, 0.2, w, { emissive: 0.6 });
      glitch.push(c);
    });
  }

  // ---------------- WALL B — log terminal, cryo door, tall cabinet ----------------
  let cryoReader, cabinet;
  {
    const w = wallGroup(2, root); walls.push(w);
    const Pm = plate(4);
    plateWall(w, Pm, M, lights, { door: 'open', tile: T });
    panelsAt([-1.646, 1.646], Pm, w, T);
    plateDoor(Pm, w, { open: true, tile: T });
    cryoReader = reader(w, Pm, M);
    // wall-mounted log monitor (close-up art, close-up proportions)
    const lw = X(540) - X(208), lh = lw * 754 / 1546, lx = (X(208) + X(540)) / 2, ly = Y(459.5);
    aBox(lw, lh, 0.05, lx, ly - lh / 2, 0, screen('lab_log_term'), [lx - lw / 2, ly - lh / 2, lw, lh], w, { side: M.trimDark });
    faces.scilab_log_terminal = { obj: w, cx: lx, cy: ly, z: 0.051, w: lw, h: lh, art: [200, 16, 1546, 754] };
    // drawer cabinet with the scanner device
    const p = P(0.499), k = propKit(w, p, 'lab_cab4', [120, 552, 610, 1002], T);
    k.box(127, 955, 603, 997, 0, 0.5); k.box(134, 655, 596, 955, 0, 0.48); k.box(130, 630, 599, 655, 0, 0.52);
    k.box(150, 560, 579, 630, 0.05, 0.36);
    blockRect(w, p.x(127), p.x(603), 0, 0.52);
    cabinet = tallCabinet(w, M, blockRect);
    animated.push(cabinet.group);
  }

  // ---------------- WALL D — workbench, tools, backlit display, shelving ----------------
  let scanner, cover, schem = [];
  {
    const w = wallGroup(3, root); walls.push(w);
    const Pm = plate(1);
    plateWall(w, Pm, M, lights, { tile: T });
    panelsAt(BAYS, Pm, w, T);
    const p = P(0.569), k = propKit(w, p, 'lab_bench', [120, 530, 1215, 1012], T);
    k.box(124, 930, 1209, 1007, 0, 0.569); k.box(139, 690, 1195, 930, 0, 0.55); k.box(131, 630, 1203, 690, 0, 0.59);
    k.box(157, 540, 1176, 630, 0, 0.2);
    blockRect(w, p.x(124), p.x(1209), 0, 0.6);
    scanner = propCard('lab_scanner', [568, 578, 766, 637], p, 0.36, w);
    aCard('lab_tools', X(1130) - X(160), Y(110) - Y(528), (X(160) + X(1130)) / 2, (Y(110) + Y(528)) / 2, 0.16, w);
    // backlit display (close-up art) with the schematics that get placed on it
    const b = [806, 312, 1117, 512], bw = X(b[2]) - X(b[0]), bh = bw * 932 / 1408, bx = (X(b[0]) + X(b[2])) / 2, by = Y((b[1] + b[3]) / 2);
    aBox(bw, bh, 0.05, bx, by - bh / 2, 0, artMat('lab_backlight', { roughness: 0.4, metalness: 0.2, emissive: 0.55 }), [bx - bw / 2, by - bh / 2, bw, bh], w, { side: M.trimDark });
    faces.scilab_backlight = { obj: w, cx: bx, cy: by, z: 0.051, w: bw, h: bh, art: [256, 84, 1408, 932] };
    for (const [n, sb] of [[1, [864, 328, 1066, 497]], [2, [862, 326, 1064, 496]]]) {
      const c = propCard(`lab_schematic${n}`, sb, P(0), 0.053 + n * 0.001, w);
      schem.push(c);
    }
    // open shelving on castors
    const pr = P(0.622), rb = [1332, 253, 1788, 1018];
    propCard('lab_rack', rb, pr, 0.6, w);
    const back = propCard('lab_rack', rb, pr, 0.2, w); back.material = back.material.clone(); back.material.color.setScalar(0.45);
    for (const sy of [262, 392, 500, 610, 716, 832, 938]) {
      const s = new THREE.Mesh(new THREE.BoxGeometry(pr.w(1756 - 1362), 0.014, 0.4), tiled(T));
      s.position.set(pr.x(1559), pr.y(sy) - 0.012, 0.4); s.castShadow = s.receiveShadow = true; w.add(s);
    }
    blockRect(w, pr.x(1340), pr.x(1780), 0.15, 0.64);
    cover = propCard('lab_scanner_cover', [1512, 798, 1615, 842], pr, 0.45, w);
  }

  function sync(has) {
    bridgeReader.set(has('bridge_door_unlocked'));
    cryoReader.set(has('lab_door_unlocked'));
    glitch[0].visible = has('specimen1_active') && !has('glitch1_taken');
    glitch[1].visible = has('specimen2_active') && !has('glitch2_taken');
    glitch[2].visible = has('specimen3_active');
    cabinet.lock.visible = !has('cabinet_unlocked');
    cabinet.group.userData.target = has('cabinet_door_open') ? 1 : 0;
    cabinet.amp.visible = has('cabinet_opened') && !has('amplifier_taken');
    scanner.visible = !has('scanner_built');
    cover.visible = !has('scanner_cover_taken');
    schem[0].visible = has('schematic1_placed');
    schem[1].visible = has('schematic2_placed');
  }

  function update(dt) {
    let moving = false;
    for (const c of animated) {
      const u = c.userData;
      if (u.open === u.target) continue;
      u.open = u.target > u.open ? Math.min(u.target, u.open + dt / 0.8) : Math.max(u.target, u.open - dt / 0.8);
      const e = u.open < 0.5 ? 4 * u.open ** 3 : 1 - (-2 * u.open + 2) ** 3 / 2;
      u.left.rotation.y = -e * THREE.MathUtils.degToRad(105);
      u.right.rotation.y = e * THREE.MathUtils.degToRad(105);
      moving = true;
    }
    return moving;
  }

  return { walls, lights, obstacles, faces, sync, update, hs: LAB_HS, bridgeDoor };
}

// Tall two-door storage cabinet (Science Lab 4). Doors hinge at the outer edges.
function tallCabinet(w, M, blockRect) {
  const p = P(0.541), b = [1375, 271, 1745, 1003], S = tiled(T);
  const g = new THREE.Group(); w.add(g);
  const front = artMat('lab_tall', { roughness: 0.5, metalness: 0.45 });
  const R = p.rect(...b);
  const x0 = p.x(b[0]), x1 = p.x(b[2]), y0 = 0, y1 = p.y(b[1]), d = 0.52, t = 0.03;
  const ox0 = p.x(1395), ox1 = p.x(1725), oy0 = p.y(955), oy1 = p.y(292);       // door opening
  const box = (bx0, bx1, by0, by1, z0, z1, mat = front) => aBox(bx1 - bx0, by1 - by0, z1 - z0, (bx0 + bx1) / 2, by0, z0, mat, R, g, { side: S, tile: 0.45 });
  box(x0, ox0, y0, y1, 0, d); box(ox1, x1, y0, y1, 0, d);                         // sides with frame
  box(ox0, ox1, oy1, y1, 0, d); box(ox0, ox1, y0, oy0, 0, d);                     // top / plinth
  const inside = artMat('lab_tall_inside', { roughness: 0.6, metalness: 0.35 });
  aBox(ox1 - ox0, oy1 - oy0, 0.02, (ox0 + ox1) / 2, oy0, 0.01, inside, [ox0, oy0, ox1 - ox0, oy1 - oy0], g);
  const Pin = P(0.3);
  for (const sy of [408, 513, 612, 712, 818]) {                                    // shelves (painted front-edge heights)
    const s = new THREE.Mesh(new THREE.BoxGeometry(ox1 - ox0, 0.018, d - 0.06), S);
    s.position.set((ox0 + ox1) / 2, Pin.y(sy) - 0.009, (d - 0.06) / 2 + 0.03); s.castShadow = s.receiveShadow = true; g.add(s);
  }
  // doors: hinge pivots at the opening's outer edges, front shows the closed cabinet art
  const leaf = (hx, ex) => {
    const piv = new THREE.Group(); piv.position.set(hx, 0, d); g.add(piv);
    const lw = Math.abs(ex - hx), cx = (hx + ex) / 2 - hx;
    const geoR = [R[0] - hx, R[1], R[2], R[3]];
    aBox(lw, oy1 - oy0, t, cx, oy0, -t, front, geoR, piv, { side: S, tile: 0.45 });
    return piv;
  };
  const mid = (ox0 + ox1) / 2;
  const left = leaf(ox0, mid - 0.002), right = leaf(ox1, mid + 0.002);
  g.userData = { left, right, open: 0, target: 0 };
  const lock = propCard('lab_tall_lock', [1488, 550, 1628, 669], p, d + 0.02, g);
  const amp = propCard('lab_amplifier', [1519, 683, 1599, 724], Pin, 0.3, g);
  blockRect(w, x0, x1, 0, d + 0.05);
  return { group: g, lock, amp };
}
