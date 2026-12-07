// Starlock 3D — Cryo Sleep Bay (room 01), modelled from the four wall
// plates in Images/Cryo Room 1-4.png. Hotspot text comes from js/scenes.js.
import * as THREE from 'three';
import {
  ROOM, BAYS, PILASTERS, box, mesh, pipe, tube, wallShell, panelBay, bulkheadDoor, keycardReader,
  chest, terminal, evaSuit, evaHelmet, crumpledSheet, cryoPod,
  artMaterial, artDoor, artPanelBay, artReader,
} from './parts.js';
import { labelTexture, digitsTexture } from './materials.js';

const CLOSEUP = {
  cryo_terminal: '../Images/closeups/Cryo%20Room%201%20Terminal%20Closeup.png',
  cryo_chest_combo: '../Images/closeups/Cryo%20Room%204%20Chest%20Closeup.png?v=2',
};

// Wall k: 0 = front (terminal), 1 = right (lab door), 2 = back (pods), 3 = left (shuttle door)
function wallGroup(k) {
  const g = new THREE.Group();
  const dirs = [[0, -1], [1, 0], [0, 1], [-1, 0]];
  g.position.set(dirs[k][0] * ROOM.W / 2, 0, dirs[k][1] * ROOM.W / 2);
  g.rotation.y = -k * Math.PI / 2;
  return g;
}

function locker(M, { suit = false } = {}) {
  const g = new THREE.Group();
  const w = 0.6, h = 2.02, d = 0.42;
  for (const s of [-1, 1]) {
    box(0.05, h, d, M.trim, s * (w / 2 - 0.025), 0, 0, g);
    box(0.012, h - 0.3, d - 0.04, M.wallDark, s * (w / 2 - 0.056), 0.1, 0.01, g);
    for (const y of [0.22, 0.6, 1.05, 1.5, 1.8]) box(0.008, 0.022, 0.006, M.amber, s * (w / 2 - 0.053), y, d - 0.012, g, { shadow: false });
  }
  box(w - 0.1, h, 0.02, M.wall, 0, 0, 0, g);            // back
  box(w, 0.08, d, M.wallDark, 0, 0, 0, g);               // plinth
  box(w + 0.02, 0.13, d + 0.02, M.trim, 0, h - 0.13, -0.01, g); // header
  box(w - 0.2, 0.03, 0.01, M.trimDark, 0, h - 0.08, d + 0.012, g);
  box(w - 0.06, 0.03, d - 0.02, M.trimDark, 0, 1.64, 0, g); // upper shelf
  box(w - 0.06, 0.03, d - 0.02, M.trimDark, 0, 0.46, 0, g); // lower shelf
  // lower drawer
  box(w - 0.12, 0.3, 0.02, M.trimDark, 0, 0.11, d - 0.07, g);
  mesh(new THREE.PlaneGeometry(0.3, 0.05), M.grille, 0, 0.2, d - 0.049, g, { uv: false });
  // light strips
  box(w - 0.16, 0.008, 0.03, M.lampSoft, 0, 1.632, d - 0.12, g, { shadow: false });
  box(w - 0.16, 0.008, 0.03, M.lampSoft, 0, h - 0.138, d - 0.12, g, { shadow: false });
  // control panel (upper compartment, right)
  box(0.14, 0.17, 0.02, M.trimDark, 0.17, 1.69, 0.02, g);
  mesh(new THREE.PlaneGeometry(0.12, 0.15), M.buttons, 0.17, 1.775, 0.041, g, { uv: false });
  // hanger rod + coat hanger
  pipe([-0.24, 1.55, 0.2], [0.24, 1.55, 0.2], 0.008, M.trim, g);
  tube([[0, 1.55, 0.2], [0, 1.51, 0.2], [-0.15, 1.44, 0.2], [0.15, 1.44, 0.2], [0, 1.51, 0.2]], 0.004, M.trim, g, 40);
  if (suit) {
    const s = evaSuit(M, { helmet: false, boots: false });
    s.scale.setScalar(0.8);
    s.position.set(0, 0.42, 0.21);
    g.add(s);
    // boots on the lower shelf
    for (const sx of [-0.07, 0.07]) {
      box(0.09, 0.14, 0.17, M.suitDark, sx, 0.49, 0.15, g);
      box(0.08, 0.08, 0.08, M.suitDark, sx, 0.63, 0.2, g);
    }
    const hm = evaHelmet(M, 0, 1.775, 0.2);
    hm.scale.setScalar(0.75);
    hm.rotation.y = 0.25;
    g.add(hm);
  }
  return g;
}

