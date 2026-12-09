// Starlock — the rooms beyond the cryo bay and the science lab, described for
// ship.js. All x / y numbers in walls are 1920 x 1080 plate pixels of that
// wall's painting (Images/Starlock_Room_Walls_Masters.zip, half size); depths
// (z) and room positions are metres.
//
// World layout (x = along the ship, bow +x; port = -z, starboard = +z):
//   Engineering — two crew-quarters passages (cabins outboard) — Shuttle Bay —
//   Cryo Sleep — Science Lab — Bridge
//
// Wall k: 0 = -z side, 1 = +x side, 2 = +z side, 3 = -x side of the room, as in
// the cryo bay. Each wall's own x runs left to right as you face it.
//
// Props:  ['p', x0, x1, [[row, depth], ...]]  relief following a profile
//         ['s', x0, y0, x1, y1, depth]        box standing out from the wall
//         ['pipe', x0, x1, row, radiusPx, z]  ['vpipe', col, row0, row1, radiusPx, z]
//         ['disc', cx, cy, radiusPx, depth]   ['ring', cx, cy, radiusPx, tube, z]
//         ['red', x, y]                       red warning lamp with its own light
// Holes:  { r: [x0, y0, x1, y1], c: corner chamfer px, door: key, label }
//         Two rooms' holes with the same door key make one sliding door.
import * as THREE from 'three';
import { propMats, flightChair, deskChair, box, cyl, stencil, addObstacleWorld } from './ship.js';
import { chest } from './cryo.js';

const W = 6.096, GAP = 0.3, FT = 0.3048;
const LAB_X = W + GAP;
export const BRIDGE_X = LAB_X + W + GAP;
export const BAY_X = -(W + GAP);
const PASS_LEN = 12.192, PASS_W = 2.95;
export const PASS_X = BAY_X - W / 2 - GAP - PASS_LEN / 2;
const PORT_Z = -1.599, STBD_Z = 1.586;                 // centred on the painted doors at both ends
export const ENG_X = PASS_X - PASS_LEN / 2 - GAP - W / 2;
const CAB = 12 * FT;
const CAB_PORT_Z = PORT_Z - PASS_W / 2 - GAP - CAB / 2, CAB_STBD_Z = STBD_Z + PASS_W / 2 + GAP + CAB / 2;
const CAB_FORE_X = PASS_X + PASS_LEN / 4, CAB_AFT_X = PASS_X - PASS_LEN / 4;

const L16 = [350, 960, 1570];
const wall20 = (k, tex, o = {}) => ({ k, tex, pw: 1920, ext: true, len: W, lights: L16, pil: true, ...o });

