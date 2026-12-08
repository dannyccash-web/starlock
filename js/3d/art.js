// Starlock 3D — building blocks textured with the original 2D art.
//
// Every mesh here is built with its geometry already in place (translated
// into its parent's coordinates) and gets planar UVs from those coordinates.
// A "rect" [x0, y0, w, h] says which part of that space the texture covers,
// so several meshes sharing one rect line up seamlessly — e.g. every
// wall-mounted part uses the whole-wall rect and shows its own painted pixels.
import * as THREE from 'three';

const loader = new THREE.TextureLoader();
const ART = new URL('../../textures/art/', import.meta.url).href;
const cache = {};
let ANISO = 8;
export function setAnisotropy(a) { ANISO = a; }

function tex(path, srgb) {
  const t = loader.load(path);
  t.anisotropy = ANISO;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// name → textures/art/<name>.jpg (+ _n.jpg normal map). png: cut-out card with alpha.
export function artMat(name, { roughness = 0.6, metalness = 0.3, normalScale = 0.55, png = false,
  emissive = 0, repeat = null, side = THREE.FrontSide, normal = true, color = 0xffffff } = {}) {
  const key = name + JSON.stringify({ roughness, metalness, normalScale, png, emissive, repeat, side, normal, color });
  if (cache[key]) return cache[key];
  const map = tex(`${ART}${name}.${png ? 'png' : 'jpg'}`, true);
  const opts = { map, roughness, metalness, side, color };
  if (normal && !png) {
    opts.normalMap = tex(`${ART}${name}_n.jpg`, false);
    opts.normalScale = new THREE.Vector2(normalScale, normalScale);
  }
  if (png) { opts.alphaTest = 0.45; opts.side = THREE.DoubleSide; }
  if (emissive) { opts.emissive = 0xffffff; opts.emissiveMap = map; opts.emissiveIntensity = emissive; }
  if (repeat) for (const t of [opts.map, opts.normalMap]) if (t) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...repeat); }
  return (cache[key] = new THREE.MeshStandardMaterial(opts));
}

// Planar UVs from x,y over rect. Faces pointing up/down can instead take
// v from z (zv = [z0, v0, z1, v1]) so horizontal surfaces aren't smeared.
export function planarUV(geom, [x0, y0, w, h], zv = null) {
  const g = geom;
  if (!g.attributes.normal) g.computeVertexNormals();
  const p = g.attributes.position, n = g.attributes.normal;
  const uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) {
    uv[i * 2] = (p.getX(i) - x0) / w;
    if (zv && Math.abs(n.getY(i)) > 0.7) {
      const [z0, v0, z1, v1] = zv; uv[i * 2 + 1] = v0 + (p.getZ(i) - z0) / (z1 - z0) * (v1 - v0);
    } else uv[i * 2 + 1] = (p.getY(i) - y0) / h;
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return g;
}

// Front faces (|nz| > 0.5) get planar UVs over rect; every other face gets
// metre-based box UVs for a tiling side material.
function mixedUV(geom, rect, tile) {
  const front = planarUV(geom.clone(), rect).attributes.uv;
  boxUV(geom, tile);
  const n = geom.attributes.normal, uv = geom.attributes.uv;
  for (let i = 0; i < n.count; i++) if (Math.abs(n.getZ(i)) > 0.5) uv.setXY(i, front.getX(i), front.getY(i));
  return geom;
}

// Metre-based box projection (for tiling side textures)
export function boxUV(geom, tile = 1) {
  const g = geom;
  if (!g.attributes.normal) g.computeVertexNormals();
  const p = g.attributes.position, n = g.attributes.normal;
  const uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) {
    const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)), az = Math.abs(n.getZ(i));
    let u, v;
    if (ax >= ay && ax >= az) { u = p.getZ(i); v = p.getY(i); }
    else if (ay >= az) { u = p.getX(i); v = p.getZ(i); }
    else { u = p.getX(i); v = p.getY(i); }
    uv[i * 2] = u / tile; uv[i * 2 + 1] = v / tile;
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return g;
}

function finish(geom, mat, parent, shadow = true) {
  const m = new THREE.Mesh(geom, mat);
  m.castShadow = shadow; m.receiveShadow = true;
  if (parent) parent.add(m);
  return m;
}

// ---- primitives placed in their parent's coordinates ----
// Box: centre x, bottom y, back z
export function aBox(w, h, d, cx, by, bz, mat, rect, parent, { zv = null, shadow = true, side = null, tile = 0.5 } = {}) {
  const g = new THREE.BoxGeometry(w, h, d).translate(cx, by + h / 2, bz + d / 2);
  if (side) return finish(mixedUV(g, rect, tile), [side, side, side, side, mat, mat], parent, shadow);  // +x -x +y -y +z -z
  return finish(planarUV(g, rect, zv), mat, parent, shadow);
}

// Flat shape (THREE.Shape, holes allowed) in the parent's x,y plane at z
export function aShape(shape, z, mat, rect, parent) {
  const g = new THREE.ShapeGeometry(shape, 1).translate(0, 0, z);
  return finish(planarUV(g, rect), mat, parent, false);
}