export function buildCryoRoom(scene, M, game) {
  const { W, H } = ROOM;
  const lights = [];
  const hotspots = [];
  const obstacles = [];   // world-space { minX, maxX, minZ, maxZ } or { x, z, r }

  const hs = (obj, def) => { obj.userData.hotspot = def; hotspots.push(obj); return obj; };
  const message = (text) => () => game.message(text);
  const closeup = (key, text) => () => game.closeup(CLOSEUP[key], text);

  // local rectangle → world AABB obstacle
  const blockRect = (wall, x0, x1, z0, z1) => {
    wall.updateMatrixWorld(true);
    const pts = [[x0, z0], [x1, z0], [x0, z1], [x1, z1]].map(([x, z]) => new THREE.Vector3(x, 0, z).applyMatrix4(wall.matrixWorld));
    obstacles.push({ minX: Math.min(...pts.map(p => p.x)), maxX: Math.max(...pts.map(p => p.x)), minZ: Math.min(...pts.map(p => p.z)), maxZ: Math.max(...pts.map(p => p.z)) });
  };
  const blockCircle = (wall, x, z, r) => {
    wall.updateMatrixWorld(true);
    const p = new THREE.Vector3(x, 0, z).applyMatrix4(wall.matrixWorld);
    obstacles.push({ x: p.x, z: p.z, r });
  };

  // ---------------- floor + ceiling ----------------
  const floor = mesh(new THREE.PlaneGeometry(W, W), M.floor, 0, 0, 0, scene, { shadow: false });
  floor.rotation.x = -Math.PI / 2;
  const ceil = mesh(new THREE.PlaneGeometry(W, W), M.ceiling, 0, H, 0, scene, { shadow: false });
  ceil.rotation.x = Math.PI / 2;
  for (const t of [-0.85, 0.85]) {
    box(W, 0.07, 0.14, M.wallDark, 0, H - 0.07, t - 0.07, scene);
    const b = box(0.14, 0.07, W, M.wallDark, t, H - 0.07, -W / 2, scene);
  }
  for (let k = 0; k < 4; k++) {
    const g = wallGroup(k);
    const v = mesh(new THREE.PlaneGeometry(1.1, 0.22), M.grille, 0, H - 0.001, 0.75, g, { uv: false, shadow: false });
    v.rotation.x = Math.PI / 2;
    // floor grate (dark pit + mesh + trim)
    const pit = mesh(new THREE.PlaneGeometry(0.9, 0.32), M.void, 0, 0.002, 1.3, g, { uv: false, shadow: false });
    pit.rotation.x = -Math.PI / 2;
    const gr = mesh(new THREE.PlaneGeometry(0.9, 0.32), M.grate, 0, 0.006, 1.3, g, { shadow: false });
    gr.rotation.x = -Math.PI / 2;
    for (const s of [-1, 1]) {
      box(0.94, 0.008, 0.02, M.trimDark, 0, 0, 1.3 + s * 0.17 - 0.01, g);
      box(0.02, 0.008, 0.34, M.trimDark, s * 0.46, 0, 1.3 - 0.17, g);
    }
    scene.add(g);
  }

  // ---------------- WALL 1 — terminal + crew lockers ----------------
  {
    const w = wallGroup(0); scene.add(w);
    w.add(wallShell(M, lights));
    w.add(panelBay(M, 0));
    const t = terminal(M); t.position.set(0, 1.36, 0.035); w.add(t);
    hs(t, { id: 'terminal', label: 'Cryo control terminal', onClick: closeup('cryo_terminal', 'The cryo control terminal. (The interactive terminal from the 2D game would open here.)') });
    const xs = [-1.91, -1.29, 1.29, 1.91];
    xs.forEach((x, i) => {
      const L = locker(M, { suit: i === 2 });
      L.position.set(x, 0, 0.02); w.add(L);
      if (i === 2) hs(L, { id: 'eva_suit', label: 'EVA suit', onClick: message("Your EVA suit. The others that should be hanging here are gone — either in use, or missing.") });
      blockRect(w, x - 0.31, x + 0.31, 0, 0.46);
    });
    blockRect(w, -W / 2, W / 2, 0, 0.14);
  }

  // ---------------- WALL 2 — Science Lab door ----------------
  // Door, wall panels and card reader are textured with surfaces cut from
  // Images/Cryo Room 2.png (straightened, lighting evened out). The left
  // panel uses the right panel mirrored, because the painted left panel
  // already contains the coat rack and jacket that are modelled in 3D here.
  {
    const w = wallGroup(1); scene.add(w);
    w.add(wallShell(M, lights, { gap: [-0.69, 0.69] }));
    w.add(artPanelBay(artMaterial('cryo2_panel_m'), BAYS[0]));
    w.add(artPanelBay(artMaterial('cryo2_panel'), BAYS[2]));
    const door = artDoor(artMaterial('cryo2_door'));
    w.add(door);
    hs(door, { id: 'lab_door', label: 'Door — 02: Science Lab', onClick: message('The door is sealed. A card reader is mounted on the panel to the right.') });
    const rd = artReader(artMaterial('cryo2_reader', { roughness: 0.4 }), M); rd.position.set(0.8, 0.96, 0.1); w.add(rd);
    hs(rd, { id: 'lab_keycard_reader', label: 'Keycard reader — Science Lab', onClick: message('A keycard reader. Label: 02 — SCIENCE LAB.') });
    // coat rack + foil jacket
    box(0.52, 0.07, 0.025, M.trimDark, -1.6, 1.7, 0.016, w);
    for (let i = 0; i < 5; i++) {
      const x = -1.8 + i * 0.1;
      pipe([x, 1.735, 0.04], [x, 1.735, 0.085], 0.009, M.trim, w);
      pipe([x, 1.735, 0.085], [x, 1.765, 0.095], 0.008, M.trim, w);
    }
    const jacketPoly = [[-0.05, 0], [0.05, 0], [0.12, -0.07], [0.15, -0.12], [0.16, -0.5], [0.12, -0.55],
      [0.1, -0.3], [0.1, -0.56], [-0.1, -0.56], [-0.1, -0.3], [-0.12, -0.55], [-0.16, -0.5], [-0.15, -0.12], [-0.12, -0.07]];
    const jk = new THREE.Group();
    const front = crumpledSheet(jacketPoly, 0.34, 0.58, M.foil, 0.012);
    front.position.z = 0.035; jk.add(front);
    const back = crumpledSheet(jacketPoly, 0.34, 0.58, M.foil, 0.01);
    back.position.z = 0.0; jk.add(back);
    jk.position.set(-1.5, 1.74, 0.07); jk.rotation.z = 0.04;
    w.add(jk);
    hs(jk, { id: 'foil_jacket', label: 'Metallic foil jacket', onClick: message('A metallic thermal jacket — standard issue for warming the body after cryo sleep. The layered foil lining holds heat quickly.') });
    // floor lockers 001 / 002
    const c1 = chest(M, digitsTexture('001')); c1.position.set(-1.6, 0, 0.3); w.add(c1);
    hs(c1, { id: 'chest2_001', label: 'Locker 001 — your locker', onClick: message('Your locker. Empty.') });
    const c2 = chest(M, digitsTexture('002')); c2.position.set(1.6, 0, 0.3); w.add(c2);
    hs(c2, { id: 'chest2_002', label: 'Locker 002 — Reyes', onClick: message("Reyes' locker. Inside, a folded piece of paper covered in symbols you don't recognise.") });
    blockRect(w, -W / 2, W / 2, 0, 0.14);
    blockRect(w, -1.9, -1.3, 0, 0.5);
    blockRect(w, 1.3, 1.9, 0, 0.5);
  }

  // ---------------- WALL 3 — cryo pods ----------------
  {
    const w = wallGroup(2); scene.add(w);
    w.add(wallShell(M, lights));
    for (const x of BAYS) w.add(panelBay(M, x));
    const px = [-1.65, -0.55, 0.55, 1.65];
    const msgs = [
      ['pod1', 'Pod 01 — your pod', 'Your pod. The lid is up and the inside is still cold.'],
      ['pod2', 'Pod 02', 'The pod is empty.'],
      ['pod3', 'Pod 03', 'The pod is empty.'],
      ['pod4', 'Pod 04', "Someone is inside, sealed in an EVA suit. Looks dead — but you're not sure."],
    ];
    px.forEach((x, i) => {
      const p = cryoPod(M, { open: i < 3, occupant: i === 3 });
      p.position.set(x, 0, 0.5); w.add(p);
      hs(p, { id: msgs[i][0], label: msgs[i][1], onClick: message(msgs[i][2]) });
      blockCircle(w, x, 0.5, 0.45);
    });
    // floor hose from pod 1 to the left wall
    tube([[-1.65 - 0.43, 0.05, 0.5], [-2.2, 0.045, 0.42], [-2.32, 0.045, 0.25], [-2.36, 0.05, 0.1]], 0.035, M.rubber, w, 32);
    // wiring access box + conduit (pod 4 → box → ceiling)
    const wb = new THREE.Group();
    box(0.18, 0.2, 0.07, M.trimDark, 0, 0, 0, wb);
    box(0.15, 0.17, 0.01, M.void, 0, 0.015, 0.065, wb);
    tube([[-0.05, 0.03, 0.07], [-0.02, 0.07, 0.075], [-0.04, 0.12, 0.072]], 0.005, M.wireRed, wb, 12);
    tube([[0.0, 0.03, 0.07], [0.03, 0.06, 0.078], [0.01, 0.1, 0.074]], 0.005, M.wireYellow, wb, 12);
    tube([[0.05, 0.16, 0.07], [0.02, 0.13, 0.078], [0.04, 0.1, 0.074]], 0.005, M.wireOrange, wb, 12);
    tube([[-0.05, 0.17, 0.07], [-0.03, 0.15, 0.076], [-0.045, 0.135, 0.074]], 0.005, M.wireRed, wb, 12);
    box(0.012, 0.012, 0.006, M.copper, -0.04, 0.125, 0.07, wb);
    box(0.012, 0.012, 0.006, M.copper, 0.012, 0.1, 0.071, wb);
    wb.position.set(2.22, 0.82, 0.1); w.add(wb);
    hs(wb, { id: 'wiring_box', label: 'Wiring access panel', onClick: message("A small panel hangs open beside pod 4, exposing a bundle of wiring. Each connection has been cleanly severed — this wasn't an accident. Maybe the right materials could bridge the breaks.") });
    tube([[1.65 + 0.43, 0.05, 0.5], [2.22, 0.06, 0.36], [2.24, 0.15, 0.17], [2.24, 0.5, 0.15], [2.23, 0.82, 0.14]], 0.03, M.rubber, w, 40);
    tube([[2.23, 1.02, 0.14], [2.24, 1.5, 0.15], [2.24, 2.2, 0.15]], 0.03, M.rubber, w, 24);
    blockRect(w, -W / 2, W / 2, 0, 0.14);
  }

  // ---------------- WALL 4 — Shuttle Bay door ----------------
  {
    const w = wallGroup(3); scene.add(w);
    w.add(wallShell(M, lights, { gap: [-0.69, 0.69] }));
    w.add(panelBay(M, BAYS[0], { hatch2: true }));
    w.add(panelBay(M, BAYS[2], { hatch: 'left' }));
    const door = bulkheadDoor(M, 'Door — 04: Shuttle Bay', labelTexture('04: SHUTTLE BAY'));
    w.add(door);
    hs(door, { id: 'shuttle_door', label: 'Door — 04: Shuttle Bay', onClick: message('SEALED. Label: 04 — SHUTTLE BAY. The bay beyond is exposed to vacuum. Opening this would kill you.') });
    const c3 = chest(M, digitsTexture('003')); c3.position.set(-1.6, 0, 0.3); w.add(c3);
    hs(c3, { id: 'chest4_003', label: 'Locker 003 — Tarn', onClick: closeup('cryo_chest_combo', "Tarn's locker. A combination lock holds it shut.") });
    const c4 = chest(M, digitsTexture('004')); c4.position.set(1.6, 0, 0.3); w.add(c4);
    hs(c4, { id: 'chest4_004', label: 'Locker 004 — Vance', onClick: message("Vance's locker. At the bottom, tucked flat: a sheet of clear acetate covered in lines and numbers — some kind of technical diagram.") });
    blockRect(w, -W / 2, W / 2, 0, 0.14);
    blockRect(w, -1.9, -1.3, 0, 0.5);
    blockRect(w, 1.3, 1.9, 0, 0.5);
  }

  return { lights, hotspots, obstacles };
}