// ================================================================= BRIDGE
const bridge = {
  id: 'bridge', name: 'Bridge', centre: [BRIDGE_X, 0], size: [W, W], light: 0xe6eef7, lightI: 5.5, fill: 0xb8c8dc, fillI: 2,
  walls: [
    wall20(3, 'bridge_aft', {
      holes: [{ r: [745, 225, 1180, 815], c: 40, door: 'lab_bridge', label: 'Door — 02: Science Lab' }],
      props: [['s', 250, 300, 480, 740, 0.15], ['s', 1405, 300, 1720, 545, 0.03], ['s', 1465, 570, 1670, 775, 0.03], ['s', 1190, 535, 1240, 620, 0.04]],
    }),
    { k: 0, along: -2 * FT, tex: 'bridge_port', pw: 1920, len: 16 * FT, mask: true, lights: L16,
      props: [['p', 660, 1860, [[937, 0.55], [850, 0.55], [495, 0.3], [495, 0]]]] },
    { k: 2, along: 2 * FT, tex: 'bridge_stbd', pw: 1920, len: 16 * FT, mask: true, lights: L16,
      props: [['p', 60, 1325, [[937, 0.55], [800, 0.55], [520, 0.32], [520, 0]]]] },
    { k: 1, tex: 'bridge_fwd', pw: 1440, len: 12 * FT, mask: true, lights: [130, 720, 1310],
      props: [['p', 45, 1395, [[937, 0.75], [805, 0.75], [648, 0.12], [648, 0]]]] },
    { at: [W / 2 - 2 * FT, -(W / 2 - 2 * FT)], rotY: -Math.PI / 4, tex: 'bridge_facet_p', pw: 680, len: 4 * Math.SQRT2 * FT, mask: true, lights: [340],
      props: [['p', 22, 658, [[937, 0.5], [800, 0.5], [660, 0.1], [660, 0]]]] },
    { at: [W / 2 - 2 * FT, W / 2 - 2 * FT], rotY: -3 * Math.PI / 4, tex: 'bridge_facet_s', pw: 680, len: 4 * Math.SQRT2 * FT, mask: true, lights: [340],
      props: [['p', 22, 658, [[937, 0.5], [800, 0.5], [660, 0.1], [660, 0]]]] },
  ],
  build(room) {
    const K = propMats(), g = room.group;
    const pilot = flightChair(g, { pips: true }); pilot.position.set(1.15, 0, -0.78); pilot.rotation.y = -Math.PI / 2;
    const co = flightChair(g); co.position.set(1.15, 0, 0.78); co.rotation.y = -Math.PI / 2;
    // the pedestal console between the seats, its display tilted up toward the crew
    const ped = new THREE.Group(); ped.position.set(1.45, 0, 0); g.add(ped);
    box(0.34, 0.7, 0.4, 0, 0.35, 0, K.dark, ped);
    box(0.4, 0.06, 0.46, 0, 0.73, 0, K.steel, ped);
    const scr = new THREE.Group(); scr.position.set(0, 0.76, 0); scr.rotation.z = 0.95; ped.add(scr);
    box(0.06, 0.03, 0.44, 0.0, 0.0, 0, K.dark, scr);
    box(0.36, 0.045, 0.5, -0.17, 0.01, 0, K.dark, scr);
    box(0.32, 0.006, 0.44, -0.17, 0.036, 0, K.screen, scr);
    for (const z of [-0.12, -0.04, 0.04, 0.12]) box(0.02, 0.01, 0.03, 0.16, 0.765, z, K.amber, ped);
    cyl(0.05, 0.05, 0.03, 0.12, 0.775, 0.15, K.steel, ped);
    const x0 = room.bounds[0];
    addObstacleWorld(room, x0 + W / 2 + 0.85, x0 + W / 2 + 1.45, -1.15, -0.4);
    addObstacleWorld(room, x0 + W / 2 + 0.85, x0 + W / 2 + 1.45, 0.4, 1.15);
    addObstacleWorld(room, x0 + W / 2 + 1.25, x0 + W / 2 + 1.67, -0.25, 0.25);
    // the cut-off corners
    room.obstacles.push({ x: room.bounds[1] - 0.25, z: room.bounds[2] + 0.25, r: 1.4, room: 'bridge' });
    room.obstacles.push({ x: room.bounds[1] - 0.25, z: room.bounds[3] - 0.25, r: 1.4, room: 'bridge' });
  },
};

