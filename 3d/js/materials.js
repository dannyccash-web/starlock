// Starlock 3D — materials and procedural canvas textures.
// Photo textures are CC0 from ambientCG (see textures/CREDITS.md).
// UVs are generated per-mesh in metres (see boxUV in parts.js), so a
// texture "tile" size here is the real-world size it covers.
import * as THREE from 'three';

const loader = new THREE.TextureLoader();
let ANISO = 4;

function tex(path, { srgb = false, tile = 1 } = {}) {
  const t = loader.load(path);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(1 / tile, 1 / tile);
  t.anisotropy = ANISO;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// A PBR set packed as color.jpg / normal.jpg / orm.jpg (G = rough, B = metal)
function pbr(name, tile, opts = {}) {
  const base = `textures/${name}/`;
  const orm = tex(base + 'orm.jpg', { tile });
  const m = new THREE.MeshStandardMaterial({
    map: tex(base + 'color.jpg', { srgb: true, tile }),
    normalMap: tex(base + 'normal.jpg', { tile }),
    roughnessMap: orm,
    metalnessMap: orm,
    color: opts.color ?? 0xffffff,
    roughness: opts.roughness ?? 1,
    metalness: opts.metalness ?? 1,
    normalScale: new THREE.Vector2(opts.normalScale ?? 1, opts.normalScale ?? 1),
  });
  if (opts.alpha) {
    m.alphaMap = tex(base + 'alpha.jpg', { tile });
    m.alphaTest = 0.5;
    m.side = THREE.DoubleSide;
  }
  return m;
}

// ---------- canvas textures ----------
function canvasTex(w, h, draw, { srgb = true, repeat = false } = {}) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = ANISO;
  return t;
}

function grime(ctx, w, h, n = 400, alpha = 0.08) {
  for (let i = 0; i < n; i++) {
    ctx.fillStyle = `rgba(20,16,12,${Math.random() * alpha})`;
    const r = Math.random() * (w / 40);
    ctx.beginPath(); ctx.arc(Math.random() * w, Math.random() * h, r, 0, 7); ctx.fill();
  }
}

export function hazardTexture() {
  return canvasTex(512, 64, (g, w, h) => {
    g.fillStyle = '#1b1a17'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#c99a1c';
    for (let x = -h; x < w + h; x += 64) {
      g.beginPath(); g.moveTo(x, h); g.lineTo(x + 32, h); g.lineTo(x + 32 + h, 0); g.lineTo(x + h, 0); g.fill();
    }
    grime(g, w, h, 300, 0.25);
  });
}

export function labelTexture(text, color = '#8e1f1b') {
  return canvasTex(512, 96, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    g.fillStyle = color;
    g.font = 'bold 54px "Eurostile","Bahnschrift","DIN Alternate","Arial Narrow",monospace';
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(text, w / 2, h / 2);
  });
}

export function digitsTexture(text) {
  return canvasTex(192, 64, (g, w, h) => {
    g.fillStyle = '#0d0e0e'; g.fillRect(0, 0, w, h);
    g.font = 'bold 40px "Courier New",monospace'; g.textAlign = 'center'; g.textBaseline = 'middle';
    const ch = text.split('');
    ch.forEach((c, i) => {
      const x = w * (i + 0.5) / ch.length;
      g.fillStyle = '#e8e6df'; g.fillRect(x - 22, 8, 44, 48);
      g.fillStyle = '#111'; g.fillText(c, x, h / 2 + 2);
    });
  });
}

export function screenTexture() {
  return canvasTex(512, 256, (g, w, h) => {
    const grd = g.createLinearGradient(0, 0, 0, h);
    grd.addColorStop(0, '#1c2638'); grd.addColorStop(1, '#0c111b');
    g.fillStyle = grd; g.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 3) { g.fillStyle = 'rgba(120,160,220,0.05)'; g.fillRect(0, y, w, 1); }
    for (let x = 0; x < w; x += 7) { g.fillStyle = `rgba(140,170,230,${Math.random() * 0.05})`; g.fillRect(x, 0, 2, h); }
  });
}