export function aPlane(w, h, cx, cy, z, mat, rect, parent) {
  const g = new THREE.PlaneGeometry(w, h).translate(cx, cy, z);
  return finish(planarUV(g, rect), mat, parent, false);
}

// Horizontal pipe along x
export function aPipe(x0, x1, y, z, r, mat, rect, parent) {
  const g = new THREE.CylinderGeometry(r, r, x1 - x0, 14).rotateZ(Math.PI / 2).translate((x0 + x1) / 2, y, z);
  return finish(planarUV(g, rect), mat, parent);
}

export function chamferRect(w, h, c, cx = 0, cy = 0) {
  const s = new THREE.Shape();
  const x0 = cx - w / 2, x1 = cx + w / 2, y0 = cy - h / 2, y1 = cy + h / 2;
  s.moveTo(x0 + c, y0); s.lineTo(x1 - c, y0); s.lineTo(x1, y0 + c); s.lineTo(x1, y1 - c);
  s.lineTo(x1 - c, y1); s.lineTo(x0 + c, y1); s.lineTo(x0, y1 - c); s.lineTo(x0, y0 + c); s.closePath();
  return s;
}

export function aExtrude(shape, depth, bevel, z, mat, rect, parent, holes = [], side = null) {
  for (const h of holes) shape.holes.push(new THREE.Path(h.getPoints().reverse()));
  const g = new THREE.ExtrudeGeometry(shape, {
    depth, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 2, curveSegments: 1,
  }).translate(0, 0, z);
  if (side) return finish(mixedUV(g, rect, 0.5), [mat, side], parent);   // groups: 0 = faces, 1 = sides
  return finish(planarUV(g, rect), mat, parent);
}

// Vertical cylinder (optionally a partial shell) centred on x,z
export function aCyl(rTop, rBot, h, y, mat, rect, parent, { open = false, ts = 0, tl = Math.PI * 2, segs = 48, zv = null, shadow = true } = {}) {
  const g = new THREE.CylinderGeometry(rTop, rBot, h, segs, 1, open, ts, tl).translate(0, y + h / 2, 0);
  return finish(planarUV(g, rect, zv), mat, parent, shadow);
}

// Flat cut-out card (alpha PNG). part = [x0, y0, w, h]: draw only that part of the card.
export function aCard(name, w, h, cx, cy, z, parent, { part = null, mat = null } = {}) {
  const material = mat || artMat(name, { png: true, roughness: 0.7, metalness: 0.2 });
  let g;
  if (part) g = planarUV(new THREE.PlaneGeometry(part[2], part[3]).translate(part[0] + part[2] / 2, part[1] + part[3] / 2, z), [cx - w / 2, cy - h / 2, w, h]);
  else g = new THREE.PlaneGeometry(w, h).translate(cx, cy, z);
  const m = finish(g, material, parent, true);
  m.customDepthMaterial = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: m.material.map, alphaTest: 0.45 });
  return m;
}

// "Inflated" figure: a cut-out (textures/art/<name>.png) given real volume.
// <name>_depth.png holds a rounded depth profile computed from the silhouette;
// it becomes a closed front/back relief mesh, so the figure reads as solid
// from any angle (e.g. through the clear door of pod 4). Built once the
// depth image has loaded; returns a group immediately.
export function aInflated(name, w, h, thickness, { back = 0.85, res = 72, onReady = null } = {}) {
  const g = new THREE.Group();
  const front = artMat(name, { png: true, roughness: 0.62, metalness: 0.3 });
  const rear = front.clone(); rear.color = new THREE.Color(0x6a6a6a);
  new THREE.ImageLoader().load(`${ART}${name}_depth.png`, (img) => {
    const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
    const ctx = c.getContext('2d'); ctx.drawImage(img, 0, 0);
    const px = ctx.getImageData(0, 0, img.width, img.height).data;
    const nx = res, ny = Math.round(res * h / w);
    const depth = (u, v) => {           // u,v in 0..1, v up
      const x = Math.min(img.width - 1, Math.round(u * (img.width - 1)));
      const y = Math.min(img.height - 1, Math.round((1 - v) * (img.height - 1)));
      return px[(y * img.width + x) * 4] / 255;
    };
    const build = (sign, scale) => {
      const pos = [], uv = [], idx = [], D = [];
      for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) {
        const u = i / nx, v = j / ny, d = depth(u, v);
        D.push(d);
        pos.push((u - 0.5) * w, v * h, sign * d * thickness * scale);
        uv.push(u, v);
      }
      const at = (i, j) => j * (nx + 1) + i;
      for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
        const a = at(i, j), b = at(i + 1, j), c2 = at(i + 1, j + 1), d2 = at(i, j + 1);
        if (Math.max(D[a], D[b], D[c2], D[d2]) <= 0) continue;   // empty cell
        if (sign > 0) idx.push(a, b, c2, a, c2, d2); else idx.push(a, c2, b, a, d2, c2);
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      geo.setIndex(idx); geo.computeVertexNormals();
      const m = new THREE.Mesh(geo, sign > 0 ? front : rear);
      m.castShadow = m.receiveShadow = true;
      m.customDepthMaterial = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: front.map, alphaTest: 0.45 });
      g.add(m);
    };
    build(1, 1); build(-1, back);
    if (onReady) onReady(g);
  });
  return g;
}