// ================================================================= SHUTTLE BAY
const shelves = (bays, rows) => bays.flatMap(([a, b]) => rows.map(([t, u]) => ['s', a, t, b, u, 0.42]));
const bay = {
  id: 'shuttle_bay', name: 'Shuttle Bay', centre: [BAY_X, 0], size: [W, W],
  walls: [
    wall20(3, 'bay_aft', {
      holes: [{ r: [205, 250, 585, 800], c: 40, door: 'bay_stbdpass', label: 'Door — 06: Quarters Stbd' },
        { r: [1345, 250, 1740, 800], c: 40, door: 'bay_portpass', label: 'Door — 05: Quarters Port' }],
      props: [['s', 775, 265, 1150, 790, 0.12], ['s', 630, 520, 690, 600, 0.04], ['s', 1230, 520, 1290, 600, 0.04], ['s', 55, 725, 180, 900, 0.05],
        ['red', 390, 272], ['red', 1535, 272]],
    }),
    wall20(0, 'bay_port', {
      props: [...shelves([[130, 580], [735, 1185], [1345, 1790]], [[400, 432], [545, 577], [705, 737]]),
        ['s', 170, 318, 410, 400, 0.4], ['s', 425, 345, 550, 400, 0.32], ['s', 1505, 298, 1755, 400, 0.4]],
    }),
    wall20(1, 'bay_fwd', {
      holes: [{ r: [745, 240, 1175, 810], c: 40, door: 'cryo_bay', label: 'Door — 03: Cryo Sleep' }],
      props: [['s', 1205, 330, 1300, 650, 0.06], ['s', 205, 395, 540, 690, 0.07], ['s', 1400, 365, 1735, 470, 0.1], ['s', 1405, 505, 1720, 680, 0.05],
        ['s', 1575, 710, 1740, 850, 0.1]],
    }),
    wall20(2, 'bay_stbd', {
      pil: false, lights: [520, 960, 1400],
      props: [['s', 1645, 375, 1800, 790, 0.14], ['s', 140, 250, 200, 895, 0.1], ['s', 1520, 250, 1590, 895, 0.1],
        ['s', 150, 140, 240, 245, 0.12], ['s', 1505, 140, 1595, 245, 0.12], ['red', 195, 192], ['red', 1550, 192]],
    }),
  ],
  build(room) {
    const K = propMats(), g = room.group, [cx] = room.spec.centre;
    // empty shuttle cradle in front of the outer door
    const cr = new THREE.Group(); cr.position.set(0, 0, 2.35); g.add(cr);
    box(2.8, 0.08, 1.0, 0, 0.04, 0, K.dark, cr);
    box(2.6, 0.012, 0.18, 0, 0.086, -0.3, K.hazard, cr);
    const label = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 0.2), stencil('CRADLE 1 — S-2209 WREN', 1.9, 0.2));
    label.rotation.x = -Math.PI / 2; label.position.set(0, 0.082, 0.12); cr.add(label);
    for (const [x, z] of [[-1.15, -0.3], [1.15, -0.3], [-1.15, 0.3], [1.15, 0.3]]) {
      box(0.16, 0.22, 0.16, x, 0.19, z, K.steel, cr);
      const arm = box(0.08, 0.5, 0.08, x, 0.45, z, K.steel, cr, { rz: x > 0 ? -0.6 : 0.6 });
      arm.position.x += x > 0 ? 0.13 : -0.13;
    }
    for (const s of [-1, 1]) {                                  // loose umbilical hoses
      const c = new THREE.CatmullRomCurve3([[s * 0.6, 0.09, 0.2], [s * 0.9, 0.05, -0.55], [s * 0.55, 0.04, -0.85]].map((p) => new THREE.Vector3(...p)));
      const h = new THREE.Mesh(new THREE.TubeGeometry(c, 24, 0.035, 8), K.dark); h.castShadow = true; cr.add(h);
    }
    addObstacleWorld(room, cx - 1.45, cx + 1.45, 1.85, 2.85);
    // umbilical power post
    const post = new THREE.Group(); post.position.set(-1.9, 0, 1.6); g.add(post);
    cyl(0.16, 0.2, 0.06, 0, 0.03, 0, K.dark, post);
    box(0.26, 1.0, 0.22, 0, 0.56, 0, K.steel, post);
    box(0.2, 0.12, 0.012, 0, 0.9, -0.116, K.screen, post);
    box(0.14, 0.16, 0.01, 0, 0.6, -0.116, K.hazard, post);
    cyl(0.17, 0.17, 0.12, 0, 0.75, 0.12, K.dark, post, { rx: Math.PI / 2 });
    addObstacleWorld(room, cx - 2.05, cx - 1.75, 1.45, 1.75);
    // crates and chests thrown about by the decompression
    // crates wear the painted crates from the cargo racks (bay port wall)
    const pw = room.wallsByK[0];
    const CR = [[170, 318, 410, 400], [1505, 298, 1755, 400], [425, 345, 550, 400]];
    const crate = (w, h, d, x, z, ry, n, rx = 0) => {
      const c = new THREE.Group(); c.position.set(x, 0, z); c.rotation.set(rx, ry, 0); g.add(c);
      const geo = new THREE.BoxGeometry(w, h, d).translate(0, h / 2, 0);
      const [x0, y0, x1, y1] = CR[n % 3], uv = geo.attributes.uv;
      for (const f of [0, 1, 4, 5]) for (let i = f * 4; i < f * 4 + 4; i++) {
        uv.setXY(i, pw.u(x0) + uv.getX(i) * (pw.u(x1) - pw.u(x0)), pw.v(y1) + uv.getY(i) * (pw.v(y0) - pw.v(y1)));
      }
      const m = new THREE.Mesh(geo, [pw.mat, pw.mat, K.dark, K.dark, pw.mat, pw.mat]); m.castShadow = m.receiveShadow = true; c.add(m);
      addObstacleWorld(room, cx + x - Math.max(w, d) / 2 - 0.05, cx + x + Math.max(w, d) / 2 + 0.05, z - Math.max(w, d) / 2 - 0.05, z + Math.max(w, d) / 2 + 0.05);
      return c;
    };
    crate(0.95, 0.38, 0.5, 1.4, -2.45, 0.1, 0);
    crate(0.95, 0.4, 0.5, 1.45, -2.45, -0.05, 1).position.y = 0.38;
    crate(0.55, 0.28, 0.4, -0.4, -2.3, 0.5, 2);
    crate(0.95, 0.38, 0.5, -2.2, -2.4, -0.25, 1);
    const tipped = crate(0.95, 0.38, 0.5, 2.25, 0.55, 1.1, 0, Math.PI / 2); tipped.position.y = 0.25;
    // Spares chest C-07 lying on its side
    const c07 = chest('003'); c07.rotation.set(0, 0.4, Math.PI / 2); c07.position.set(-1.55, 0.42, -0.6); g.add(c07);
    addObstacleWorld(room, cx - 1.95, cx - 1.15, -1.0, -0.2);
  },
};