export function louverTexture() {
  return canvasTex(64, 128, (g, w, h) => {
    g.fillStyle = '#060707'; g.fillRect(0, 0, w, h);
    for (let y = 6; y < h - 4; y += 12) {
      g.fillStyle = '#3a3d40'; g.fillRect(4, y, w - 8, 4);
      g.fillStyle = '#5b5f63'; g.fillRect(4, y, w - 8, 1);
    }
  });
}

export function slotGrilleTexture() {
  return canvasTex(256, 128, (g, w, h) => {
    g.fillStyle = '#0a0b0c'; g.fillRect(0, 0, w, h);
    for (let x = 8; x < w - 6; x += 12) {
      g.fillStyle = '#30343a'; g.fillRect(x, 6, 5, h - 12);
      g.fillStyle = '#4b5057'; g.fillRect(x, 6, 1, h - 12);
    }
  });
}

export function paddedTexture() {
  return canvasTex(256, 512, (g, w, h) => {
    g.fillStyle = '#16171a'; g.fillRect(0, 0, w, h);
    const cols = 3, rows = 5;
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      const x = c * w / cols + 5, y = r * h / rows + 5, cw = w / cols - 10, chh = h / rows - 10;
      const grd = g.createLinearGradient(x, y, x + cw, y + chh);
      grd.addColorStop(0, '#5a5956'); grd.addColorStop(0.5, '#3f3e3b'); grd.addColorStop(1, '#23221f');
      g.fillStyle = grd;
      g.beginPath(); g.roundRect(x, y, cw, chh, 10); g.fill();
    }
    grime(g, w, h, 200, 0.15);
  });
}

export function frostTexture() {
  return canvasTex(256, 512, (g, w, h) => {
    g.fillStyle = 'rgb(55,55,55)'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 14000; i++) {
      const v = 110 + Math.random() * 145;
      g.fillStyle = `rgba(${v},${v},${v},${Math.random() * 0.22})`;
      g.fillRect(Math.random() * w, Math.random() * h, 1 + Math.random() * 2, 1 + Math.random() * 2);
    }
    // frost creeps in from the edges
    for (const [x0, x1] of [[0, w * 0.3], [w, w * 0.7]]) {
      const e = g.createLinearGradient(x0, 0, x1, 0);
      e.addColorStop(0, 'rgba(230,230,230,0.55)'); e.addColorStop(1, 'rgba(230,230,230,0)');
      g.fillStyle = e; g.fillRect(0, 0, w, h);
    }
    // clearer centre band so the occupant reads through the glass
    const grd = g.createRadialGradient(w / 2, h * 0.45, 10, w / 2, h * 0.45, w * 0.9);
    grd.addColorStop(0, 'rgba(0,0,0,0.35)'); grd.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = grd; g.fillRect(0, 0, w, h);
  }, { srgb: false });
}

export function buttonsTexture() {
  return canvasTex(128, 160, (g, w, h) => {
    g.fillStyle = '#9a9b98'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#2a2b2c'; g.fillRect(10, 10, w - 20, 34);
    g.fillStyle = '#d9a43a'; g.fillRect(16, 16, 50, 20);
    const cols = ['#c23b2c', '#1d1d1d', '#c23b2c', '#ddb447', '#1d1d1d', '#c23b2c'];
    cols.forEach((c, i) => { g.fillStyle = c; g.fillRect(14 + (i % 3) * 36, 60 + Math.floor(i / 3) * 40, 26, 26); });
    g.fillStyle = '#c23b2c'; g.beginPath(); g.moveTo(80, 70); g.lineTo(112, 84); g.lineTo(80, 98); g.fill();
  });
}