// ================================================================= CREW QUARTERS PASSAGES
const end = (k, tex, hole, props = []) => ({ k, tex, pw: 1200, len: PASS_W, lights: [600], holes: [hole], props });
const half = (k, along, tex, o = {}) => ({ k, along, tex, pw: 1920, ext: true, len: W, lights: L16, pil: true, ...o });
const quartersPort = {
  id: 'quarters_port', name: 'Port Passage', centre: [PASS_X, PORT_Z], size: [PASS_LEN, PASS_W], lightI: 4.2, fillI: 1.5,
  walls: [
    end(1, 'pp_fore', { r: [395, 255, 805, 795], c: 40, door: 'bay_portpass', label: 'Door — 04: Shuttle Bay' }),
    end(3, 'pp_aft', { r: [395, 250, 800, 830], c: 40, door: 'eng_portpass', label: 'Door — 07: Engineering' }, [['s', 970, 340, 1150, 640, 0.07]]),
    half(0, W / 2, 'pp_out_fore', { holes: [{ r: [745, 300, 1180, 880], c: 30, door: 'cab1', label: 'Cabin 1 — Engineer' }],
      props: [['s', 1195, 520, 1240, 605, 0.04], ['s', 205, 440, 280, 625, 0.12], ['s', 1645, 440, 1720, 625, 0.12]] }),
    half(0, -W / 2, 'pp_out_aft', { holes: [{ r: [750, 300, 1165, 890], c: 30, door: 'cab2', label: 'Cabin 2 — Capt. Reyes' }],
      props: [['s', 195, 300, 395, 580, 0.1], ['s', 1180, 530, 1235, 620, 0.04]] }),
    half(2, -W / 2, 'pp_in_fore'),
    half(2, W / 2, 'pp_in_aft'),
  ],
};
const quartersStbd = {
  id: 'quarters_stbd', name: 'Starboard Passage', centre: [PASS_X, STBD_Z], size: [PASS_LEN, PASS_W], lightI: 4.2, fillI: 1.5,
  walls: [
    end(1, 'sp_fore', { r: [395, 255, 805, 795], c: 40, door: 'bay_stbdpass', label: 'Door — 04: Shuttle Bay' }),
    end(3, 'sp_aft', { r: [395, 250, 800, 830], c: 40, door: 'eng_stbdpass', label: 'Door — 07: Engineering' }, [['s', 970, 340, 1150, 640, 0.07]]),
    half(2, -W / 2, 'sp_out_fore', { holes: [{ r: [790, 345, 1140, 900], c: 30, door: 'cab3', label: 'Cabin 3 — Tarn' }],
      props: [['s', 1200, 450, 1310, 670, 0.06]] }),
    half(2, W / 2, 'sp_out_aft', { holes: [{ r: [745, 340, 1165, 875], c: 30, door: 'cab4', label: 'Cabin 4 — Vance' }],
      props: [['s', 1255, 540, 1305, 640, 0.04]] }),
    half(0, W / 2, 'sp_in_fore'),
    half(0, -W / 2, 'sp_in_aft'),
  ],
};

// ================================================================= CABINS
// Port cabins have the door (wall A) on their +z side, starboard cabins on -z;
// B, C, D follow clockwise. All cabin paintings are 1440 px = 12 ft wide.
const CL = [360, 1080];
function cabin(n, id, name, x, z, port, doorRect, walls) {
  const ks = port ? [2, 3, 0, 1] : [0, 1, 2, 3];
  return {
    id, name, centre: [x, z], size: [CAB, CAB], lightI: 3.6, fillI: 1.4,
    walls: ['a', 'b', 'c', 'd'].map((w, i) => ({ k: ks[i], tex: `cab${n}_${w}`, pw: 1440, len: CAB, lights: CL, props: walls[w] || [],
      holes: w === 'a' ? [{ r: doorRect, c: 40, door: `cab${n}`, label: port ? 'Door — 05: Quarters Port' : 'Door — 06: Quarters Stbd' }] : [] })),
    build(room) {
      const ch = deskChair(room.group);
      const cw = room.wallsByK[ks[2]];                             // the desk wall
      const p = cw.toWorld(cw.X(720), 0.75).sub(room.group.position);
      ch.position.set(p.x, 0, p.z);
      ch.rotation.y = cw.g.rotation.y;
      if (n !== 3) { ch.rotation.z = Math.PI / 2; ch.position.y = 0.24; ch.rotation.y += 0.7; }   // knocked over in the search
    },
  };
}
const bed = (x0, x1, top, front = 690) => ['p', x0, x1, [[937, 0.72], [front, 0.72], [top, 0.12], [top, 0]]];
const cabins = [
  cabin(1, 'cabin_1', 'Cabin 1 — Engineer', CAB_FORE_X, CAB_PORT_Z, true, [495, 215, 930, 825], {
    b: [bed(455, 965, 610)],
    c: [['p', 530, 970, [[765, 0], [765, 0.45], [745, 0.45], [675, 0]]], ['s', 520, 335, 970, 355, 0.25], ['s', 470, 620, 545, 700, 0.05]],
    d: [['s', 1150, 560, 1395, 690, 0.3], ['s', 45, 300, 330, 720, 0.06], ['s', 380, 225, 950, 880, 0.06]],
  }),
  cabin(2, 'cabin_2', 'Cabin 2 — Capt. Reyes', CAB_AFT_X, CAB_PORT_Z, true, [490, 210, 935, 880], {
    b: [bed(455, 985, 590)], c: [['p', 450, 1090, [[630, 0], [630, 0.5], [612, 0.5], [585, 0]]], ['s', 455, 640, 1085, 850, 0.42], ['s', 450, 300, 1090, 320, 0.22]],
    d: [['s', 450, 215, 1090, 870, 0.05], ['s', 1110, 500, 1340, 640, 0.28]],
  }),
  cabin(3, 'cabin_3', 'Cabin 3 — Tarn', CAB_FORE_X, CAB_STBD_Z, false, [490, 215, 940, 825], {
    b: [bed(455, 985, 600, 700)], c: [['p', 470, 970, [[760, 0], [760, 0.45], [745, 0.45], [680, 0]]], ['s', 480, 350, 940, 370, 0.22]],
    d: [['s', 1120, 560, 1350, 690, 0.3], ['s', 45, 270, 330, 820, 0.05]],
  }),
  cabin(4, 'cabin_4', 'Cabin 4 — Vance', CAB_AFT_X, CAB_STBD_Z, false, [490, 205, 935, 880], {
    b: [bed(450, 985, 600, 715)], c: [['p', 465, 1090, [[760, 0], [760, 0.5], [740, 0.5], [650, 0]]], ['s', 470, 300, 1090, 320, 0.22]],
    d: [['s', 45, 520, 260, 690, 0.3], ['s', 1170, 285, 1395, 880, 0.25]],
  }),
];