// ---------- the material palette ----------
export function makeMaterials(renderer) {
  ANISO = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const M = {};
  M.wall = pbr('wall_metal', 1.4, { color: 0xc9ccd0, roughness: 1.5, metalness: 0.45 });
  M.wallDark = pbr('wall_metal', 1.4, { color: 0x94989d, roughness: 1.6, metalness: 0.45 });
  M.panel = pbr('wall_metal', 1.6, { color: 0xd6d8db, roughness: 1.4, metalness: 0.4 });
  M.trim = pbr('brushed_steel', 0.8, { color: 0xc4c7cb, roughness: 1.0, metalness: 0.85 });
  M.trimDark = pbr('brushed_steel', 0.8, { color: 0x75797e, roughness: 1.3, metalness: 0.7 });
  M.floor = pbr('floor_plates', 2.4, { color: 0x9a9da1, roughness: 1.0, metalness: 0.6 });
  M.ceiling = pbr('wall_metal', 1.4, { color: 0x6a6e73, roughness: 1.7, metalness: 0.4 });
  M.grate = pbr('grate', 0.6, { color: 0x8a8c90, roughness: 1.2, metalness: 1, alpha: true });
  M.chest = pbr('wall_metal', 0.9, { color: 0x6c716b, roughness: 1.8, metalness: 0.45 });
  M.void = new THREE.MeshStandardMaterial({ color: 0x050505, roughness: 1, metalness: 0 });
  M.rubber = new THREE.MeshStandardMaterial({ color: 0x141414, roughness: 0.75, metalness: 0.1 });
  M.lamp = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfff4e6, emissiveIntensity: 4 });
  M.lampSoft = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xffe9cc, emissiveIntensity: 1.6 });
  M.amber = new THREE.MeshStandardMaterial({ color: 0x332200, emissive: 0xffa61a, emissiveIntensity: 3 });
  M.ledRed = new THREE.MeshStandardMaterial({ color: 0x330000, emissive: 0xff2a1a, emissiveIntensity: 3 });
  M.ledGreen = new THREE.MeshStandardMaterial({ color: 0x003300, emissive: 0x33ff66, emissiveIntensity: 3 });
  M.ledBlue = new THREE.MeshStandardMaterial({ color: 0x001a22, emissive: 0x4fd6ff, emissiveIntensity: 2 });
  M.hazard = new THREE.MeshStandardMaterial({ map: hazardTexture(), roughness: 0.7, metalness: 0.3 });
  M.louver = new THREE.MeshStandardMaterial({ map: louverTexture(), roughness: 0.8, metalness: 0.6 });
  M.grille = new THREE.MeshStandardMaterial({ map: slotGrilleTexture(), roughness: 0.8, metalness: 0.6 });
  const scr = screenTexture();
  M.screen = new THREE.MeshStandardMaterial({ map: scr, emissive: 0xffffff, emissiveMap: scr, emissiveIntensity: 0.55, roughness: 0.15, metalness: 0 });
  M.glassDark = new THREE.MeshStandardMaterial({ color: 0x0a0d10, roughness: 0.08, metalness: 0.9 });
  M.visor = new THREE.MeshStandardMaterial({ color: 0x030406, roughness: 0.05, metalness: 1 });
  M.padded = new THREE.MeshStandardMaterial({ map: paddedTexture(), roughness: 0.55, metalness: 0.2, side: THREE.BackSide });
  M.podSide = pbr('brushed_steel', 0.8, { color: 0x9aa6b8, roughness: 0.9, metalness: 0.6 });
  M.frost = new THREE.MeshStandardMaterial({ color: 0xcfd8df, alphaMap: frostTexture(), transparent: true, opacity: 1, roughness: 0.25, metalness: 0.2, depthWrite: false, side: THREE.DoubleSide });
  M.suit = pbr('wall_metal', 0.5, { color: 0xb8b5ae, roughness: 2.2, metalness: 0.15, normalScale: 1.6 });
  M.suitDark = pbr('wall_metal', 0.5, { color: 0x5a5b5c, roughness: 2.0, metalness: 0.2 });
  M.foil = new THREE.MeshStandardMaterial({ color: 0xd9dcdf, roughness: 0.28, metalness: 1, flatShading: true, side: THREE.DoubleSide });
  const btn = buttonsTexture();
  M.buttons = new THREE.MeshStandardMaterial({ map: btn, roughness: 0.6, metalness: 0.3, emissive: 0xffffff, emissiveMap: btn, emissiveIntensity: 0.15 });
  M.wireRed = new THREE.MeshStandardMaterial({ color: 0xb0281e, roughness: 0.5 });
  M.wireYellow = new THREE.MeshStandardMaterial({ color: 0xd2a21f, roughness: 0.5 });
  M.wireOrange = new THREE.MeshStandardMaterial({ color: 0xc8611c, roughness: 0.5 });
  M.copper = new THREE.MeshStandardMaterial({ color: 0xc98a4b, roughness: 0.3, metalness: 1 });
  return M;
}