// ================================================================= ENGINEERING
const eng = {
  id: 'engineering', name: 'Engineering', centre: [ENG_X, 0], size: [W, W], light: 0xffb36b, lightI: 5.5, fill: 0xffb070, fillI: 2.2, tint: 0xfff2e6,
  walls: [
    wall20(1, 'eng_fwd', {
      holes: [{ r: [150, 235, 575, 895], c: 50, door: 'eng_portpass', label: 'Door — 05: Quarters Port' },
        { r: [1345, 235, 1785, 895], c: 50, door: 'eng_stbdpass', label: 'Door — 06: Quarters Stbd' }],
      props: [['p', 650, 1270, [[937, 0.55], [760, 0.55], [620, 0.1], [620, 0]]], ['s', 735, 405, 1185, 610, 0.04],
        ['s', 595, 495, 650, 585, 0.04], ['s', 1270, 495, 1325, 585, 0.04], ['s', 1065, 280, 1230, 390, 0.012]],
    }),
    wall20(3, 'eng_aft', {
      props: [['disc', 325, 515, 150, 0.1], ['disc', 1530, 515, 150, 0.1], ['ring', 960, 515, 205, 0.05, 0.06],
        ['pipe', 0, 930, 890, 26, 0.12], ['vpipe', 960, 740, 880, 28, 0.12], ['vpipe', 325, 650, 835, 22, 0.1], ['vpipe', 1530, 650, 835, 22, 0.1],
        ['s', 480, 480, 550, 640, 0.05], ['s', 1160, 480, 1230, 640, 0.05], ['s', 1685, 480, 1755, 640, 0.05]],
    }),
    wall20(0, 'eng_port', {
      props: [['s', 150, 255, 560, 800, 0.03], ['p', 650, 1350, [[937, 0.6], [720, 0.6], [650, 0.08], [650, 0]]], ['s', 730, 505, 1280, 525, 0.2],
        ['s', 1440, 245, 1760, 830, 0.1], ['s', 745, 280, 1040, 440, 0.04]],
    }),
    wall20(2, 'eng_stbd', {
      props: [['pipe', 90, 1835, 665, 52, 0.18], ['s', 400, 565, 530, 750, 0.36], ['s', 740, 565, 875, 750, 0.36], ['s', 1050, 565, 1190, 750, 0.36],
        ['s', 1395, 565, 1530, 750, 0.36], ['s', 750, 280, 875, 410, 0.1], ['s', 900, 280, 1020, 410, 0.1], ['s', 1050, 280, 1170, 410, 0.1],
        ['s', 1390, 280, 1525, 415, 0.08]],
    }),
  ],
  build(room) {
    const K = propMats(), g = room.group, [cx] = room.spec.centre;
    // tool cart knocked over, drawers spilling
    const cart = new THREE.Group(); cart.position.set(0.9, 0, -1.7); cart.rotation.set(0, 0.35, Math.PI / 2); g.add(cart);
    cart.position.y = 0.3;
    box(0.6, 0.9, 0.45, 0, 0, 0, K.red, cart);
    for (const y of [-0.3, -0.05, 0.2]) box(0.54, 0.2, 0.02, 0, y, 0.235, K.steel, cart);
    const dr = box(0.5, 0.16, 0.4, 0, 0.2, 0.3, K.red, cart);
    dr.position.z = 0.42;
    for (const s of [-1, 1]) cyl(0.05, 0.05, 0.04, s * 0.22, -0.48, 0.15, K.dark, cart, { rz: Math.PI / 2 });
    addObstacleWorld(room, cx + 0.35, cx + 1.45, -2.2, -1.2);
    // panel covers and cut cable on the deck
    for (const [x, z, r] of [[-0.6, 0.9, 0.4], [1.6, 0.8, -0.9], [-1.4, -1.2, 1.3]]) box(0.55, 0.015, 0.4, x, 0.008, z, K.steel, g, { ry: r });
    for (const [x, z] of [[0.2, 1.4], [-1.0, -0.4]]) {
      const c = new THREE.CatmullRomCurve3([[x, 0.02, z], [x + 0.4, 0.02, z + 0.3], [x + 0.7, 0.02, z - 0.1], [x + 1.0, 0.02, z + 0.2]].map((p) => new THREE.Vector3(...p)));
      const h = new THREE.Mesh(new THREE.TubeGeometry(c, 30, 0.018, 6), K.dark); h.castShadow = true; g.add(h);
    }
    const plac = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.2), stencil('STEPS 4–5', 0.3, 0.2, { color: '#2a2016', bg: '#c9b48a', font: 'bold 120px Lekton, monospace' }));
    plac.rotation.set(-Math.PI / 2, 0, 0.5); plac.position.set(1.3, 0.01, -0.6); g.add(plac);
  },
};

export const SHIP_ROOMS = [bridge, bay, quartersPort, quartersStbd, ...cabins, eng];
